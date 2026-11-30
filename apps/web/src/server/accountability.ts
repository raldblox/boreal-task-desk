import "server-only";

import { type AnchorReading, judgeBadge, readAnchor } from "@boreal/concordium";
import { type AccountabilityRecord, checkRecord, DeskError } from "@boreal/desk";

import { NETWORK } from "@/content/agent-guide";

import { gatedEnv, getAddons } from "./addons";
import { getDesk } from "./desk";

// Accountability records over the web: served as JSON and as a page, checked live by /verify,
// exported from /admin. The record itself works on PayPal alone; checking its anchor on
// Concordium needs the Concordium add-on's anchors.

export type VerifyResult = {
  taskId: string | null;
  /** The record's own hash, the trail's chain and the seal event, checked here without trusting boreal.work's database. */
  offline: ReturnType<typeof checkRecord>;
  /** The seal's anchor read from the chain just now, or why it couldn't be. */
  anchor: { state: "checked"; reading: AnchorReading; anchorAccount: string | null; fromBoreal: boolean } | { state: "not_sealed" | "not_anchored_yet" | "anchors_off"; detail: string } | { state: "error"; detail: string };
  /** Whether the record matches the one boreal.work holds for that task (when it holds one). */
  matchesServed: boolean | null;
  verdict: "verified" | "intact_unanchored" | "failed";
};

/** Reads a pasted record or task ID: a UUID, a record URL, or the record JSON. */
export function parseVerifyInput(raw: string): { taskId: string } | { record: AccountabilityRecord } {
  const text = raw.trim();
  const id = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i.exec(text);
  if (text.startsWith("{")) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new DeskError("invalid", "that isn't valid JSON; paste the whole record, or just the task ID");
    }
    const record = parsed as AccountabilityRecord;
    if (!record?.record?.task?.id || !record.integrity?.recordSha256) throw new DeskError("invalid", "that JSON isn't a boreal.work accountability record");
    return { record };
  }
  if (id) return { taskId: id[1]!.toLowerCase() };
  throw new DeskError("invalid", "paste a task ID, a record link, or a record's JSON");
}

/** Checks a record end to end: recomputes its hashes here, then reads its anchor on Concordium. */
export async function verifyRecord(input: { taskId: string } | { record: AccountabilityRecord }): Promise<VerifyResult> {
  const served = await getDesk()
    .accountabilityRecord("taskId" in input ? input.taskId : input.record.record.task.id)
    .catch((error) => {
      if (error instanceof DeskError && error.code === "not_found" && !("taskId" in input)) return null;
      throw error;
    });
  const record = "record" in input ? input.record : served!;
  const offline = checkRecord(record);
  // Compared on what the pasted record recomputes to, not on the hash it states.
  const matchesServed = served ? served.integrity.recordSha256 === offline.computedSha256 : null;
  const seal = record.integrity.seal;
  let anchor: VerifyResult["anchor"];
  if (!seal) {
    anchor = { state: "not_sealed", detail: "The task isn't final yet, or its money hasn't settled: the record is sealed and anchored after that." };
  } else if (!getAddons().on("concordium")) {
    anchor = { state: "anchors_off", detail: "This site runs on PayPal alone; anchors on Concordium are part of the Concordium add-on, which isn't on here." };
  } else {
    // Take the anchor from boreal.work's copy when the pasted one doesn't have it yet.
    const tx = seal.anchorTxHash ?? (served?.integrity.seal?.eventHash === seal.eventHash ? served.integrity.seal.anchorTxHash : null);
    if (tx && !/^[0-9a-f]{64}$/.test(tx)) {
      anchor = { state: "anchors_off", detail: "This seal was anchored by the local stand-in adapters, not on any chain: only a deployment on Concordium testnet or mainnet anchors for real." };
    } else if (!tx) {
      anchor = { state: "not_anchored_yet", detail: "The seal is waiting for its anchor transaction; it usually lands within a minute." };
    } else {
      try {
        const reading = await readAnchor(NETWORK, tx, seal.eventHash);
        // Anyone can register data; only boreal.work's anchor account makes it boreal.work's anchor.
        const anchorAccount = gatedEnv().CONCORDIUM_ANCHOR_ACCOUNT?.trim() || null;
        anchor = { state: "checked", reading, anchorAccount, fromBoreal: anchorAccount !== null && reading.sender === anchorAccount };
      } catch (error) {
        anchor = { state: "error", detail: `Couldn't reach a Concordium ${NETWORK} node: ${error instanceof Error ? error.message : String(error)}` };
      }
    }
  }
  const anchored = anchor.state === "checked" && anchor.reading.status === "finalized" && anchor.reading.matches && anchor.fromBoreal;
  const badAnchor = anchor.state === "checked" && anchor.reading.status === "finalized" && (!anchor.reading.matches || !anchor.fromBoreal);
  const verdict = !offline.ok || badAnchor ? "failed" : anchored ? "verified" : "intact_unanchored";
  return { taskId: record.record.task.id, offline, anchor, matchesServed, verdict };
}

/** The registry check the owner's "check again" button and the link flow use. */
export function registryChecker() {
  return (badge: string, network: "testnet" | "mainnet") => judgeBadge(badge, network);
}
