import { taskTotal } from "./money";
import { quoteFees } from "@boreal/core";
import type { Payments } from "@boreal/concordium";
import { agents, and, type Database, inArray, isNotNull, outbox, owners, pushDeliveries, workers } from "@boreal/db";
import { createTestDb } from "@boreal/db/testing";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { ALERT_LIMITS, type PushSender } from "./alerts";
import { type Caller, createDesk, type Desk } from "./desk";
import { DeskError } from "./errors";
import { queueHirePush } from "./hire";
import { drainOutbox } from "./outbox";

// Notifications about a worker's own work: a verdict (pass, fail, to a person), a dispute decided,
// pay sent, a team task assigned; each through the outbox, each kind switchable off.

const HOUR = 3_600_000;
let db: Database;
let close: () => Promise<void>;
let clock: Date;
let desk: Desk;
let requester: Caller;
let worker: Extract<Caller, { role: "worker" }>;
const reviewer: Caller = { role: "reviewer", reviewerRef: "boreal-ai-reviewer" };
const panel: Caller = { role: "panel", reviewerRef: "panel-1" };

function fakeSender() {
  const sent: { endpoint: string; payload: Record<string, string> }[] = [];
  const sender: PushSender & { sent: typeof sent } = {
    publicKey: "test",
    sent,
    async send(sub, payload) {
      sent.push({ endpoint: sub.endpoint, payload: JSON.parse(payload) });
      return "sent";
    },
  };
  return sender;
}

/** A rail that pays at once, for the "pay sent" event. */
const payments = {
  async createPaymentRequest() {
    throw new Error("unused");
  },
  async confirmPayment() {
    throw new Error("unused");
  },
  async sponsoredTransfer() {
    return { txHash: `pay-${crypto.randomUUID()}` };
  },
  async escrowBalance() {
    return 0;
  },
} as unknown as Payments;

