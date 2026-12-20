import { FEE_POLICY, readAddons } from "@boreal/core";

import { ccd, SHOWS_CCD, usd } from "../lib/format";

// How a task's money splits, in words, the same on every page and in the agent guide. The
// requester sets the price. The worker gets 80% of it and boreal.work keeps 20%; a fixed
// processing fee is added on top of each task. What boreal.work's share pays for follows the
// rails: PayPal's processing only where PayPal is on.

const amount = (cents: number) => (SHOWS_CCD ? ccd(cents) : usd(cents));

/** "80%": the worker's share of the price. */
export const WORKER_SHARE = `${FEE_POLICY.workerSharePct}%`;

/** "20%": boreal.work's share of the price. */
export const BOREAL_SHARE = `${100 - FEE_POLICY.workerSharePct}%`;

/** "5%": the part of boreal.work's share that pays for review, kept on a fail under boreal.work's review. */
export const REVIEW_SHARE = `${FEE_POLICY.reviewSharePct}%`;

/** "$0.50" ("5 CCD" where the site moves CCD): added to each task. */
export const PROCESSING_FEE = amount(FEE_POLICY.processingFee);

/** "80% to the worker, 20% to boreal.work, plus a $0.50 processing fee per task" */
export const PRICE_SPLIT = `${WORKER_SHARE} to the worker, ${BOREAL_SHARE} to boreal.work, plus a ${PROCESSING_FEE} processing fee per task`;

/** The smallest prices, in words: "$3.00 remote, $5.00 in person". */
export const MINIMUM_PRICES = `${amount(FEE_POLICY.minPriceRemote)} remote, ${amount(FEE_POLICY.minPriceInPerson)} in person`;

/** One line on what boreal.work's share pays for, on a site with PayPal on or off. */
export function serviceFeeCovers(paypal: boolean): string {
  return paypal
    ? "PayPal's processing, AI screening and review, a person when the AI is unsure, and running the service"
    : "the network fees boreal.work sponsors on Concordium, AI screening and review, a person when the AI is unsure, and running the service";
}

/** The fuller breakdown, for the terms. */
export function serviceFeeParts(paypal: boolean): readonly string[] {
  return [
    paypal
      ? "PayPal's processing: about 3.5% + $0.49 to collect the payment and about 2% to pay the worker"
      : "Concordium network fees: boreal.work pays the fee of every funding, payout and refund transfer and every on-chain anchor, so nobody needs CCD",
    "Screening and review by AI, and by a person when the AI is unsure",
    "Running boreal.work: hosting, support and disputes",
  ];
}

const PAYPAL_HERE = readAddons(process.env).paypal;

/** This deployment's line. */
export const SERVICE_FEE_COVERS = serviceFeeCovers(PAYPAL_HERE);

/** This deployment's breakdown. */
export const SERVICE_FEE_PARTS = serviceFeeParts(PAYPAL_HERE);
