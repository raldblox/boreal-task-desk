import { distanceM, isRemoteTask } from "@boreal/core";
import {
  agents,
  and,
  type Database,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  outbox,
  owners,
  pushDeliveries,
  pushSubscriptions,
  sql,
  type Task,
  tasks,
  type Transaction,
  workers,
} from "@boreal/db";

import { DeskError } from "./errors";

// Job alerts by browser push. Anyone can ask to hear about new tasks, signed in or not: remote
// tasks, and/or in-person tasks within a distance of a coarse point they typed or picked (never
// a live location). When a task opens to workers, the outbox fans it out to one `push` per
// matching subscription and sends each like any other side effect: idempotent, retried, capped
// per hour. A notification says only the pay and how it matched, never the task's details, and a
// task some workers can't see (a test task, one that needs proven attributes, a team's own) only
// alerts those who can.

export const ALERT_LIMITS = {
  /** Notifications one subscription gets in an hour; more are recorded as `capped`, not sent. */
  perHour: 4,
  /** Browsers one signed-in worker can have alerts on. */
  perWorker: 5,
  /** Distances a person can pick, in km. */
  radiiKm: [5, 10, 25, 50, 100] as const,
  /** An alert not sent by then is dropped: the task is old news. */
  staleAfterMs: 24 * 3_600_000,
  /** How long a push service keeps trying to deliver one (seconds). */
  ttlSeconds: 6 * 3_600,
} as const;

const HOUR = 3_600_000;

/**
 * The push services browsers use. web-push POSTs to the endpoint a browser gives, so anything
 * else is refused: an endpoint is never a way to make boreal.work call an arbitrary URL.
 */
const PUSH_SERVICES: { host: RegExp; name: string }[] = [
  { host: /^fcm\.googleapis\.com$/, name: "Chrome or Android" },
  { host: /^android\.googleapis\.com$/, name: "Chrome or Android" },
  { host: /^updates\.push\.services\.mozilla\.com$/, name: "Firefox" },
  { host: /^web\.push\.apple\.com$/, name: "Safari or iPhone" },
  { host: /^[a-z0-9-]+\.push\.apple\.com$/, name: "Safari or iPhone" },
  { host: /^[a-z0-9-]+\.notify\.windows\.com$/, name: "Edge on Windows" },
];

/** Which browser family an endpoint belongs to, for listing a person's alerts; null if unknown. */
export function pushServiceName(endpoint: string): string | null {
  try {
    const host = new URL(endpoint).hostname;
    return PUSH_SERVICES.find((s) => s.host.test(host))?.name ?? null;
  } catch {
    return null;
  }
}

export interface AlertNear {
  label: string;
  lat: number;
  lng: number;
  radiusKm: number;
}

/** What a person wants to hear about. */
export interface AlertChoice {
  remote: boolean;
  near: AlertNear | null;
}

/** A browser's push subscription, as `PushSubscription.toJSON()` gives it. */
export interface BrowserSubscription {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

/** Sends one push. `gone` means the push service says the subscription no longer exists. */
export interface PushSender {
  publicKey: string;
  send(subscription: { endpoint: string; p256dh: string; auth: string }, payload: string, options: { ttlSeconds: number }): Promise<"sent" | "gone">;
}

/** What the service worker receives. Nothing private: the pay, how it matched, where to go. */
export interface AlertPayload {
  title: string;
  body: string;
  /** Opens the task. */
  url: string;
  /** Turns alerts off or changes them. */
  manageUrl: string;
  tag: string;
}

const B64URL = /^[A-Za-z0-9_-]+={0,2}$/;

/** A point rounded to two decimals (about a kilometre): enough to match tasks, not to find a home. */
export const coarse = (n: number) => Math.round(n * 100) / 100;

function checkSubscription(input: unknown): BrowserSubscription {
  const sub = input as Partial<BrowserSubscription> | null;
  const endpoint = typeof sub?.endpoint === "string" ? sub.endpoint : "";
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    throw new DeskError("invalid", "that browser subscription has no endpoint");
  }
  if (url.protocol !== "https:" || endpoint.length > 1024 || !pushServiceName(endpoint)) {
    throw new DeskError("invalid", "that browser's push service isn't one boreal.work can send to");
  }
  const { p256dh, auth } = sub?.keys ?? ({} as BrowserSubscription["keys"]);
  if (typeof p256dh !== "string" || typeof auth !== "string" || !B64URL.test(p256dh) || !B64URL.test(auth) || p256dh.length > 200 || auth.length > 64) {
    throw new DeskError("invalid", "that browser subscription's keys are missing");
  }
  return { endpoint, keys: { p256dh, auth } };
}

