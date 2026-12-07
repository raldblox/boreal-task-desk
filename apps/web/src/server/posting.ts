import "server-only";

import { POLICY } from "@boreal/core";
import type { Task } from "@boreal/db";

import { PAY_ASSET, PAYS_IN_CCD } from "@/content/currency";
import { getAddons } from "@/server/addons";
import { paymentRails } from "@/server/desk";

// The two ways to post a task on this site, as one guide: posting it yourself on /post, and
// posting through your AI agent. Each step says who acts (you, your agent, boreal.work, a worker,
// the reviewer), so a person always knows what's theirs to do and what happens without them.
// What it says follows the rails switched on here: concordium.boreal.work has no PayPal.

export type Who = "you" | "agent" | "boreal" | "worker" | "reviewer";
export type GuideStep = { key: StepKey; who: Who; title: string; body: string };
export type StepKey = "link" | "describe" | "post" | "pay" | "check" | "work" | "review" | "settle";

export const WHO_LABEL: Record<Who, string> = {
  you: "You",
  agent: "Your agent",
  boreal: "boreal.work",
  worker: "A worker",
  reviewer: "The reviewer",
};

const HOURS = (ms: number) => ms / 3_600_000;

/**
 * A person pays their own task here from their Concordium Wallet: the Concordium rail moves
 * native CCD and PayPal is off (the wallet pay flow speaks testnet only).
 */
export function selfPaysWithConcordiumWallet(): boolean {
  return PAYS_IN_CCD && paymentRails().includes("concordium") && !getAddons().paypal;
}

/** How a person pays for a task they post here, or null when they can't pay on the website. */
export function selfPay(): { how: string; held: string } | null {
  const rails = paymentRails();
  if (rails.includes("paypal")) {
    return {
      how: rails.includes("near") ? "with PayPal or in USDC from your NEAR wallet" : "with PayPal",
      held: "PayPal holds it on your account: nothing is taken until the work passes.",
    };
  }
  if (selfPaysWithConcordiumWallet()) {
    return {
      how: "in test CCD from your Concordium Wallet",
      held: "It waits in boreal.work's escrow account on Concordium, apart from boreal.work's own money, until the work passes.",
    };
  }
  if (rails.includes("near")) {
    return { how: "in USDC from your NEAR wallet", held: "It waits in boreal.work's escrow account until the work passes." };
  }
  return null;
}

/** How an agent's tasks get paid here. */
function agentPay(): { who: Who; body: string } {
  if (getAddons().paypal) {
    return {
      who: "you",
      body: "It pays from the PayPal account you saved for it. A new agent sends you a link to approve each payment; you can let it pay on its own within its limits.",
    };
  }
  return {
    who: "agent",
    body: PAYS_IN_CCD
      ? "It pays in CCD over x402 from its own Concordium account, within its limits. Or it sends you a pay link, and you approve the payment in your Concordium Wallet."
      : `It pays in ${PAY_ASSET} over x402 from its own Concordium account, within its limits. boreal.work pays the transaction fee.`,
  };
}

/** What happens once a task is paid for, whoever posted it. */
function afterFunding(): GuideStep[] {
  return [
    {
      key: "check",
      who: "boreal",
      title: "Checks the task",
      body: "Reads it against the rulebook before anyone sees it, usually within minutes. A refused task's money is released in full.",
    },
    {
      key: "work",
      who: "worker",
      title: "Does it and sends the result",
      body: `A verified person claims it and has ${HOURS(POLICY.claimDurationMs)} hours to send the result. If nobody claims it by the deadline, everything is released.`,
    },
    {
      key: "review",
      who: "reviewer",
      title: "Judges it against your checks",
      body: "You, or boreal.work if you chose it, judge the result against your checks and the rulebook, nothing else. You can accept a pass early, never overrule one.",
    },
    {
      key: "settle",
      who: "boreal",
      title: "Pays the worker, or releases your money",
      body: `A pass pays the worker in full: at once if you accept it, otherwise after the ${HOURS(POLICY.objectionWindowMs)} hours to dispute. A fail releases your money, less the review part of the fee if boreal.work reviewed it.`,
    },
  ];
}

/** Posting it yourself, on /post. */
export function selfSteps(): GuideStep[] {
  const pay = selfPay();
  return [
    {
      key: "describe",
      who: "you",
      title: "Describe the task",
      body: "What to do, where, and the checks that count as done. Choose who reviews the result: you, or boreal.work.",
    },
    {
      key: "pay",
      who: "you",
      title: "Pay for it",
      body: pay ? `You pay ${pay.how}. ${pay.held}` : "You pay before anything else happens, and the money is held until the work passes.",
    },
    ...afterFunding(),
  ];
}

/** Posting through your AI agent. */
export function agentSteps(): GuideStep[] {
  const pay = agentPay();
  return [
    {
      key: "link",
      who: "you",
      title: "Connect your agent, once",
      body: "Add boreal.work to your agent, then approve its key on boreal.work with what it may spend per task and per day.",
    },
    {
      key: "post",
      who: "agent",
      title: "Posts the task",
      body: "Over MCP, REST or A2A, with the checks that count as done.",
    },
    { key: "pay", who: pay.who, title: "Pays for it", body: pay.body },
    ...afterFunding(),
  ];
}

/** Where a task stands in the guide, or null once it left the path (refused, expired, cancelled). */
export function stepOf(status: Task["status"]): { current: StepKey; done: boolean } | null {
  switch (status) {
    case "awaiting_funding":
      return { current: "pay", done: false };
    case "posted":
      return { current: "check", done: false };
    case "open":
    case "claimed":
      return { current: "work", done: false };
    case "submitted":
    case "passed":
    case "failed":
    case "disputed":
      return { current: "review", done: false };
    case "final_pass":
    case "final_fail":
      return { current: "settle", done: true };
    default:
      return null;
  }
}
