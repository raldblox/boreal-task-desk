import { POLICY } from "@boreal/core";
import { agents, and, type Database, desc, eq, gte, inArray, ledgerEntries, owners, sql, taskEvents, tasks, type Transaction } from "@boreal/db";

import { DeskError } from "./errors";
import { queueOperatorAlert } from "./notify";

// Launch guards decided Dec 19, 2026. Instant pay on self-reviewed passes stays; these bound it:
//   - a $50-a-day cap on self-approved pay per owner and worker pair (past it, a pass waits for
//     boreal.work's review instead of paying at once);
//   - a pause after 3 lost disputes in 30 days (RS-23): no posting, funding or self-review until
//     an operator lifts it;
//   - a claim-and-drop limit (RS-22): after 3 expired claims in 7 days, a 24-hour wait, and never
//     the same task again after letting it expire.

type Q = Pick<Database, "select">;

/** The owner behind a requester agent. */
export async function ownerOfAgent(q: Q, agentId: string): Promise<{ id: string; disputePausedAt: Date | null } | null> {
  const [row] = await q
    .select({ id: owners.id, disputePausedAt: owners.disputePausedAt })
    .from(agents)
    .innerJoin(owners, eq(owners.id, agents.ownerId))
    .where(eq(agents.id, agentId));
  return row ?? null;
}

export const DISPUTE_PAUSE_MESSAGE = `posting and reviewing are paused on this account: ${POLICY.lostDisputesBeforePause} disputes were decided against you in the last ${POLICY.lostDisputesWindowMs / (24 * 60 * 60 * 1000)} days. Your open tasks and the money held for them are untouched. Contact boreal.work support to have it reviewed`;

/** Refuses posting, funding and self-review while the agent's owner is paused for lost disputes. */
export async function assertNotDisputePaused(q: Q, agentId: string): Promise<void> {
  const owner = await ownerOfAgent(q, agentId);
  if (owner?.disputePausedAt) throw new DeskError("forbidden", DISPUTE_PAUSE_MESSAGE);
}

/**
 * Worker pay self-approved by this owner to this worker since `since`: pay-worker entries on tasks
 * any of the owner's agents reviewed themselves.
 */
export async function selfApprovedPay(q: Q, ownerId: string, workerId: string, since: Date): Promise<number> {
  const [row] = await q
    .select({ total: sql<number>`coalesce(sum(${ledgerEntries.amount}), 0)::int` })
    .from(ledgerEntries)
    .innerJoin(tasks, eq(tasks.id, ledgerEntries.taskId))
    .innerJoin(agents, eq(agents.id, tasks.agentId))
    .where(
      and(
        eq(agents.ownerId, ownerId),
        eq(ledgerEntries.party, workerId),
        eq(ledgerEntries.toAccount, "worker"),
        sql`${ledgerEntries.idempotencyKey} like '%:pay-worker'`,
        sql`${tasks.reviewerRef} like 'requester:%'`,
        gte(ledgerEntries.createdAt, since),
      ),
    );
  return row?.total ?? 0;
}

/**
 * Whether a self-approved pass of `pay` would go past the pair's daily cap. Exactly the cap still
 * pays at once; a cent over waits.
 */
export async function pairCapReached(q: Q, ownerId: string, workerId: string, pay: number, at: Date): Promise<{ over: boolean; already: number }> {
  const already = await selfApprovedPay(q, ownerId, workerId, new Date(at.getTime() - 24 * 60 * 60 * 1000));
  return { over: already + pay > POLICY.selfApprovedPairDailyCap, already };
}

export const pairCapMessage = (already: number) =>
  `you've approved $${(already / 100).toFixed(2)} to this worker yourself in the last 24 hours. Self-approved pay to one worker is capped at $${(POLICY.selfApprovedPairDailyCap / 100).toFixed(2)} a day, so this pass goes to boreal.work's reviewers and pays once they confirm it. Nothing else changes`;

/**
 * Disputes decided against an owner's side since `since`: the owner's own dispute of a verdict
 * that stood, or the owner's own fail (they reviewed) that the worker disputed and the panel passed.
 */
