import { agents, and, type Database, desc, eq, gte, isNull, owners, sql, taskEvents, tasks, warningFlags, workers } from "@boreal/db";

import { DeskError } from "./errors";
import { queueOperatorAlert } from "./notify";

// Collusion warning flags for /admin (decided Dec 19, 2026). Instant pay on self-reviewed passes
// stays; these only show patterns to an operator. A flag blocks no one and holds no pay. Each
// pattern is one flag (its `key`), sent to the operator once when it first appears.

const DAY = 24 * 60 * 60 * 1000;

export const FLAG_RULES = {
  /** Self-reviewed passes from one owner to one worker within the window. */
  repeatPairPasses: 3,
  repeatPairWindowMs: 7 * DAY,
  /** A self-review pass this soon after the result came in. */
  instantPassMs: 2 * 60 * 1000,
  /** An owner's own fails that a panel overturned within the window (the pause comes at 3). */
  overturnedFails: 2,
  overturnedWindowMs: 30 * DAY,
} as const;

type FlagKind = "repeat_pair" | "instant_self_pass" | "shared_payout_email" | "overturned_fails";
interface Found {
  key: string;
  kind: FlagKind;
  ownerId: string | null;
  workerId: string | null;
  details: Record<string, unknown>;
}

const LABEL: Record<FlagKind, string> = {
  repeat_pair: "the same buyer passed the same worker's results again and again",
  instant_self_pass: "a buyer passed a worker's result within two minutes of it arriving",
  shared_payout_email: "a worker is paid to the same PayPal email as the buyer",
  overturned_fails: "a panel overturned this buyer's own fails more than once",
};

