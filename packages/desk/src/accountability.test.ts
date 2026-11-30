import { createDevConcordium, type PayingConcordium, signDevPayment } from "@boreal/concordium";
import { adminActions, agents, badgeChecks, type Database, eq, ownerActions, owners, taskEvents } from "@boreal/db";
import { createTestDb } from "@boreal/db/testing";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { checkRecord } from "./accountability";
import type { BadgeChecker, BadgeCheckResult } from "./badges";
import { type Caller, createDesk, type Desk } from "./desk";
import { DeskError } from "./errors";
import { ledgerEscrowBalance } from "./outbox";

const HOUR = 60 * 60 * 1000;
const secret = "s".repeat(32);
const reviewer: Caller = { role: "reviewer", reviewerRef: "boreal-ai-reviewer" };
const OWNER_ACCOUNT = "4K3XH1FmdHcNHjrtqZ7qy1eBokdpygFi41LGar3TFDDMnmwy9A";

let db: Database;
let close: () => Promise<void>;
let clock: Date;
let concordium: PayingConcordium;
let desk: Desk;
let requester: Caller;

async function seedAgent(registryId: string, badged = false) {
  const [owner] = await db.insert(owners).values({ kind: "individual", verifiedRef: `owner-${registryId}` }).returning();
  const [agent] = await db
    .insert(agents)
    .values({
      ownerId: owner!.id,
      registryId,
      name: registryId,
      maxTaskBudget: 5_000,
      maxDailySpend: 50_000,
      refundAddress: `acct-${registryId}`,
      ...(badged ? { badgeVerifiedAt: clock, badgeNetwork: "testnet", ownerAccount: OWNER_ACCOUNT, badgeCheckedAt: clock } : {}),
    })
    .returning();
  return agent!;
}

const taskInput = (budget = 1_000) => ({
  description: "Photograph item X on the shelf at the Manila shop, with its price tag visible.",
  acceptanceCriteria: ["Photo shows item X on a shelf"],
  requiredAttributes: [{ attribute: "residency", value: "PH" }],
  resultFormat: "photo",
  budget,
  deadline: new Date(clock.getTime() + 24 * HOUR).toISOString(),
});

async function fundedTask(caller = requester) {
  const { task, quote } = await desk.postTask(caller, taskInput());
  const requirement = await concordium.payments.createPaymentRequest(task.id, quote.total);
  const payment = { requirement, signature: signDevPayment(secret, requirement) };
  await desk.fundTask(caller, task.id, { confirm: () => concordium.payments.confirmPayment(task.id, payment) });
  await desk.screenTask(reviewer, task.id, { outcome: "ok" });
  return task.id;
}

async function passedAndPaid() {
  const id = await fundedTask();
  const request = await desk.workerProofRequest([]);
  const worker = await desk.signInWorker(request, { pseudonym: "ph-1", attributes: { residency: "PH" } }, "acct-ph-1");
  const caller: Caller = { role: "worker", workerId: worker.id };
  await desk.claimTask(caller, id);
  await desk.submitResult(caller, id, { fileUrls: [`submissions/${id}/photo.jpg`] });
  await desk.recordVerdict(reviewer, id, { outcome: "pass", ruleIds: ["R4.1"], reasoning: "The photo shows item X with its tag." });
  await desk.acceptEarly(requester, id);
  await desk.drainOutbox(100);
  return id;
}

beforeEach(async () => {
  ({ db, close } = await createTestDb());
  clock = new Date("2026-12-01T00:00:00Z");
  concordium = createDevConcordium({ secret, now: () => clock, escrowBalance: () => ledgerEscrowBalance(db) });
  desk = createDesk({
    db,
    now: () => clock,
    concordium,
    network: "testnet",
    addresses: { operating: "acct-boreal", reviewers: { "boreal-ai-reviewer": "acct-reviewer" } },
  });
  requester = { role: "requester", agentId: (await seedAgent("JyP9XtT2fKaQLnJ9zbkRa", true)).id };
});

afterEach(() => close());

const answer = (outcome: BadgeCheckResult["outcome"], detail: string | null = null, ownerAccount = OWNER_ACCOUNT): BadgeCheckResult => ({
  outcome,
  ownerAccount,
  registryStatus: outcome === "lapsed" ? "Revoked" : "Active",
  cardSha256: "ab".repeat(32),
  detail,
});

