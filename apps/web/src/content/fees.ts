import { FEE_POLICY, readAddons } from "@boreal/core";

import { ccd, SHOWS_CCD, usd } from "../lib/format";

// The service fee in words, the same on every page and in the agent guide. It is one fee on top
// of the worker's pay, which the worker receives in full; it is not all boreal.work's to keep.
// What it covers follows the rails: PayPal's processing only where PayPal is on.

const pct = (rate: number) => `${Math.round(rate * 100)}%`;
// The fixed part in the currency this site shows: "$0.50", or "5 CCD" where it moves CCD.
const fixed = SHOWS_CCD ? ccd(FEE_POLICY.platformFixed) : usd(FEE_POLICY.platformFixed);

/** "15% + $0.50" ("15% + 5 CCD" where the site moves CCD) */
export const SERVICE_FEE = `${pct(FEE_POLICY.platformRate + FEE_POLICY.reviewRate)} + ${fixed}`;

/** "10% + $0.50": when the requester reviews the result itself. */
export const SERVICE_FEE_SELF_REVIEW = `${pct(FEE_POLICY.platformRate)} + ${fixed}`;

/** One line on what the fee pays for, on a site with PayPal on or off. */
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
