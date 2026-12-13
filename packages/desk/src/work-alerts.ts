import { and, type Database, eq, gte, outbox, pushDeliveries, pushSubscriptions, sql, type Task, tasks, type Transaction, workers } from "@boreal/db";

import { ALERT_LIMITS, type PushSender } from "./alerts";
import { DeskError } from "./errors";

// Notifications about a worker's own work, by browser push: a verdict on their result (pass, fail,
// or handed to a person), a dispute decided, their pay sent, a team task assigned to them, and
// (through hire.ts) an invitation or an offered task. Each is an outbox row queued in the same
// transaction as the change it reports. A notification names the kind of event and the pay, never
// what the task is, and links to the task. Every kind is on by default; a worker turns one off
// for all their browsers on /alerts or My account.

/** The kinds a worker can switch off, in the order they're shown. `jobs` is the browser's own job alerts. */
export const WORK_ALERT_KINDS = ["verdict", "dispute", "paid", "assigned", "hire"] as const;
export type WorkAlertKind = (typeof WORK_ALERT_KINDS)[number];

export const WORK_ALERT_LABELS: Record<WorkAlertKind, { title: string; description: string }> = {
  verdict: { title: "Reviews of my results", description: "When a result passes, fails, or goes to a person to decide." },
  dispute: { title: "Disputes decided", description: "When the panel decides a dispute on a task of mine." },
  paid: { title: "Pay sent", description: "When the pay for a task is on its way to me." },
  assigned: { title: "Team tasks for me", description: "When my team assigns a task to me." },
  hire: { title: "Invitations and offers", description: "When a poster invites me to their team or offers me a task." },
};

/** The task events a worker hears about, by what happened. */
export type WorkEvent = "pass" | "fail" | "human" | "dispute_pass" | "dispute_fail" | "paid" | "assigned";

const KIND_OF: Record<WorkEvent, WorkAlertKind> = {
  pass: "verdict",
  fail: "verdict",
  human: "verdict",
  dispute_pass: "dispute",
  dispute_fail: "dispute",
  paid: "paid",
  assigned: "assigned",
};

const HOUR = 3_600_000;
const usd = (cents: number) => `$${(cents / 100).toFixed(2)}`;

/** Whether this worker has this kind switched on (everything is, unless they turned it off). */
export async function workAlertOn(q: Database | Transaction, workerId: string, kind: WorkAlertKind): Promise<boolean> {
  const [w] = await q.select({ muted: workers.pushMuted, closedAt: workers.closedAt }).from(workers).where(eq(workers.id, workerId));
  return !!w && !w.closedAt && !(w.muted ?? []).includes(kind);
}

/** Queues a notification to a worker about their own task, if they have alerts on and haven't turned this kind off. */
export async function queueWorkPush(tx: Transaction, workerId: string | null, taskId: string, event: WorkEvent, at: Date): Promise<void> {
  if (!workerId) return;
  const [sub] = await tx.select({ id: pushSubscriptions.id }).from(pushSubscriptions).where(eq(pushSubscriptions.workerId, workerId)).limit(1);
  if (!sub || !(await workAlertOn(tx, workerId, KIND_OF[event]))) return;
  await tx.insert(outbox).values({ kind: "push", payload: { work: { workerId, taskId, event } }, nextAttemptAt: at, createdAt: at });
}

/** What the worker hears about the task events that `mutate()` sees. */
export function workEventOf(type: string, task: Pick<Task, "status">): WorkEvent | null {
  switch (type) {
    case "verdict_pass":
      return "pass";
    case "verdict_fail":
      return "fail";
    case "panel_pass":
      return "dispute_pass";
    case "panel_fail":
      return "dispute_fail";
    case "assign":
      return task.status === "claimed" ? "assigned" : null;
    default:
      return null;
  }
}

/** What one notification says: the kind of event and the pay, nothing of the task itself. */
export function workMessage(event: WorkEvent, task: Pick<Task, "id" | "budget">): { title: string; body: string; url: string } {
  const pay = usd(task.budget);
  const url = `/tasks/${task.id}`;
  switch (event) {
    case "pass":
      return { title: `Your result passed: ${pay}`, body: "You're paid once the task is final. Open it to see the review.", url };
    case "fail":
      return { title: "Your result didn't pass", body: "Open the task to see which rule it missed. You can dispute once while the window is open.", url };
    case "human":
      return { title: "Your result is with a person", body: "A reviewer at boreal.work will decide it. Nothing to do for now.", url };
    case "dispute_pass":
      return { title: `Dispute decided: passed, ${pay}`, body: "The panel decided in your favour. Open the task to see why.", url };
    case "dispute_fail":
      return { title: "Dispute decided: not passed", body: "The panel upheld the fail. Open the task to see why.", url };
    case "paid":
      return { title: `Your pay is on its way: ${pay}`, body: "Sent to your payout account. Open the task for the record.", url };
    case "assigned":
      return { title: `A team task for you: ${pay}`, body: "Your team assigned it to you. The pay is held already.", url };
  }
}