function checkChoice(input: unknown, signedIn = false): AlertChoice {
  const choice = input as Partial<AlertChoice> | null;
  const remote = choice?.remote === true;
  let near: AlertNear | null = null;
  if (choice?.near) {
    const { label, lat, lng, radiusKm } = choice.near as Partial<AlertNear>;
    const text = typeof label === "string" ? label.replace(/[\u0000-\u001f\u007f]/g, "").trim() : "";
    if (text.length < 2 || text.length > 80) throw new DeskError("invalid", "name the place in 2 to 80 characters");
    if (typeof lat !== "number" || typeof lng !== "number" || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      throw new DeskError("invalid", "that place has no point on the map");
    }
    if (!(ALERT_LIMITS.radiiKm as readonly number[]).includes(radiusKm as number)) {
      throw new DeskError("invalid", `pick a distance of ${ALERT_LIMITS.radiiKm.join(", ")} km`);
    }
    near = { label: text, lat: coarse(lat), lng: coarse(lng), radiusKm: radiusKm as number };
  }
  // Signed in, a browser may hear only about the person's own work, with no job alerts.
  if (!remote && !near && !signedIn) throw new DeskError("invalid", "choose remote tasks, a place, or both");
  return { remote, near };
}

/** Queues a job alert for a task that just opened to workers, in the same transaction. */
export async function queueJobAlert(tx: Transaction, task: Task, at: Date): Promise<void> {
  if (task.test) return;
  // Nobody has asked for alerts: nothing to fan out.
  const [any] = await tx.select({ id: pushSubscriptions.id }).from(pushSubscriptions).limit(1);
  if (!any) return;
  await tx.insert(outbox).values({ kind: "job_alert", payload: { taskId: task.id }, nextAttemptAt: at, createdAt: at });
}

/**
 * Whether a task may alert people who aren't its team's. A task some workers can't see (a team's
 * own task, assigned work) never alerts anyone outside; the check reads the column by name so it
 * holds as soon as tasks carry one.
 */
export function openToEveryone(task: Task): boolean {
  return !task.teamId && !task.assigneeId && !task.offeredTo;
}

function meets(required: Task["requiredAttributes"], proven: Record<string, string>): boolean {
  return required.every(({ attribute, value }) => (value === undefined ? attribute in proven : proven[attribute] === value));
}

/**
 * The subscriptions a task should alert: by what they chose (remote, or within their distance of
 * the task's place), and only those who could see and take it. Visitors who aren't signed in
 * hear only about tasks anyone may take once verified.
 */
export async function matchingSubscriptions(q: Database | Transaction, task: Task): Promise<string[]> {
  if (task.test || !openToEveryone(task)) return [];
  const remote = isRemoteTask(task);
  if (!remote && !task.place) return [];
  const candidates = await q
    .select({ id: pushSubscriptions.id, workerId: pushSubscriptions.workerId, near: pushSubscriptions.near })
    .from(pushSubscriptions)
    .where(remote ? eq(pushSubscriptions.remote, true) : isNotNull(pushSubscriptions.near));
  const chosen = remote
    ? candidates
    : candidates.filter((c) => c.near && distanceM(c.near, task.place!) <= c.near.radiusKm * 1000 + task.place!.radiusM);
  if (chosen.length === 0) return [];

  const workerIds = [...new Set(chosen.flatMap((c) => (c.workerId ? [c.workerId] : [])))];
  const people = workerIds.length
    ? await q
        .select({ id: workers.id, pseudonym: workers.pseudonym, kind: workers.kind, testMode: workers.testMode, closedAt: workers.closedAt, provenAttributes: workers.provenAttributes })
        .from(workers)
        .where(inArray(workers.id, workerIds))
    : [];
  // Nobody hears about their own task, posted themselves or by their agent.
  const [poster] = await q
    .select({ ref: owners.verifiedRef })
    .from(agents)
    .innerJoin(owners, eq(owners.id, agents.ownerId))
    .where(eq(agents.id, task.agentId));
  const allowed = new Set(
    people
      .filter((w) => !w.closedAt && w.kind === "person" && !w.testMode && w.pseudonym !== poster?.ref && meets(task.requiredAttributes, w.provenAttributes))
      .map((w) => w.id),
  );
  return chosen
    .filter((c) => (c.workerId ? allowed.has(c.workerId) : task.requiredAttributes.length === 0))
    .map((c) => c.id);
}