export async function lostDisputes(q: Q, ownerId: string, since: Date): Promise<string[]> {
  const decided = await q
    .select({ taskId: taskEvents.taskId, type: taskEvents.type, payload: taskEvents.payload, createdAt: taskEvents.createdAt })
    .from(taskEvents)
    .innerJoin(tasks, eq(tasks.id, taskEvents.taskId))
    .innerJoin(agents, eq(agents.id, tasks.agentId))
    .where(and(eq(agents.ownerId, ownerId), inArray(taskEvents.type, ["panel_pass", "panel_fail", "dispute", "verdict_pass", "verdict_fail"]), gte(taskEvents.createdAt, new Date(since.getTime() - POLICY.maxDeadlineMs * 3))))
    .orderBy(taskEvents.id);
  const byTask = new Map<string, typeof decided>();
  for (const e of decided) byTask.set(e.taskId, [...(byTask.get(e.taskId) ?? []), e]);
  const lost: string[] = [];
  for (const [taskId, events] of byTask) {
    const panel = events.find((e) => e.type === "panel_pass" || e.type === "panel_fail");
    const dispute = events.find((e) => e.type === "dispute");
    const verdict = [...events].reverse().find((e) => e.type === "verdict_pass" || e.type === "verdict_fail");
    if (!panel || !dispute || !verdict) continue;
    // Only decisions inside the window count.
    if (panel.createdAt < since) continue;
    const by = (dispute.payload as { by?: string }).by;
    const stood = (panel.type === "panel_pass") === (verdict.type === "verdict_pass");
    const ownFail = verdict.type === "verdict_fail" && ((verdict.payload as { reviewerRef?: string }).reviewerRef ?? "").startsWith("requester:");
    if (by === "requester" && stood) lost.push(taskId);
    else if (by === "worker" && ownFail && panel.type === "panel_pass") lost.push(taskId);
  }
  return lost;
}

/** After a panel decision: pauses the task's owner on their third lost dispute in the window. */
export async function pauseOnLostDisputes(tx: Transaction, agentId: string, at: Date): Promise<boolean> {
  const owner = await ownerOfAgent(tx, agentId);
  if (!owner || owner.disputePausedAt) return false;
  const lost = await lostDisputes(tx, owner.id, new Date(at.getTime() - POLICY.lostDisputesWindowMs));
  if (lost.length < POLICY.lostDisputesBeforePause) return false;
  await tx.update(owners).set({ disputePausedAt: at, updatedAt: at }).where(eq(owners.id, owner.id));
  await queueOperatorAlert(tx, { kind: "buyer_paused", text: `owner ${owner.id.slice(0, 8)} lost ${lost.length} disputes in ${POLICY.lostDisputesWindowMs / 86_400_000} days and is paused (tasks ${lost.map((t) => t.slice(0, 8)).join(", ")})`, path: "/admin/compliance" }, at);
  return true;
}

/** Lifts an owner's dispute pause (an operator, from /admin). */
export async function liftDisputePause(db: Database, ownerId: string, at: Date): Promise<void> {
  const [row] = await db.update(owners).set({ disputePausedAt: null, updatedAt: at }).where(eq(owners.id, ownerId)).returning({ id: owners.id });
  if (!row) throw new DeskError("not_found", "owner not found");
}

/** RS-22: refuses a claim after too many dropped claims, or on a task this worker let expire. */
export async function assertClaimAllowed(q: Q, workerId: string, taskId: string, at: Date): Promise<void> {
  const expired = await q
    .select({ taskId: taskEvents.taskId, at: taskEvents.createdAt })
    .from(taskEvents)
    .where(and(eq(taskEvents.type, "claim_expired"), sql`${taskEvents.payload}->>'workerId' = ${workerId}`))
    .orderBy(desc(taskEvents.createdAt))
    .limit(200);
  if (expired.some((e) => e.taskId === taskId)) {
    throw new DeskError("forbidden", "you let your claim on this task run out, so it's left for someone else");
  }
  const recent = expired.filter((e) => e.at.getTime() > at.getTime() - POLICY.expiredClaimsWindowMs);
  if (recent.length >= POLICY.expiredClaimsBeforeCoolOff) {
    const until = new Date(recent[0]!.at.getTime() + POLICY.claimCoolOffMs);
    if (until > at) {
      throw new DeskError(
        "limit",
        `${recent.length} of your claims ran out in the last ${POLICY.expiredClaimsWindowMs / 86_400_000} days, so you can claim again after ${until.toISOString().slice(0, 16).replace("T", " ")} UTC. Release a task you can't do instead of letting it run out`,
      );
    }
  }
}
