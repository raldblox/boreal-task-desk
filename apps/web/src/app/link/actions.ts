"use server";

import { BadgeError, badgeProofMessage, hostedAgentCard, judgeBadge, readRegistration, sha256Hex, verifyAccountSignature } from "@boreal/concordium";
import { DeskError, type VerifiedBadge } from "@boreal/desk";
import { redirect } from "next/navigation";

import { NETWORK, SITE } from "@/content/agent-guide";
import { getDesk } from "@/server/desk";
import { workerFromSession } from "@/server/session";
import { getAddons } from "@/server/addons";

export type LinkActionState = { error?: string } | null;

/** Dollars typed by the owner, as whole cents. */
const cents = (value: FormDataEntryValue | null) => Math.round(Number(String(value ?? "").replace(/[$,\s]/g, "")) * 100);

/**
 * Checks the badge the owner gave: it must be an active entry in this network's Agent Registry
 * (testnet `<12802,0>` on testnet.boreal.work, mainnet `<10082,0>` on boreal.work) whose card
 * matches its pinned hash, and the account that owns it must have signed this link's message.
 */
async function verifyBadge(code: string, form: FormData): Promise<VerifiedBadge | undefined> {
  const badge = String(form.get("badge") ?? "").trim();
  if (!badge) return undefined;
  if (!getAddons().on("concordium")) {
    throw new BadgeError("the Verified by Concordium badge needs the Concordium integration, which isn't on here; approve without it");
  }
  const registerTx = String(form.get("registerTx") ?? "").trim();
  if (registerTx) {
    // Registered here, from the owner's wallet: the transaction itself proves the entry is theirs.
    const registered = await registrationProof(code, registerTx);
    if (registered.badge !== badge) throw new BadgeError("that badge isn't the one you just registered");
    const check = await judgeBadge(badge, NETWORK);
    if (check.outcome === "lapsed") throw new BadgeError(check.detail ?? `that badge isn't valid on ${NETWORK}`);
    // "unknown" (the registry couldn't answer or fetch the card yet) is fine here: the chain already
    // showed an Active entry with our card's hash, and the 6-hourly re-check follows up.
    const known = check.outcome === "valid" ? check : { outcome: "valid" as const, ownerAccount: registered.owner, registryStatus: "Active", cardSha256: registered.metadataHashHex, detail: null };
    return { registryId: badge, network: NETWORK, ownerAccount: registered.owner, check: known, proof: "registered" };
  }
  const account = String(form.get("badgeAccount") ?? "");
  const signature = String(form.get("badgeSignature") ?? "");
  if (!account || !signature) throw new BadgeError("sign with the Concordium wallet that owns the badge first");
  const check = await judgeBadge(badge, NETWORK);
  if (check.outcome === "unknown") throw new BadgeError(`the Agent Registry didn't answer (${check.detail ?? "no answer"}); try again`);
  if (check.outcome !== "valid") throw new BadgeError(check.detail ?? `that badge isn't valid on ${NETWORK}`);
  if (check.ownerAccount !== account) {
    throw new BadgeError("the wallet account you signed with doesn't own that badge; sign with the owner account");
  }
  let parsed: Parameters<typeof verifyAccountSignature>[3];
  try {
    parsed = JSON.parse(signature);
  } catch {
    throw new BadgeError("that signature isn't readable; sign again");
  }
  const valid = await verifyAccountSignature(NETWORK, account, badgeProofMessage({ code, badge }), parsed);
  if (!valid) throw new BadgeError("that signature doesn't check out; sign again");
  return { registryId: badge, network: NETWORK, ownerAccount: account, check, proof: "signature" };
}

/** Where boreal.work hosts the card for a link's agent. */
const cardUrl = (linkId: string) => `${SITE}/agents/card/${linkId}`;

/**
 * Reads the owner's registration transaction and checks it registered this link's agent: the URI
 * is this link's hosted card (whose id only the approve page shows), the hash is that card's, and
 * the new entry belongs to the account that sent it.
 */