/** A `job_alert` outbox row: one delivery and one `push` row per matching subscription, at most once each. */
export async function fanOutJobAlert(db: Database, taskId: string, at: Date): Promise<number> {
  return db.transaction(async (tx) => {
    const [task] = await tx.select().from(tasks).where(eq(tasks.id, taskId));
    if (!task || task.status !== "open" || task.deadline <= at) return 0;
    const ids = await matchingSubscriptions(tx, task);
    if (ids.length === 0) return 0;
    const created = await tx
      .insert(pushDeliveries)
      .values(ids.map((subscriptionId) => ({ subscriptionId, taskId, createdAt: at })))
      .onConflictDoNothing()
      .returning({ id: pushDeliveries.id });
    if (created.length > 0) {
      await tx.insert(outbox).values(created.map((d) => ({ kind: "push" as const, payload: { deliveryId: d.id }, nextAttemptAt: at, createdAt: at })));
    }
    return created.length;
  });
}

const usd = (cents: number) => `$${(cents / 100).toFixed(2)}`;

/** What one notification says. */
export function alertPayload(task: Pick<Task, "id" | "budget" | "place" | "kind">, near: AlertNear | null): AlertPayload {
  let where = "Remote: do it from anywhere";
  if (!isRemoteTask(task) && task.place && near) {
    const km = distanceM(near, task.place) / 1000;
    where = km < 1 ? `Near ${near.label}` : `About ${Math.round(km)} km from ${near.label}`;
  }
  return {
    title: `New paid task: ${usd(task.budget)}`,
    body: `${where}. The pay is held already. Open it to see the task.`,
    url: `/tasks/${task.id}`,
    manageUrl: "/alerts",
    tag: "boreal-job",
  };
}

/** A `push` outbox row: sends one notification, unless the task closed, it's stale or the hour's cap is reached. */
export async function sendPush(db: Database, sender: PushSender, deliveryId: number, at: Date): Promise<"sent" | "gone" | "skipped" | "capped" | "none"> {
  const [row] = await db
    .select({ delivery: pushDeliveries, sub: pushSubscriptions, task: tasks })
    .from(pushDeliveries)
    .innerJoin(pushSubscriptions, eq(pushSubscriptions.id, pushDeliveries.subscriptionId))
    .innerJoin(tasks, eq(tasks.id, pushDeliveries.taskId))
    .where(eq(pushDeliveries.id, deliveryId));
  // Turned off since (the delivery went with its subscription), or already handled.
  if (!row || row.delivery.status !== "queued") return "none";
  const mark = (status: string) =>
    db.update(pushDeliveries).set({ status, ...(status === "sent" ? { sentAt: at } : {}) }).where(eq(pushDeliveries.id, deliveryId));

  if (row.task.status !== "open" || row.task.deadline <= at || at.getTime() - row.delivery.createdAt.getTime() > ALERT_LIMITS.staleAfterMs) {
    await mark("skipped");
    return "skipped";
  }
  const [recent] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(pushDeliveries)
    .where(and(eq(pushDeliveries.subscriptionId, row.sub.id), eq(pushDeliveries.event, "job"), gte(pushDeliveries.sentAt, new Date(at.getTime() - HOUR))));
  if ((recent?.n ?? 0) >= ALERT_LIMITS.perHour) {
    await mark("capped");
    return "capped";
  }
  const payload = alertPayload(row.task, row.sub.near);
  const result = await sender.send({ endpoint: row.sub.endpoint, p256dh: row.sub.p256dh, auth: row.sub.auth }, JSON.stringify(payload), {
    ttlSeconds: ALERT_LIMITS.ttlSeconds,
  });
  if (result === "gone") {
    // The browser unsubscribed or the push service dropped it: forget it, deliveries and all.
    await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, row.sub.id));
    return "gone";
  }
  await mark("sent");
  await db.update(pushSubscriptions).set({ lastSentAt: at }).where(eq(pushSubscriptions.id, row.sub.id));
  return "sent";
}

/** What a person sees of one of their alerts. */
export interface AlertView extends AlertChoice {
  id: string;
  /** The browser family, from the push service; null when unknown. */
  browser: string | null;
  createdAt: Date;
  lastSentAt: Date | null;
}

const view = (row: typeof pushSubscriptions.$inferSelect): AlertView => ({
  id: row.id,
  remote: row.remote,
  near: row.near ?? null,
  browser: pushServiceName(row.endpoint),
  createdAt: row.createdAt,
  lastSentAt: row.lastSentAt,
});