/** Finds the patterns, records new flags and tells the operator about each new one. Returns how many were new. */
export async function scanWarningFlags(db: Database, at: Date): Promise<number> {
  const found: Found[] = [];

  // Self-reviewed passes, with who and when: the verdict_pass by a requester, and the submit before it.
  const since = new Date(at.getTime() - Math.max(FLAG_RULES.repeatPairWindowMs, FLAG_RULES.overturnedWindowMs));
  const passes = await db
    .select({ taskId: tasks.id, ownerId: agents.ownerId, workerId: tasks.claimedBy, at: taskEvents.createdAt })
    .from(taskEvents)
    .innerJoin(tasks, eq(tasks.id, taskEvents.taskId))
    .innerJoin(agents, eq(agents.id, tasks.agentId))
    .where(and(eq(taskEvents.type, "verdict_pass"), sql`${taskEvents.payload}->>'reviewerRef' like 'requester:%'`, gte(taskEvents.createdAt, since), eq(tasks.test, false)));

  const pairs = new Map<string, typeof passes>();
  for (const p of passes) {
    if (!p.workerId || p.at.getTime() < at.getTime() - FLAG_RULES.repeatPairWindowMs) continue;
    const k = `${p.ownerId}:${p.workerId}`;
    pairs.set(k, [...(pairs.get(k) ?? []), p]);
  }
  for (const [k, list] of pairs) {
    if (list.length < FLAG_RULES.repeatPairPasses) continue;
    // One flag per pair per week it's seen, so a pattern that keeps going is raised again later.
    const week = Math.floor(at.getTime() / FLAG_RULES.repeatPairWindowMs);
    found.push({ key: `repeat_pair:${k}:${week}`, kind: "repeat_pair", ownerId: list[0]!.ownerId, workerId: list[0]!.workerId, details: { passes: list.length, days: FLAG_RULES.repeatPairWindowMs / DAY, tasks: list.map((p) => p.taskId) } });
  }

  if (passes.length > 0) {
    const submits = await db
      .select({ taskId: taskEvents.taskId, at: taskEvents.createdAt })
      .from(taskEvents)
      .where(and(eq(taskEvents.type, "submit"), gte(taskEvents.createdAt, new Date(since.getTime() - DAY))))
      .orderBy(desc(taskEvents.id));
    for (const p of passes) {
      const submitted = submits.find((s) => s.taskId === p.taskId && s.at <= p.at);
      if (!submitted) continue;
      const ms = p.at.getTime() - submitted.at.getTime();
      if (ms < FLAG_RULES.instantPassMs) {
        found.push({ key: `instant_self_pass:${p.taskId}`, kind: "instant_self_pass", ownerId: p.ownerId, workerId: p.workerId, details: { task: p.taskId, seconds: Math.round(ms / 1000) } });
      }
    }
  }

  // A worker paid to the same PayPal email as the person behind the buyer.
  const worked = await db
    .select({ ownerId: owners.id, buyerRef: owners.verifiedRef, workerId: tasks.claimedBy })
    .from(tasks)
    .innerJoin(agents, eq(agents.id, tasks.agentId))
    .innerJoin(owners, eq(owners.id, agents.ownerId))
    .where(and(sql`${tasks.claimedBy} is not null`, eq(tasks.test, false), gte(tasks.updatedAt, since)))
    .groupBy(owners.id, owners.verifiedRef, tasks.claimedBy);
  const shared: { ownerId: string; workerId: string }[] = [];
  if (worked.length > 0) {
    const people = await db
      .select({ id: workers.id, pseudonym: workers.pseudonym, email: workers.paypalEmail })
      .from(workers)
      .where(sql`${workers.id} in ${worked.map((w) => w.workerId!)} or ${workers.pseudonym} in ${worked.map((w) => w.buyerRef)}`);
    const emailById = new Map(people.map((p) => [p.id, p.email?.toLowerCase() ?? null]));
    const buyerByRef = new Map(people.map((p) => [p.pseudonym, p]));
    for (const w of worked) {
      const buyer = buyerByRef.get(w.buyerRef);
      const email = emailById.get(w.workerId!);
      if (buyer && buyer.id !== w.workerId && email && buyer.email?.toLowerCase() === email) shared.push({ ownerId: w.ownerId, workerId: w.workerId! });
    }
  }
  for (const s of shared) {
    found.push({ key: `shared_payout_email:${s.ownerId}:${s.workerId}`, kind: "shared_payout_email", ownerId: s.ownerId, workerId: s.workerId, details: { match: "the worker's PayPal email is the buyer's own" } });
  }

  // Buyers whose own fails a panel overturned.
  const overturned = await db
    .select({ ownerId: agents.ownerId, taskId: tasks.id })
    .from(taskEvents)
    .innerJoin(tasks, eq(tasks.id, taskEvents.taskId))
    .innerJoin(agents, eq(agents.id, tasks.agentId))
    .where(and(eq(taskEvents.type, "panel_pass"), sql`${tasks.reviewerRef} like 'requester:%'`, gte(taskEvents.createdAt, new Date(at.getTime() - FLAG_RULES.overturnedWindowMs))));
  const byOwner = new Map<string, string[]>();
  for (const o of overturned) byOwner.set(o.ownerId, [...(byOwner.get(o.ownerId) ?? []), o.taskId]);
  for (const [ownerId, list] of byOwner) {
    if (list.length < FLAG_RULES.overturnedFails) continue;
    found.push({ key: `overturned_fails:${ownerId}:${list.length}`, kind: "overturned_fails", ownerId, workerId: null, details: { overturned: list.length, days: FLAG_RULES.overturnedWindowMs / DAY, tasks: list } });
  }

  let fresh = 0;
  for (const f of found) {
    await db.transaction(async (tx) => {
      const inserted = await tx
        .insert(warningFlags)
        .values({ key: f.key, kind: f.kind, ownerId: f.ownerId, workerId: f.workerId, details: f.details, createdAt: at })
        .onConflictDoNothing({ target: warningFlags.key })
        .returning({ id: warningFlags.id });
      if (inserted.length === 0) return;
      fresh++;
      await queueOperatorAlert(tx, { kind: "warning_flag", text: `${LABEL[f.kind]} (owner ${f.ownerId?.slice(0, 8) ?? "-"}, worker ${f.workerId?.slice(0, 8) ?? "-"}). Nothing is blocked`, path: "/admin/compliance" }, at);
    });
  }
  return fresh;
}

export function warningFlagCommands(db: Database, now: () => Date) {
  return {
    async scanWarningFlags() {
      return scanWarningFlags(db, now());
    },
    /** Open flags first, newest first, for /admin. */
    async warningFlags(options: { includeDismissed?: boolean; limit?: number } = {}) {
      const rows = await db
        .select()
        .from(warningFlags)
        .where(options.includeDismissed ? undefined : isNull(warningFlags.dismissedAt))
        .orderBy(desc(warningFlags.createdAt))
        .limit(options.limit ?? 100);
      return rows.map((r) => ({ ...r, label: LABEL[r.kind] }));
    },
    async dismissWarningFlag(id: string) {
      const [row] = await db.update(warningFlags).set({ dismissedAt: now() }).where(eq(warningFlags.id, id)).returning({ id: warningFlags.id });
      if (!row) throw new DeskError("not_found", "flag not found");
    },
    /** Owners paused after lost disputes, for /admin to lift. */
    async disputePausedOwners() {
      return db.select({ id: owners.id, kind: owners.kind, pausedAt: owners.disputePausedAt }).from(owners).where(sql`${owners.disputePausedAt} is not null`).orderBy(desc(owners.disputePausedAt));
    },
  };
}