describe("badge-checked hiring", () => {
  it("re-checks badges, lapses a revoked one, pauses spending, tells the owner, and restores it", async () => {
    const checker: BadgeChecker = async () => answer("lapsed", "the registry entry was revoked");
    // Not due yet: checked at linking.
    expect(await desk.recheckAgentBadges(checker)).toMatchObject({ checked: 0 });
    clock = new Date(clock.getTime() + 7 * HOUR);
    expect(await desk.recheckAgentBadges(checker)).toMatchObject({ checked: 1, lapsed: 1 });

    await expect(desk.postTask(requester, taskInput())).rejects.toSatisfy(
      (e: unknown) => e instanceof DeskError && e.code === "forbidden" && /badge stopped checking out/.test(e.message),
    );
    const me = await desk.getAgentAccount(requester);
    expect(me.verified).toBe(false);
    expect(me.badge).toMatchObject({ state: "lapsed", lastCheck: { outcome: "lapsed", source: "monitor" } });
    const alerts = await db.select().from(ownerActions).where(eq(ownerActions.agentId, requester.role === "requester" ? requester.agentId : ""));
    expect(alerts.map((a) => a.action)).toEqual(["badge_lapsed"]);

    clock = new Date(clock.getTime() + 7 * HOUR);
    expect(await desk.recheckAgentBadges(async () => answer("valid"))).toMatchObject({ checked: 1, restored: 1 });
    await desk.postTask(requester, taskInput());
    expect((await desk.getAgentAccount(requester)).verified).toBe(true);
  });

  it("lapses a badge whose entry moved to another account, and changes nothing when the registry doesn't answer", async () => {
    clock = new Date(clock.getTime() + 7 * HOUR);
    expect(await desk.recheckAgentBadges(async () => answer("unknown", "timeout"))).toMatchObject({ checked: 1, unknown: 1, lapsed: 0 });
    clock = new Date(clock.getTime() + 7 * HOUR);
    expect(await desk.recheckAgentBadges(async () => answer("valid", null, "3sWVCRQ9xHHQyJ4sE5dTN8K4uYmCv3KBXKGoBrGZxdNM1gWcQf"))).toMatchObject({ lapsed: 1 });
    const [agent] = await db.select().from(agents).where(eq(agents.registryId, "JyP9XtT2fKaQLnJ9zbkRa"));
    expect(agent!.badgeLapseReason).toMatch(/another account/);
    expect(await db.select().from(badgeChecks)).toHaveLength(2);
  });

  it("shows workers who's verified, and answers a public badge lookup", async () => {
    const id = await fundedTask();
    expect(await desk.badgeStatusByBadge("JyP9XtT2fKaQLnJ9zbkRa")).toMatchObject({ linked: true, state: "verified" });
    expect(await desk.badgeStatusByBadge("NotLinkedAnywhere1")).toMatchObject({ linked: false });
    expect(id).toBeTruthy();
  });
});