async function registrationProof(code: string, txHash: string) {
  const link = await getDesk().getAgentLink(code);
  if (!link.registryCard) throw new BadgeError("start the registration from this page first");
  const registration = await readRegistration(NETWORK, txHash);
  if (registration.status === "pending") throw new BadgeError("the registration hasn't finalized yet; wait a few seconds and try again");
  if (registration.status === "missing") throw new BadgeError(`that transaction isn't on ${NETWORK}; check your wallet is on ${NETWORK}`);
  if (registration.status === "failed") throw new BadgeError(`the registration failed: ${registration.reason}`);
  if (registration.agentUri !== cardUrl(link.id) || registration.metadataHashHex !== sha256Hex(link.registryCard)) {
    throw new BadgeError("that registration isn't for this agent");
  }
  if (registration.owner !== registration.sender) throw new BadgeError("that registration belongs to another account");
  return registration;
}

export type RegistrationStart = { network: typeof NETWORK; agentUri: string; cardSha256: string } | { error: string };

/** The owner chose to register the agent: host its card and say what the wallet should sign. */
export async function startRegistration(code: string): Promise<RegistrationStart> {
  const worker = await workerFromSession();
  if (!worker || worker.role !== "worker") return { error: "Your session has ended. Sign in again." };
  if (!getAddons().on("concordium")) return { error: "The Concordium integration isn't on here." };
  try {
    const { linkId, card } = await getDesk().hostAgentCard(worker.workerId, code, ({ name, description }) =>
      hostedAgentCard({ name, description, site: SITE }),
    );
    return { network: NETWORK, agentUri: cardUrl(linkId), cardSha256: sha256Hex(card) };
  } catch (error) {
    if (error instanceof DeskError) return { error: error.message };
    console.error("[link] start registration failed", error);
    return { error: "Something went wrong. Try again." };
  }
}

export type RegistrationResult = { badge: string; account: string } | { error: string };

/** The wallet sent the registration: wait for it, and hand back the new badge. */
export async function confirmRegistration(code: string, txHash: string): Promise<RegistrationResult> {
  const worker = await workerFromSession();
  if (!worker || worker.role !== "worker") return { error: "Your session has ended. Sign in again." };
  try {
    const registered = await registrationProof(code, txHash);
    return { badge: registered.badge, account: registered.owner };
  } catch (error) {
    if (error instanceof DeskError || error instanceof BadgeError) return { error: error.message };
    console.error("[link] confirm registration failed", error);
    return { error: "Couldn't read the registration. Try again." };
  }
}

export async function approveLink(code: string, _prev: LinkActionState, form: FormData): Promise<LinkActionState> {
  const worker = await workerFromSession();
  if (!worker || worker.role !== "worker") return { error: "Your session has ended. Sign in again." };
  let agentId: string;
  try {
    const replaceAgentId = String(form.get("replaceAgentId") ?? "");
    ({ agentId } = await getDesk().approveAgentLink(worker.workerId, code, {
      name: String(form.get("name") ?? ""),
      maxTaskBudget: cents(form.get("maxTaskBudget")),
      maxDailySpend: cents(form.get("maxDailySpend")),
      replaceAgentId: replaceAgentId && replaceAgentId !== "new" ? replaceAgentId : undefined,
      spendingMode: form.get("spendingMode") === "auto" ? "auto" : "ask",
      mayInvite: form.get("mayInvite") === "on",
      badge: await verifyBadge(code, form),
    }));
  } catch (error) {
    if (error instanceof DeskError || error instanceof BadgeError) return { error: error.message };
    console.error("[link] approve failed", error);
    return { error: "Something went wrong. Try again." };
  }
  redirect(`/link/${code}?done=approved&agent=${agentId}`);
}

export async function denyLink(code: string): Promise<void> {
  const worker = await workerFromSession();
  if (!worker || worker.role !== "worker") redirect(`/signin?next=/link/${code}`);
  await getDesk().denyAgentLink(worker.workerId, code).catch(() => {});
  redirect(`/link/${code}?done=denied`);
}
