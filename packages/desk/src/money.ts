import { ledgerEntries, outbox, type Task, type Transaction } from "@boreal/db";

type Account = (typeof ledgerEntries.$inferInsert)["toAccount"];

interface Movement {
  key: string;
  to: Exclude<Account, "escrow">;
  party: string | null;
  amount: number;
}

export function taskTotal(task: Task): number {
  return task.budget + task.platformFee + task.reviewFee + task.processingFee;
}

/** Every entry names the rail and asset its money moves on, so no total ever mixes two. */
function railOf(task: Task) {
  return { rail: task.paymentRail, asset: task.fundingAsset };
}

export const fundingKey = (taskId: string) => `${taskId}:fund`;

/**
 * Funding has already settled on-chain (x402 confirmed it), so the entry is settled at once.
 * A held payment (a PayPal authorization) stays pending until it is captured or released.
 */
export async function recordFunding(
  tx: Transaction,
  task: Task,
  payment: { txHash: string; hold?: string },
  at: Date,
): Promise<void> {
  await tx.insert(ledgerEntries).values({
    taskId: task.id,
    idempotencyKey: fundingKey(task.id),
    fromAccount: "requester",
    toAccount: "escrow",
    party: task.agentId,
    amount: taskTotal(task),
    ...railOf(task),
    status: payment.hold ? "pending" : "settled",
    txHash: payment.txHash,
    createdAt: at,
    updatedAt: at,
  });
}

export type Settlement = "pass" | "fail" | "refund";

/**
 * Where the $0.50 processing fee goes (decided Dec 19, 2026): back to the buyer when nobody ever
 * claimed the task, to the worker whose claim the buyer cancelled, otherwise to boreal.work.
 */
export type ProcessingFeeTo = "requester" | "worker" | "operating";

/**
 * Moves a final task's money out of escrow. Pass pays the worker, the reviewer and boreal.
 * Fail returns the price less the review part, and still pays the reviewer. Refund (cancelled,
 * refused or expired before review) returns the price. The processing fee follows `processingTo`:
 * boreal.work's on a pass or fail, the buyer's or the worker's on a refund.
 */
export function settlementMovements(task: Task, outcome: Settlement, processingTo: ProcessingFeeTo = outcome === "refund" ? "requester" : "operating"): Movement[] {
  const requester = { to: "requester" as const, party: task.agentId };
  const fee = task.processingFee;
  switch (outcome) {
    case "pass":
      return [
        { key: `${task.id}:pay-worker`, to: "worker", party: task.claimedBy, amount: task.budget },
        { key: `${task.id}:pay-reviewer`, to: "reviewer", party: task.reviewerRef, amount: task.reviewFee },
        { key: `${task.id}:platform-fee`, to: "operating", party: null, amount: task.platformFee + fee },
      ];
    case "fail":
      return [
        { key: `${task.id}:refund`, ...requester, amount: task.budget + task.platformFee },
        { key: `${task.id}:pay-reviewer`, to: "reviewer", party: task.reviewerRef, amount: task.reviewFee },
        { key: `${task.id}:processing-fee`, to: "operating", party: null, amount: fee },
      ];
    case "refund": {
      const price = task.budget + task.platformFee + task.reviewFee;
      if (processingTo === "requester") return [{ key: `${task.id}:refund`, ...requester, amount: price + fee }];
      return [
        { key: `${task.id}:refund`, ...requester, amount: price },
        processingTo === "worker"
          ? { key: `${task.id}:processing-fee`, to: "worker" as const, party: task.claimedBy, amount: fee }
          : { key: `${task.id}:processing-fee`, to: "operating" as const, party: null, amount: fee },
      ];
    }
  }
}

/** Writes pending ledger entries and queues each transfer; the worker sends them with retries. */
export async function settle(
  tx: Transaction,
  task: Task,
  outcome: Settlement,
  at: Date,
  processingTo?: ProcessingFeeTo,
): Promise<void> {
  const movements = settlementMovements(task, outcome, processingTo).filter((m) => m.amount > 0);
  if (movements.length === 0) return;

  const inserted = await tx
    .insert(ledgerEntries)
    .values(
      movements.map((m) => ({
        taskId: task.id,
        idempotencyKey: m.key,
        fromAccount: "escrow" as const,
        toAccount: m.to,
        party: m.party,
        amount: m.amount,
        ...railOf(task),
        // Test money never moves on-chain: settled on the spot, with nothing sent.
        ...(task.test ? { status: "settled" as const, txHash: `test:${m.key}` } : {}),
        createdAt: at,
        updatedAt: at,
      })),
    )
    .onConflictDoNothing({ target: ledgerEntries.idempotencyKey })
    .returning({ key: ledgerEntries.idempotencyKey });

  // Only queue transfers for entries written now, so a repeat can never send twice.
  const fresh = new Set(inserted.map((row) => row.key));
  const queued = movements.filter((m) => fresh.has(m.key));
  if (queued.length === 0 || task.test) return;

  if (task.fundingHold) {
    // The money is still only held: take what leaves for others, and the rest goes back to
    // the payer with the hold. Payouts are queued once the capture has gone through.
    const amount = queued.filter((m) => m.to !== "requester").reduce((sum, m) => sum + m.amount, 0);
    await tx.insert(outbox).values({
      kind: amount > 0 ? ("capture" as const) : ("release" as const),
      payload: { taskId: task.id, hold: task.fundingHold, amount, key: `${task.id}:${amount > 0 ? "capture" : "release"}` },
      nextAttemptAt: at,
      createdAt: at,
    });
    return;
  }

  await tx.insert(outbox).values(
    queued.map((m) => ({
      kind: m.to === "requester" ? ("refund" as const) : ("payout" as const),
      payload: { ledgerKey: m.key, to: m.to, party: m.party, amount: m.amount },
      nextAttemptAt: at,
      createdAt: at,
    })),
  );
}
