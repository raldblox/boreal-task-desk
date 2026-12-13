"use server";

import { DeskError } from "@boreal/desk";
import { refresh } from "next/cache";
import { after } from "next/server";

import { registryChecker } from "@/server/accountability";
import { getDesk, getPayPal } from "@/server/desk";
import { kickMonitor } from "@/server/monitor";
import { workerFromSession } from "@/server/session";

// What an owner does to their own agents from My account, and their answer to a payment an
// agent asked for. The desk checks ownership on every call and writes each change to its
// audit trail; this file only reads the form.

export type OwnerActionState = { error?: string; ok?: string } | null;

/** Dollars typed by the owner, as whole cents. */
const cents = (value: FormDataEntryValue | null) => Math.round(Number(String(value ?? "").replace(/[$,\s]/g, "")) * 100);

async function asOwner(run: (workerId: string) => Promise<string>): Promise<OwnerActionState> {
  const worker = await workerFromSession();
  if (!worker || worker.role !== "worker") return { error: "Your session has ended. Sign in again." };
  try {
    const ok = await run(worker.workerId);
    refresh();
    return { ok };
  } catch (error) {
    if (error instanceof DeskError) return { error: error.message };
    console.error("[owner action] failed", error);
    return { error: "Something went wrong. Try again." };
  }
}

export async function setAgentPaused(agentId: string, paused: boolean, _prev: OwnerActionState, _form: FormData): Promise<OwnerActionState> {
  return asOwner(async (workerId) => {
    await getDesk().ownerSetPaused(workerId, agentId, paused);
    return paused ? "Paused. It can't post, pay, accept or review until you resume it." : "Resumed.";
  });
}

/** The company the owner posts for: its LEI, confirmed as issued and active with GLEIF first. */
export async function setOwnerLei(_prev: OwnerActionState, form: FormData): Promise<OwnerActionState> {
  const lei = String(form.get("lei") ?? "").trim().toUpperCase();
  if (!lei) {
    return asOwner(async (workerId) => {
      await getDesk().ownerSetLei(workerId, null);
      return "LEI removed.";
    });
  }
  let name: string;
  try {
    const res = await fetch(`https://api.gleif.org/api/v1/lei-records/${encodeURIComponent(lei)}`, { signal: AbortSignal.timeout(10_000) });
    if (res.status === 404) return { error: "GLEIF has no record of that LEI." };
    if (!res.ok) return { error: "GLEIF didn't answer; try again in a minute." };
    const record = (await res.json()) as { data?: { attributes?: { registration?: { status?: string }; entity?: { status?: string; legalName?: { name?: string } } } } };
    const attrs = record.data?.attributes;
    if (attrs?.registration?.status !== "ISSUED" || attrs.entity?.status !== "ACTIVE") return { error: "GLEIF lists that LEI as lapsed or inactive." };
    name = attrs.entity.legalName?.name ?? lei;
  } catch {
    return { error: "GLEIF didn't answer; try again in a minute." };
  }
  return asOwner(async (workerId) => {
    await getDesk().ownerSetLei(workerId, lei);
    return `Saved: ${name}. It now shows on your agents' accountability records.`;
  });
}

export async function recheckAgentBadge(agentId: string, _prev: OwnerActionState, _form: FormData): Promise<OwnerActionState> {
  return asOwner(async (workerId) => {
    const { outcome, detail } = await getDesk().ownerRecheckBadge(workerId, agentId, registryChecker());
    if (outcome === "valid") return "The Agent Registry confirms the badge. Its spending is back on.";
    if (outcome === "unknown") return `The Agent Registry didn't answer (${detail ?? "no answer"}). Nothing changed; try again in a minute.`;
    return `Still not checking out: ${detail ?? "the registry said no"}. Fix the entry in the Agent Registry, or remove the badge.`;
  });
}

export async function removeAgentBadge(agentId: string, _prev: OwnerActionState, form: FormData): Promise<OwnerActionState> {
  if (form.get("confirm") !== "on") return { error: "Tick the box to confirm." };
  return asOwner(async (workerId) => {
    await getDesk().ownerRemoveBadge(workerId, agentId);
    return "Badge removed. The agent can spend again, under the limits for unverified agents.";
  });
}

export async function revokeAgentKey(agentId: string, _prev: OwnerActionState, form: FormData): Promise<OwnerActionState> {
  if (form.get("confirm") !== "on") return { error: "Tick the box to confirm." };
  return asOwner(async (workerId) => {
    await getDesk().ownerRevokeKey(workerId, agentId);
    return "Key revoked. The agent needs a new link from you to get another.";
  });
}

export async function setAgentLimits(agentId: string, _prev: OwnerActionState, form: FormData): Promise<OwnerActionState> {
  return asOwner(async (workerId) => {
    await getDesk().ownerSetLimits(workerId, agentId, {
      maxTaskBudget: cents(form.get("maxTaskBudget")),
      maxDailySpend: cents(form.get("maxDailySpend")),
      spendingMode: form.get("spendingMode") === "auto" ? "auto" : "ask",
    });
    return "Saved. The new limits apply from its next payment.";
  });
}

/** Lets the agent hand out member invite links to the owner's teams, or stops it. */
export async function setAgentMayInvite(agentId: string, mayInvite: boolean, _prev: OwnerActionState, _form: FormData): Promise<OwnerActionState> {
  return asOwner(async (workerId) => {
    await getDesk().ownerSetMayInvite(workerId, agentId, mayInvite);
    return mayInvite
      ? "It can now make member invite links for teams you own or manage. Each shows on the team page as made by this agent."
      : "It can no longer make or withdraw invite links. Links it already made still work until you withdraw them on the team page.";
  });
}

export async function disconnectAgentPayPal(agentId: string, _prev: OwnerActionState, form: FormData): Promise<OwnerActionState> {
  if (form.get("confirm") !== "on") return { error: "Tick the box to confirm." };
  return asOwner(async (workerId) => {
    const { vaultId } = await getDesk().ownerDisconnectPayment(workerId, agentId);
    // boreal.work has already forgotten it; also ask PayPal to delete the saved account.
    const paypal = getPayPal();
    if (paypal) {
      await paypal.client.request("DELETE", `/v3/vault/payment-tokens/${encodeURIComponent(vaultId)}`).catch((error) => {
        console.error("[owner action] PayPal didn't delete the saved account", error);
      });
    }
    return "PayPal disconnected. The agent will send you a checkout link to pay.";
  });
}

export async function decideApproval(approvalId: string, decision: "approve" | "decline", _prev: OwnerActionState, _form: FormData): Promise<OwnerActionState> {
  return asOwner(async (workerId) => {
    const result = await getDesk().decideFundingApproval(workerId, approvalId, decision);
    if (result.status === "declined") return "Declined. Nothing was held.";
    after(kickMonitor); // screening starts once the money is held
    const failed = result.failed.length ? ` ${result.failed.length} couldn't be paid for; each task says why.` : "";
    return `Approved. ${result.funded.length} ${result.funded.length === 1 ? "task" : "tasks"} paid for.${failed}`;
  });
}