const sub = (n: string) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${n}`, keys: { p256dh: "BPk3b-key_" + n, auth: "auth-" + n } });
const ownWorkOnly = { remote: false, near: null };

const remoteTask = (overrides: Record<string, unknown> = {}) => ({
  kind: "remote",
  description: "Read the three product listings and say which one states its return policy most clearly.",
  acceptanceCriteria: ["Names one listing", "Gives a reason"],
  requiredAttributes: [],
  resultFormat: "text",
  budget: 900,
  deadline: new Date(clock.getTime() + 24 * HOUR).toISOString(),
  ...overrides,
});

/** Posted, funded, screened, claimed and submitted by the worker. */
async function submitted(overrides: Record<string, unknown> = {}) {
  const { task } = await desk.postTask(requester, remoteTask(overrides));
  await desk.fundTask(requester, task.id, { txHash: `tx-${task.id}`, amount: taskTotal(task) });
  await desk.screenTask(reviewer, task.id, { outcome: "ok" });
  await desk.claimTask(worker, task.id);
  await desk.submitResult(worker, task.id, { text: "Listing B: it gives the return window and who pays postage." });
  return task.id;
}

async function drain(sender: PushSender) {
  for (let i = 0; i < 5; i++) {
    const { sent } = await drainOutbox(db, { payments, anchor: null, push: sender }, { now: () => clock, addresses: {}, limit: 100 });
    if (sent === 0) break;
  }
  // Fee payouts fail here (no addresses in these tests); push rows never may.
  expect(await db.select().from(outbox).where(and(inArray(outbox.kind, ["push"]), isNotNull(outbox.lastError)))).toEqual([]);
}

const titles = (sender: ReturnType<typeof fakeSender>) => sender.sent.map((s) => s.payload.title);

async function expectDeskError(promise: Promise<unknown>, code: DeskError["code"]) {
  await expect(promise).rejects.toSatisfy((e: unknown) => e instanceof DeskError && e.code === code);
}

beforeEach(async () => {
  ({ db, close } = await createTestDb());
  clock = new Date("2026-12-14T02:00:00Z");
  desk = createDesk({ db, now: () => clock });
  const [owner] = await db.insert(owners).values({ kind: "individual", verifiedRef: `owner-${crypto.randomUUID()}` }).returning();
  const [agent] = await db.insert(agents).values({ ownerId: owner!.id, registryId: "registry-a", name: "a", maxTaskBudget: 5_000, maxDailySpend: 50_000 }).returning();
  requester = { role: "requester", agentId: agent!.id };
  const [w] = await db
    .insert(workers)
    .values({ pseudonym: `w-${crypto.randomUUID()}`, concordiumRef: `c-${crypto.randomUUID()}`, provenAttributes: {}, payoutAddress: "worker-account" })
    .returning();
  worker = { role: "worker", workerId: w!.id };
  await desk.saveAlerts(worker.workerId, sub("phone"), ownWorkOnly);
});
afterEach(() => close());

describe("notifications about a worker's own work", () => {
  it("tells the worker their result passed, without the task's contents", async () => {
    const sender = fakeSender();
    const id = await submitted();
    await desk.recordVerdict(reviewer, id, { outcome: "pass", ruleIds: ["R4.1"], reasoning: "Names a listing and says why" });
    await drain(sender);
    expect(sender.sent).toHaveLength(1);
    expect(sender.sent[0]!.payload).toMatchObject({ title: "Your result passed: $7.20", url: `/tasks/${id}`, manageUrl: "/alerts" });
    expect(JSON.stringify(sender.sent)).not.toMatch(/listing|return policy/i);
  });

  it("tells them of a fail, then of the dispute the panel decides", async () => {
    const sender = fakeSender();
    const id = await submitted();
    await desk.recordVerdict(reviewer, id, { outcome: "fail", ruleIds: ["R4.2"], reasoning: "No reason given" });
    await desk.disputeVerdict(worker, id, "The reason is in the second sentence of my answer.");
    await desk.decideDispute(panel, id, { outcome: "pass", ruleIds: ["R4.1"], reasoning: "The reason is there" });
    await drain(sender);
    expect(titles(sender)).toEqual(expect.arrayContaining(["Your result didn't pass", "Dispute decided: passed, $7.20"]));
  });

  it("tells them when a result goes to a person, once", async () => {
    const sender = fakeSender();
    const id = await submitted();
    await desk.flagForHuman(reviewer, id, "The reviewer can't tell");
    await desk.flagForHuman(reviewer, id, "Still can't tell");
    await drain(sender);
    expect(titles(sender)).toEqual(["Your result is with a person"]);
  });

  it("tells them when their pay is sent, and only then", async () => {
    const sender = fakeSender();
    const id = await submitted();
    await desk.recordVerdict(reviewer, id, { outcome: "pass", ruleIds: ["R4.1"], reasoning: "Names a listing and says why" });
    await drain(sender);
    expect(titles(sender)).not.toContain("Your pay is on its way: $7.20");
    await desk.acceptEarly(requester, id);
    await drain(sender);
    expect(titles(sender)).toContain("Your pay is on its way: $7.20");
  });

  it("tells a team member a task was assigned to them", async () => {
    const sender = fakeSender();
    const hex = () => crypto.randomUUID().replace(/-/g, "").repeat(2);
    const person = async (name: string) =>
      (await db.insert(workers).values({ pseudonym: `${name}-${crypto.randomUUID()}`, paypalRef: `pp:${hex()}`, paypalVerified: true, paypalEmail: `${name}@example.com`, provenAttributes: {} }).returning())[0]!;
    const boss = await person("owner");
    const member = await person("member");
    const [o] = await db.insert(owners).values({ kind: "business", verifiedRef: boss.pseudonym }).returning();
    const [agent] = await db.insert(agents).values({ ownerId: o!.id, registryId: "registry-team", name: "Hermes", maxTaskBudget: 5_000, maxDailySpend: 50_000 }).returning();
    const bossCaller: Caller = { role: "worker", workerId: boss.id };
    const teamId = (await desk.createTeam(bossCaller, { name: "North Depot", displayName: "Ana" })).id;
    const invite = await desk.createTeamInvite(bossCaller, teamId, "member");
    await desk.joinTeam({ role: "worker", workerId: member.id }, invite.token, "Carla");
    await desk.saveAlerts(member.id, sub("member"), ownWorkOnly);

    const teamAgent: Caller = { role: "requester", agentId: agent!.id };
    const { task } = await desk.postTeamTask(teamAgent, teamId, { ...remoteTask(), budget: 800 }, { assigneeId: member.id });
    await desk.fundTask(teamAgent, task.id, { txHash: `tx-${task.id}`, amount: taskTotal(task) });
    await desk.screenTask(reviewer, task.id, { outcome: "ok" });
    await drain(sender);
    expect(sender.sent.filter((s) => s.endpoint === sub("member").endpoint).map((s) => s.payload)).toEqual([
      expect.objectContaining({ title: "A team task for you: $6.40", url: `/tasks/${task.id}` }),
    ]);
  });

  it("sends nothing of a kind the worker turned off, and the rest still", async () => {
    const sender = fakeSender();
    expect(await desk.workAlertKinds(worker.workerId)).toEqual({ verdict: true, dispute: true, paid: true, assigned: true, hire: true });
    await desk.setWorkAlertKind(worker.workerId, "verdict", false);
    expect((await desk.workAlertKinds(worker.workerId)).verdict).toBe(false);
    await expectDeskError(desk.setWorkAlertKind(worker.workerId, "spam", false), "invalid");

    const id = await submitted();
    await desk.recordVerdict(reviewer, id, { outcome: "pass", ruleIds: ["R4.1"], reasoning: "Names a listing and says why" });
    await desk.acceptEarly(requester, id);
    await drain(sender);
    expect(titles(sender)).toEqual(["Your pay is on its way: $7.20"]);

    // Turned off after it was queued: still not sent.
    await desk.setWorkAlertKind(worker.workerId, "verdict", true);
    const second = await submitted();
    await desk.recordVerdict(reviewer, second, { outcome: "fail", ruleIds: ["R4.2"], reasoning: "No reason given" });
    await desk.setWorkAlertKind(worker.workerId, "verdict", false);
    await drain(sender);
    expect(titles(sender)).toEqual(["Your pay is on its way: $7.20"]);
  });

  it("queues no invitation or offer push once hire alerts are off", async () => {
    await desk.setWorkAlertKind(worker.workerId, "hire", false);
    await db.transaction((tx) => queueHirePush(tx, worker.workerId, { invite: crypto.randomUUID() }, clock));
    expect(await db.select().from(outbox)).toHaveLength(0);
    await desk.setWorkAlertKind(worker.workerId, "hire", true);
    await db.transaction((tx) => queueHirePush(tx, worker.workerId, { invite: crypto.randomUUID() }, clock));
    expect(await db.select().from(outbox)).toHaveLength(1);
  });

  it("queues nothing for a worker with no browser, and keeps each browser under its hourly cap", async () => {
    await desk.stopWorkerAlerts(worker.workerId);
    const id = await submitted();
    await desk.recordVerdict(reviewer, id, { outcome: "pass", ruleIds: ["R4.1"], reasoning: "Names a listing and says why" });
    expect((await db.select().from(outbox)).filter((r) => r.kind === "push")).toHaveLength(0);

    const sender = fakeSender();
    await desk.saveAlerts(worker.workerId, sub("phone"), ownWorkOnly);
    for (let i = 0; i <= ALERT_LIMITS.perHour; i++) {
      const next = await submitted({ budget: 300 });
      await desk.flagForHuman(reviewer, next, "The reviewer can't tell");
    }
    await drain(sender);
    expect(sender.sent).toHaveLength(ALERT_LIMITS.perHour);
    expect((await db.select().from(pushDeliveries)).filter((d) => d.status === "capped")).toHaveLength(1);
  });
});
