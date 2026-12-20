// Fee rules (decided Dec 19, 2026). All amounts are integer minor units (US cents), so no
// rounding error reaches the ledger.
//
// The buyer (a person or an agent) sets each task's price. The worker keeps 80% of it and
// boreal.work keeps 20%; inside the ledger boreal.work's share is two parts: the review part (5%
// of the price, paid to whoever reviews; none when the requester reviews the result itself, so
// boreal.work keeps the whole 20%) and the platform part (the rest). On top of the price the buyer
// pays a $0.50 processing fee per task, held with the price at funding ("charged at posting") and:
//   - refunded if the task closes before anyone ever claimed it (expiry, cancel, refusal);
//   - paid to the worker if the buyer cancels after they claimed it;
//   - otherwise kept by boreal.work (a pass, a fail, or an expiry after a claim lapsed).

export const FEE_POLICY = {
  /** The worker's share of the price, in percent. */
  workerSharePct: 80,
  /** The review part of boreal.work's 20%, in percent of the price. */
  reviewSharePct: 5,
  /** The processing fee the buyer pays on top of every task. */
  processingFee: 50,
  /** Lowest price a buyer can set: $3 for a remote task, $5 for an in-person one. */
  minPriceRemote: 300,
  minPriceInPerson: 500,
  requesterDepositRate: 0.1,
  requesterDepositMin: 50,
  workerDepositRate: 0.1,
  workerDepositMax: 100,
} as const;

export interface FeeQuote {
  /** The task's price, as the buyer set it. */
  price: number;
  /** The worker's pay: 80% of the price. Stored on the task as `budget`. */
  budget: number;
  /** boreal.work's platform part: 20% of the price less the review part. */
  platformFee: number;
  /** The review part: 5% of the price, none when the requester reviews. */
  reviewFee: number;
  /** boreal.work's share of the price: platformFee + reviewFee (20%). */
  serviceFee: number;
  /** The $0.50 processing fee on top of the price. */
  processingFee: number;
  /** What the buyer pays into escrow to open the task: price + processing fee. */
  total: number;
}

function assertMinorUnits(amount: number, name: string): void {
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new RangeError(`${name} must be a positive integer in minor units`);
  }
}

/**
 * Splits a price the buyer set. The worker's 80% is rounded up to the cent, so rounding always
 * favours the worker. `reviewer: "requester"` tasks carry no review part.
 */
export function quoteFees(price: number, { reviewer = "boreal" }: { reviewer?: "boreal" | "requester" } = {}): FeeQuote {
  assertMinorUnits(price, "price");
  const budget = Math.ceil((price * FEE_POLICY.workerSharePct) / 100);
  const serviceFee = price - budget;
  const reviewFee = reviewer === "requester" ? 0 : Math.min(serviceFee, Math.floor((price * FEE_POLICY.reviewSharePct) / 100));
  const platformFee = serviceFee - reviewFee;
  const processingFee = FEE_POLICY.processingFee;
  return { price, budget, platformFee, reviewFee, serviceFee, processingFee, total: price + processingFee };
}

/** The lowest price a buyer can set for a task of this kind. */
export function minimumPrice(kind: "in_person" | "remote" | string): number {
  return kind === "remote" ? FEE_POLICY.minPriceRemote : FEE_POLICY.minPriceInPerson;
}

/** A task's price as the buyer set it, from its stored parts. */
export function priceOf(task: { budget: number; platformFee: number; reviewFee: number }): number {
  return task.budget + task.platformFee + task.reviewFee;
}

/**
 * The largest price whose total (price plus the processing fee) fits in `available` cents, or
 * null when even the smallest task doesn't fit. Used when a buyer pays a fixed amount elsewhere
 * (NEAR Agent Market) and the task's price is what's left after the processing fee.
 */
export function budgetWithin(available: number, _options: { reviewer?: "boreal" | "requester" } = {}): number | null {
  if (!Number.isSafeInteger(available) || available <= 0) return null;
  const price = available - FEE_POLICY.processingFee;
  return price > 0 ? price : null;
}

export function disputeDeposit(budget: number, by: "requester" | "worker"): number {
  assertMinorUnits(budget, "budget");
  if (by === "requester") {
    return Math.max(
      FEE_POLICY.requesterDepositMin,
      Math.ceil(budget * FEE_POLICY.requesterDepositRate),
    );
  }
  // The cap keeps disputes affordable for workers.
  return Math.min(FEE_POLICY.workerDepositMax, Math.ceil(budget * FEE_POLICY.workerDepositRate));
}