/**
 * A `push` outbox row about a worker's own work: one notification to each browser they have
 * alerts in, at most once per browser per task and event, within each browser's hourly cap for
 * work notifications. A browser the push service says is gone is deleted.
 */
export async function sendWorkPush(db: Database, sender: PushSender, work: { workerId: string; taskId: string; event: WorkEvent }, at: Date): Promise<number> {
  if (!(await workAlertOn(db, work.workerId, KIND_OF[work.event]))) return 0;
  const [task] = await db.select({ id: tasks.id, budget: tasks.budget }).from(tasks).where(eq(tasks.id, work.taskId));
  if (!task) return 0;
  const subs = await db.select().from(pushSubscriptions).where(eq(pushSubscriptions.workerId, work.workerId));
  const message = workMessage(work.event, task);
  let sent = 0;
  for (const sub of subs) {
    // Claim this browser's delivery once; a retry finds it and carries on with the rest.
    const [mine] = await db
      .insert(pushDeliveries)
      .values({ subscriptionId: sub.id, taskId: task.id, event: work.event, createdAt: at })
      .onConflictDoNothing()
      .returning({ id: pushDeliveries.id });
    const [delivery] = mine
      ? [{ id: mine.id, status: "queued" }]
      : await db
          .select({ id: pushDeliveries.id, status: pushDeliveries.status })
          .from(pushDeliveries)
          .where(and(eq(pushDeliveries.subscriptionId, sub.id), eq(pushDeliveries.taskId, task.id), eq(pushDeliveries.event, work.event)));
    if (!delivery || delivery.status !== "queued") continue;
    const [recent] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(pushDeliveries)
      .where(and(eq(pushDeliveries.subscriptionId, sub.id), sql`${pushDeliveries.event} <> 'job'`, gte(pushDeliveries.sentAt, new Date(at.getTime() - HOUR))));
    if ((recent?.n ?? 0) >= ALERT_LIMITS.perHour) {
      await db.update(pushDeliveries).set({ status: "capped" }).where(eq(pushDeliveries.id, delivery.id));
      continue;
    }
    const result = await sender.send(
      { endpoint: sub.endpoint, p256dh: sub.p256dh, auth: sub.auth },
      JSON.stringify({ ...message, manageUrl: "/alerts", tag: `boreal-work-${task.id}` }),
      { ttlSeconds: 24 * 3_600 },
    );
    if (result === "gone") {
      await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, sub.id));
      continue;
    }
    await db.update(pushDeliveries).set({ status: "sent", sentAt: at }).where(eq(pushDeliveries.id, delivery.id));
    await db.update(pushSubscriptions).set({ lastSentAt: at }).where(eq(pushSubscriptions.id, sub.id));
    sent++;
  }
  return sent;
}

export function workAlertCommands(db: Database, now: () => Date) {
  return {
    /** Which kinds of notification about their own work this worker gets. */
    async workAlertKinds(workerId: string): Promise<Record<WorkAlertKind, boolean>> {
      const [w] = await db.select({ muted: workers.pushMuted }).from(workers).where(eq(workers.id, workerId));
      if (!w) throw new DeskError("not_found", "sign in again");
      return Object.fromEntries(WORK_ALERT_KINDS.map((k) => [k, !(w.muted ?? []).includes(k)])) as Record<WorkAlertKind, boolean>;
    },

    /** Turns one kind on or off, for every browser the worker has alerts in. */
    async setWorkAlertKind(workerId: string, kind: string, on: boolean): Promise<void> {
      if (!(WORK_ALERT_KINDS as readonly string[]).includes(kind)) throw new DeskError("invalid", `kind must be ${WORK_ALERT_KINDS.join(", ")}`);
      await db.transaction(async (tx) => {
        const [w] = await tx.select({ muted: workers.pushMuted }).from(workers).where(eq(workers.id, workerId)).for("update");
        if (!w) throw new DeskError("not_found", "sign in again");
        const muted = new Set(w.muted ?? []);
        if (on) muted.delete(kind);
        else muted.add(kind);
        await tx.update(workers).set({ pushMuted: [...muted].sort(), updatedAt: now() }).where(eq(workers.id, workerId));
      });
    },
  };
}

