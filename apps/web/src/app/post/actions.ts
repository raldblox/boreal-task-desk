"use server";

import { isNearRequirement, isPayPalRequirement } from "@boreal/concordium";
import { type Caller, DeskError, taskTotal } from "@boreal/desk";
import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";

import type { ActionState } from "@/app/actions";
import { CHECKOUT_COOKIE } from "@/lib/checkout";
import { parsePoint } from "@/lib/place";
import { getDesk, getRails } from "@/server/desk";
import { kickMonitor } from "@/server/monitor";
import { posterFromSession } from "@/server/poster";

// What a person does with the tasks they post: the same desk commands an agent calls over
// MCP, run as their own requester (server/poster.ts).

const HOUR = 3_600_000;

/** Runs a requester action for the signed-in poster, turning refusals into a message. */
async function asPoster(action: (requester: Caller) => Promise<void>): Promise<ActionState> {
  const poster = await posterFromSession();
  if (!poster) return { error: "Your session has ended. Sign in again." };
  if (!poster.requester) return { error: "You haven't posted a task yet." };
  try {
    await action(poster.requester);
  } catch (error) {
    if (error instanceof DeskError) return { error: error.message };
    console.error("[poster action] failed", error);
    return { error: "Something went wrong. Try again." };
  }
  after(kickMonitor); // a verdict or a cancel settles money now, not at the next cron
  refresh();
  return null;
}

/** /post: a person's task, as post_task takes it. Screening comes next. */
export async function postTask(_prev: ActionState, form: FormData): Promise<ActionState> {
  const poster = await posterFromSession({ create: true }).catch((error: unknown) => {
    if (error instanceof DeskError) return { error: error.message };
    throw error;
  });
  if (!poster) return { error: "Your session has ended. Sign in again." };
  if ("error" in poster) return { error: poster.error };

  const text = (name: string) => String(form.get(name) ?? "").trim();
  const dollars = Number(text("budget"));
  const hours = Number(text("deadlineHours"));
  const country = text("country").toUpperCase();
  // Optional: where the task is. A label alone isn't enough to check photos against, so the
  // point is required once a label is given, and the other way round.
  const kind = text("kind") === "remote" ? "remote" : "in_person";
  const placeLabel = kind === "remote" ? "" : text("placeLabel");
  const placePoint = kind === "remote" ? "" : text("placePoint");
  let place: { label: string; lat: number; lng: number; radiusM: number } | undefined;
  if (placeLabel || placePoint) {
    const point = parsePoint(placePoint);
    if (!placeLabel) return { error: "Add the place's address or name, as a worker would find it." };
    if (!point) return { error: "Paste the place's coordinates (like 10.3236, 123.9447) or a Google Maps or OpenStreetMap link to it." };
    const radius = Number(text("placeRadius"));
    place = { label: placeLabel, ...point, radiusM: Number.isFinite(radius) && radius >= 25 ? Math.min(5_000, Math.round(radius)) : 150 };
  }
  const input = {
    description: text("description"),
    acceptanceCriteria: text("criteria")
      .split("\n")
      .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim())
      .filter(Boolean),
    kind,
    resultFormat: text("resultFormat"),
    requiredAttributes: [
      ...(form.get("adult") === "on" ? [{ attribute: "age_over_18" }] : []),
      ...(country ? [{ attribute: "residency", value: country }] : []),
    ],
    budget: Number.isFinite(dollars) ? Math.round(dollars * 100) : NaN,
    deadline: new Date(Date.now() + (Number.isFinite(hours) && hours > 0 ? hours : 72) * HOUR).toISOString(),
    reviewer: text("reviewer") === "boreal" ? "boreal" : "requester",
    ...(place ? { place } : {}),
  };

  let taskId: string;
  try {
    ({ task: { id: taskId } } = await getDesk().postTask(poster.requester!, input));
  } catch (error) {
    if (error instanceof DeskError) return { error: readable(error.message) };
    console.error("[post task] failed", error);
    return { error: "Something went wrong. Try again." };
  }
  // A second, independent check of the same thing: a different person must do it.
  let pair = "";
  if (form.get("independent") === "on") {
    try {
      await getDesk().postTask(poster.requester!, { ...input, independentOf: taskId });
      pair = "&pair=1";
    } catch (error) {
      if (!(error instanceof DeskError)) console.error("[post task] second check failed", error);
      pair = "&pair=failed";
    }
  }
  after(kickMonitor);
  redirect(`/me/posted/${taskId}?posted=1${pair}`);
}

/** The schema's field paths, in the words the form uses. */
function readable(message: string): string {
  return message
    .replace(/\bdescription: Too small: expected string to have >=20 characters/g, "Describe the task in at least 20 characters")
    .replace(/\bacceptanceCriteria: Too small: expected array to have >=1 items/g, "Add at least one check")
    .replace(/\bacceptanceCriteria: Too big: expected array to have <=10 items/g, "Use at most 10 checks")
    .replace(/\bacceptanceCriteria\.\d+: Too small: expected string to have >=5 characters/g, "Each check needs at least 5 characters")
    .replace(/\bbudget: [^;]*/g, "Enter the pay in dollars, like 5.00")
    .replace(/\bresultFormat: [^;]*/g, "Choose what the worker sends back")
    .replace(/ (\d+) cents/g, (_m, cents: string) => ` $${(Number(cents) / 100).toFixed(2)}`);
}

