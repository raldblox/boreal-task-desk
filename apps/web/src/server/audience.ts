import "server-only";

import { getAddons } from "@/server/addons";
import { paymentRails } from "@/server/desk";
import { paypalLoginEnabled } from "@/server/paypal-accounts";
import { passportReady } from "@/server/zkpassport";
import { PAY_ASSET } from "@/content/currency";

// What this site offers each audience right now, so the door pages (/opportunities, /business)
// never promise a way in or a way to be paid that is switched off here. concordium.boreal.work,
// for one, has no PayPal at all.

const PAYOUT: Record<string, string> = {
  paypal: "to your PayPal account",
  concordium: `in ${PAY_ASSET}, to your Concordium account`,
  near: "in USDC, to your NEAR wallet",
  evm: "in USDC, to your wallet",
};

/** How a worker can be paid here, in the order the site prefers. */
export function payoutWays(): string[] {
  return paymentRails().map((rail) => PAYOUT[rail]).filter((x): x is string => Boolean(x));
}

/** How a person can prove they're a real, verified person here. */
export function verifyWays(): { name: string; detail: string }[] {
  const addons = getAddons();
  return [
    paypalLoginEnabled() && { name: "PayPal", detail: "a PayPal account PayPal has verified" },
    addons.on("concordium") && { name: "Concordium ID", detail: "the free Concordium ID App, with your passport or national ID" },
    passportReady() && { name: "Your passport", detail: "the free ZKPassport app reads your passport’s chip" },
  ].filter((x): x is { name: string; detail: string } => Boolean(x));
}

/** "A, B or C". */
export function orList(words: string[]): string {
  return words.length < 2 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} or ${words.at(-1)}`;
}
