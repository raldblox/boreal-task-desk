import { and, type Database, eq, inArray, isNull, sql, taskEvents, tasks, workers } from "@boreal/db";

// A worker's track record, as a requester sees it beside a result: how their past work went, in
// counts only. Never the pseudonym, never which tasks or for whom. Test tasks are left out.
// `publicOnly` (for a public profile) also leaves out team tasks and tasks offered to one
// person, so every count there is backed by a public record.

export interface TrackRecord {
  /** Final verdicts on their results. */
  passed: number;
  failed: number;
  /** Claims they let lapse or handed back. */
  lapsed: number;
  /** Passes a dispute panel later reversed, and fails it reversed in their favour. */
  overturnedAgainst: number;
  overturnedFor: number;
  verifiedSince: Date | null;
  /** How they proved they're a person: no identity, only the kind of proof. */
  proof: "concordium_id" | "paypal" | "concordium_account" | "tester" | null;
}

export function trackRecordCommands(db: Database) {
  return {
    async workerTrackRecord(workerId: string, { publicOnly = false }: { publicOnly?: boolean } = {}): Promise<TrackRecord | null> {
      const scope = and(eq(tasks.test, false), publicOnly ? and(isNull(tasks.teamId), isNull(tasks.offeredTo)) : undefined);
      const [worker] = await db
        .select({
          createdAt: workers.createdAt,
          concordiumRef: workers.concordiumRef,
          paypalVerified: workers.paypalVerified,
          concordiumWalletRef: workers.concordiumWalletRef,
          testMode: workers.testMode,
        })
        .from(workers)
        .where(eq(workers.id, workerId));
      if (!worker) return null;
      const [done] = await db
        .select({
          passed: sql<number>`count(*) filter (where ${tasks.status} = 'final_pass')::int`,
          failed: sql<number>`count(*) filter (where ${tasks.status} = 'final_fail')::int`,
        })
        .from(tasks)
        .where(and(eq(tasks.claimedBy, workerId), scope));
      // Lapsed and released claims are on the trail, where the claim event names the worker.
      const [trail] = await db
        .select({
          lapsed: sql<number>`count(*) filter (where ${taskEvents.type} in ('claim_expired', 'release') and ${taskEvents.taskId} in (
            select c.task_id from ${taskEvents} c where c.type = 'claim' and c.payload->>'workerId' = ${workerId}
          ))::int`,
        })
        .from(taskEvents)
        .innerJoin(tasks, and(eq(tasks.id, taskEvents.taskId), scope))
        .where(inArray(taskEvents.type, ["claim_expired", "release"]));
      const [panels] = await db
        .select({
          against: sql<number>`count(*) filter (where ${taskEvents.type} = 'panel_fail' and exists (select 1 from ${taskEvents} v where v.task_id = ${taskEvents.taskId} and v.type = 'verdict_pass'))::int`,
          for: sql<number>`count(*) filter (where ${taskEvents.type} = 'panel_pass' and exists (select 1 from ${taskEvents} v where v.task_id = ${taskEvents.taskId} and v.type = 'verdict_fail'))::int`,
        })
        .from(taskEvents)
        .innerJoin(tasks, and(eq(tasks.id, taskEvents.taskId), eq(tasks.claimedBy, workerId), scope))
        .where(inArray(taskEvents.type, ["panel_pass", "panel_fail"]));
      return {
        passed: done?.passed ?? 0,
        failed: done?.failed ?? 0,
        lapsed: trail?.lapsed ?? 0,
        overturnedAgainst: panels?.against ?? 0,
        overturnedFor: panels?.for ?? 0,
        verifiedSince: worker.createdAt,
        proof: worker.testMode
          ? "tester"
          : worker.concordiumRef
            ? "concordium_id"
            : worker.paypalVerified
              ? "paypal"
              : worker.concordiumWalletRef
                ? "concordium_account"
                : null,
      };
    },
  };
}