/**
 * Pay with PayPal, exactly as fund_task does for an agent: from the PayPal account saved on an
 * earlier checkout when there is one, else a new PayPal checkout. PayPal sends the person back
 * to /paypal/approved, which finishes funding (the cookie says which task the order was for).
 */
export async function payTask(taskId: string): Promise<ActionState> {
  const poster = await posterFromSession();
  if (!poster?.requester) return { error: "Your session has ended. Sign in again." };
  const desk = getDesk();
  const paypal = getRails().paypal;
  let approveUrl: string;
  try {
    const task = await desk.getTask(poster.requester, taskId);
    if (task.status !== "awaiting_funding") return { error: "This task isn't waiting for payment." };
    if (!paypal) return { error: "Paying on the website needs PayPal, which isn't switched on here yet." };
    const account = await desk.getAgentAccount(poster.requester);
    const total = taskTotal(task);
    if (total > account.leftToday) {
      return {
        error: `This would pass your daily limit: $${(account.leftToday / 100).toFixed(2)} left today. Get verified on My account to raise it, or try tomorrow.`,
      };
    }
    if (account.savedPaymentMethod && paypal.vault) {
      try {
        await desk.fundTask(poster.requester, task.id, { vault: true }, { rail: "paypal" });
        after(kickMonitor);
        refresh();
        return null;
      } catch (error) {
        // PayPal refused the saved account (say it was removed): approve a new checkout instead.
        if (!(error instanceof DeskError && error.code === "invalid")) throw error;
      }
    }
    const requirement = await paypal.createPaymentRequest(task.id, total);
    if (!isPayPalRequirement(requirement)) throw new Error("the PayPal rail returned a non-PayPal requirement");
    (await cookies()).set(CHECKOUT_COOKIE, `${requirement.nonce}.${task.id}`, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 3 * 60 * 60,
    });
    approveUrl = requirement.extra.approveUrl;
  } catch (error) {
    if (error instanceof DeskError) return { error: error.message };
    console.error("[pay task] failed", error);
    return { error: "PayPal didn't answer. Try again." };
  }
  redirect(approveUrl);
}

export async function cancelTask(taskId: string): Promise<ActionState> {
  return asPoster(async (requester) => {
    await getDesk().cancelTask(requester, taskId);
  });
}

export async function acceptResult(taskId: string): Promise<ActionState> {
  return asPoster(async (requester) => {
    await getDesk().acceptEarly(requester, taskId);
  });
}

/** review_result: pass, or fail citing the rules the result broke. */
export async function reviewResult(taskId: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  return asPoster(async (requester) => {
    const outcome = form.get("outcome") === "fail" ? "fail" : "pass";
    const ruleIds = outcome === "fail" ? form.getAll("ruleId").map(String) : [];
    await getDesk().requesterReview(requester, taskId, { outcome, ruleIds, reasoning: String(form.get("reasoning") ?? "") });
  });
}

export async function disputeAsPoster(taskId: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  return asPoster(async (requester) => {
    await getDesk().disputeVerdict(requester, taskId, String(form.get("reason") ?? ""));
  });
}

/** What the person's NEAR wallet sends to fund a task: an ft_transfer of USDC to escrow. */
export type NearTransfer = { tokenContract: string; payTo: string; amount: string; memo: string; network: "mainnet" | "testnet" };

/**
 * Pay with USDC from the person's NEAR wallet, step 1: the exact ft_transfer to make (token,
 * escrow account, amount in the token's units, and the memo that ties it to this task).
 */
export async function nearTransferFor(taskId: string): Promise<{ transfer: NearTransfer } | { error: string }> {
  const poster = await posterFromSession();
  if (!poster?.requester) return { error: "Your session has ended. Sign in again." };
  const near = getRails().near;
  if (!near) return { error: "USDC on NEAR isn't switched on here." };
  try {
    const task = await getDesk().getTask(poster.requester, taskId);
    if (task.status !== "awaiting_funding") return { error: "This task isn't waiting for payment." };
    const requirement = await near.createPaymentRequest(task.id, taskTotal(task));
    if (!isNearRequirement(requirement)) throw new Error("the NEAR rail returned a non-NEAR requirement");
    return {
      transfer: {
        tokenContract: requirement.asset,
        payTo: requirement.payTo,
        amount: requirement.amount,
        memo: requirement.extra.memo,
        network: requirement.network.endsWith("mainnet") ? "mainnet" : "testnet",
      },
    };
  } catch (error) {
    if (error instanceof DeskError) return { error: error.message };
    console.error("[near transfer] failed", error);
    return { error: "Couldn't prepare the payment. Try again." };
  }
}

/**
 * Step 2: the wallet sent the transfer; the desk checks it on chain inside fund_task's own checks,
 * exactly as for an agent, and the task goes to screening.
 */
export async function fundWithNear(taskId: string, payment: { txHash: string; signerId: string }): Promise<ActionState> {
  const poster = await posterFromSession();
  if (!poster?.requester) return { error: "Your session has ended. Sign in again." };
  const near = getRails().near;
  if (!near) return { error: "USDC on NEAR isn't switched on here." };
  try {
    await getDesk().fundTask(poster.requester, taskId, { confirm: () => near.confirmPayment(taskId, payment) }, { rail: "near" });
  } catch (error) {
    if (error instanceof DeskError) return { error: error.message };
    console.error("[fund with near] failed", error);
    return { error: error instanceof Error ? `The payment couldn't be confirmed: ${error.message}` : "The payment couldn't be confirmed." };
  }
  after(kickMonitor);
  redirect(`/me/posted/${taskId}?funded=1`);
}