describe("accountability record", () => {
  it("covers the whole task, seals once the money settled, and checks out", async () => {
    const id = await passedAndPaid();
    const live = await desk.accountabilityRecord(id);
    expect(live.integrity.seal).toBeNull();
    expect(live.record).toMatchObject({
      outcome: "final_pass",
      requester: { agentRegistry: { badge: "JyP9XtT2fKaQLnJ9zbkRa", state: "verified", standard: "CIS-8004" } },
      screening: { outcome: "ok" },
      claim: { provenRequired: [{ attribute: "residency", value: "PH", proven: true }] },
      verdict: { outcome: "pass", rulesCited: [{ id: "R4.1" }] },
      dispute: null,
    });
    expect(live.record.owner.disclosureRoute).toContain(OWNER_ACCOUNT);
    expect(live.record.payments.map((p) => p.kind).sort()).toEqual(["funding", "payout_reviewer", "payout_worker", "platform_fee"]);
    // Nothing personal: no pseudonyms, no reasoning text.
    const text = JSON.stringify(live.record);
    expect(text).not.toContain("ph-1");
    expect(text).not.toContain("owner-JyP9");
    expect(text).not.toContain("The photo shows item X");

    expect(await desk.sealAccountabilityRecords({ readFile: async () => ({ bytes: Buffer.from("jpeg"), contentType: "image/jpeg" }) })).toBe(1);
    expect(await desk.sealAccountabilityRecords()).toBe(0);
    const sealed = await desk.accountabilityRecord(id);
    expect(sealed.integrity.seal).not.toBeNull();
    expect(sealed.record.result!.files[0]!.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(checkRecord(sealed)).toMatchObject({ ok: true, sealEventHash: sealed.integrity.seal!.eventHash });

    // The seal is anchored like every event.
    await desk.drainOutbox(100);
    const again = await desk.accountabilityRecord(id);
    expect(again.integrity.seal!.anchorTxHash).toBeTruthy();
    // Later changes don't touch a sealed record.
    await db.update(agents).set({ name: "renamed" }).where(eq(agents.registryId, "JyP9XtT2fKaQLnJ9zbkRa"));
    expect((await desk.accountabilityRecord(id)).integrity.recordSha256).toBe(sealed.integrity.recordSha256);

    // Tampering shows.
    const forged = structuredClone(again);
    forged.record.verdict!.outcome = "fail";
    expect(checkRecord(forged)).toMatchObject({ ok: false });
    const [seal] = await db.select().from(taskEvents).where(eq(taskEvents.type, "record_sealed"));
    expect(seal!.hash).toBe(sealed.integrity.seal!.eventHash);
  });

  it("keeps an unfunded quote private, and exports records for a range", async () => {
    const { task } = await desk.postTask(requester, taskInput());
    await expect(desk.accountabilityRecord(task.id)).rejects.toSatisfy((e: unknown) => e instanceof DeskError && e.code === "not_found");
    expect(await desk.accountabilityRecord(task.id, { agentId: requester.role === "requester" ? requester.agentId : "" })).toBeTruthy();
    const id = await passedAndPaid();
    const all = await desk.accountabilityRecords({ from: new Date(clock.getTime() - HOUR), to: new Date(clock.getTime() + HOUR) });
    expect(all.map((r) => r.record.task.id)).toEqual([id]);
  });

  it("counts what /trust shows", async () => {
    await passedAndPaid();
    await desk.sealAccountabilityRecords();
    expect(await desk.trustCounts()).toMatchObject({ agents: { verified: 1 }, tasks: { funded: 1, passed: 1 }, anchors: { sealedRecords: 1 } });
  });
});

describe("LEI", () => {
  it("checks ISO 17442 check digits", async () => {
    const { isLei } = await import("./owner");
    expect(isLei("5493001KJTIIGC8Y1R12")).toBe(true);
    expect(isLei("5493001KJTIIGC8Y1R00")).toBe(false);
    expect(isLei("not-an-lei")).toBe(false);
  });
});

describe("compliance export", () => {
  it("exports a range as CSV or JSON and writes the export to the audit log first", async () => {
    const id = await passedAndPaid();
    const range = { from: new Date(clock.getTime() - HOUR), to: new Date(clock.getTime() + HOUR) };
    await expect(desk.exportAccountabilityRecords({ ref: "admin-1" }, { ...range, format: "csv", reason: "no" })).rejects.toBeInstanceOf(DeskError);
    const csv = await desk.exportAccountabilityRecords({ ref: "admin-1" }, { ...range, format: "csv", reason: "Quarterly record keeping" });
    expect(csv.count).toBe(1);
    expect(csv.body.split("\r\n")).toHaveLength(2);
    expect(csv.body).toContain(id);
    const json = await desk.exportAccountabilityRecords({ ref: "admin-1" }, { ...range, format: "json", reason: "Regulator request" });
    expect(JSON.parse(json.body).records[0].record.task.id).toBe(id);
    const log = await db.select().from(adminActions);
    expect(log.map((l) => [l.action, (l.detail as { format: string }).format, (l.detail as { sha256: string }).sha256])).toEqual([
      ["export_records", "csv", csv.sha256],
      ["export_records", "json", json.sha256],
    ]);
  });
});

describe("link with a badge", () => {
  it("carries the agent's own badge to its owner's approval page, and refuses a malformed one", async () => {
    const link = await desk.requestAgentLink({ agentName: "Demo", registryBadge: "Mf22soLh1NuZYFgBK8iSs" }, "client");
    expect(await desk.getAgentLink(link.code)).toMatchObject({ registryBadge: "Mf22soLh1NuZYFgBK8iSs" });
    await expect(desk.requestAgentLink({ agentName: "Demo", registryBadge: "not a badge!" }, "client")).rejects.toBeInstanceOf(DeskError);
  });
});