export function alertCommands(db: Database, now: () => Date) {
  return {
    /**
     * Saves this browser's alerts: new, or changed choices. Signed in, they're tied to the
     * worker's account; signed out, to the browser alone (saving signed out unlinks them).
     */
    async saveAlerts(workerId: string | null, subscription: unknown, choice: unknown): Promise<AlertView> {
      const sub = checkSubscription(subscription);
      const chosen = checkChoice(choice, !!workerId);
      const at = now();
      return db.transaction(async (tx) => {
        if (workerId) {
          const [worker] = await tx.select({ closedAt: workers.closedAt }).from(workers).where(eq(workers.id, workerId));
          if (!worker || worker.closedAt) throw new DeskError("not_found", "sign in again");
          const [others] = await tx
            .select({ n: sql<number>`count(*)::int` })
            .from(pushSubscriptions)
            .where(and(eq(pushSubscriptions.workerId, workerId), sql`${pushSubscriptions.endpoint} <> ${sub.endpoint}`));
          if ((others?.n ?? 0) >= ALERT_LIMITS.perWorker) {
            throw new DeskError("limit", `alerts can be on in ${ALERT_LIMITS.perWorker} browsers at most: turn one off on My account first`);
          }
        }
        const values = { workerId, p256dh: sub.keys.p256dh, auth: sub.keys.auth, remote: chosen.remote, near: chosen.near, updatedAt: at };
        const [row] = await tx
          .insert(pushSubscriptions)
          .values({ endpoint: sub.endpoint, ...values, createdAt: at })
          .onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: values })
          .returning();
        return view(row!);
      });
    },

    /** This browser's alerts, found by its own endpoint; null when it has none. */
    async alertsForEndpoint(endpoint: string): Promise<AlertView | null> {
      if (typeof endpoint !== "string" || !endpoint) return null;
      const [row] = await db.select().from(pushSubscriptions).where(eq(pushSubscriptions.endpoint, endpoint));
      return row ? view(row) : null;
    },

    /** Turns this browser's alerts off. Knowing the endpoint is the browser's proof. */
    async stopAlertsForEndpoint(endpoint: string): Promise<boolean> {
      if (typeof endpoint !== "string" || !endpoint) return false;
      const gone = await db.delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, endpoint)).returning({ id: pushSubscriptions.id });
      return gone.length > 0;
    },

    /** A signed-in worker's alerts, on every browser. */
    async workerAlerts(workerId: string): Promise<AlertView[]> {
      const rows = await db.select().from(pushSubscriptions).where(eq(pushSubscriptions.workerId, workerId)).orderBy(desc(pushSubscriptions.createdAt));
      return rows.map(view);
    },

    /** Turns off one of a worker's alerts, or all of them without an id. */
    async stopWorkerAlerts(workerId: string, id?: string): Promise<number> {
      const gone = await db
        .delete(pushSubscriptions)
        .where(and(eq(pushSubscriptions.workerId, workerId), id ? eq(pushSubscriptions.id, id) : undefined))
        .returning({ id: pushSubscriptions.id });
      return gone.length;
    },

    /** For /admin: how many browsers have alerts on, and what went out in the last day. */
    async alertCounts(): Promise<{ subscriptions: number; signedIn: number; sentDay: number; cappedDay: number }> {
      const day = new Date(now().getTime() - 24 * HOUR);
      const [subs] = await db
        .select({ all: sql<number>`count(*)::int`, signedIn: sql<number>`count(${pushSubscriptions.workerId})::int` })
        .from(pushSubscriptions);
      const [sent] = await db
        .select({
          sent: sql<number>`count(*) filter (where ${pushDeliveries.status} = 'sent')::int`,
          capped: sql<number>`count(*) filter (where ${pushDeliveries.status} = 'capped')::int`,
        })
        .from(pushDeliveries)
        .where(gte(pushDeliveries.createdAt, day));
      return { subscriptions: subs?.all ?? 0, signedIn: subs?.signedIn ?? 0, sentDay: sent?.sent ?? 0, cappedDay: sent?.capped ?? 0 };
    },
  };
}

/** Deletes a closing account's alerts, in its closing transaction. */
export async function deleteWorkerAlerts(tx: Transaction, workerId: string): Promise<void> {
  await tx.delete(pushSubscriptions).where(eq(pushSubscriptions.workerId, workerId));
}

