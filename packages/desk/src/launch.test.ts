import { POLICY, quoteFees } from "@boreal/core";
import { agents, asc, type Database, eq, ledgerEntries, outbox, owners, tasks, workers } from "@boreal/db";
import { createTestDb } from "@boreal/db/testing";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { type Caller, createDesk, type Desk } from "./desk";
import { DeskError } from "./errors";
import { emailContent, queueOperatorAlert, sendEmailRow, sendOperatorAlert } from "./notify";

// Launch changes decided Dec 19, 2026: the 80/20 split with a $0.50 processing fee, the $50-a-day
// self-approval cap per pair, the pause after 3 lost disputes, and the claim-and-drop limit.

const HOUR = 60 * 60 * 1000;
let db: Database;
let close: () => Promise<void>;
let clock: Date;
let desk: Desk;
let requester: Caller;
let ownerId: string;
let worker: Caller;
let otherWorker: Caller;
const reviewer: Caller = { role: "reviewer", reviewerRef: "boreal-ai-reviewer" };
const panel: Caller = { role: "panel", reviewerRef: "panel-1" };

const advance = (ms: number) => {
  clock = new Date(clock.getTime() + ms);
};

const input = (overrides: Record<string, unknown> = {}) => ({
  description: "Compare the price of item X on three named shop websites and list each one.",
  acceptanceCriteria: ["Lists three prices with their sites"],
  kind: "remote",
  resultFormat: "text",
  budget: 1_000,
  deadline: new Date(clock.getTime() + 72 * HOUR).toISOString(),
  ...overrides,
});

async function seedWorker(pseudonym: string) {
  const [w] = await db.insert(workers).values({ pseudonym, concordiumRef: pseudonym, provenAttributes: {} }).returning();
  return { role: "worker" as const, workerId: w!.id };
}

async function openTask(overrides: Record<string, unknown> = {}) {
  const { task, quote } = await desk.postTask(requester, input(overrides));
  await desk.fundTask(requester, task.id, { txHash: `tx-${task.id}`, amount: quote.total });
  await desk.screenTask(reviewer, task.id, { outcome: "ok" });
  return task.id;
}

async function submitted(by: Caller, overrides: Record<string, unknown> = {}) {
  const id = await openTask(overrides);
  await desk.claimTask(by, id);
  await desk.submitResult(by, id, { text: "Shop A $10, shop B $11, shop C $12." });
  return id;
}

const ledgerFor = (taskId: string) => db.select().from(ledgerEntries).where(eq(ledgerEntries.taskId, taskId)).orderBy(asc(ledgerEntries.id));
const escrowMoves = async (taskId: string) => (await ledgerFor(taskId)).filter((r) => r.fromAccount === "escrow").map((r) => [r.toAccount, r.amount]);

async function expectDeskError(promise: Promise<unknown>, code: DeskError["code"], message?: RegExp) {
  await expect(promise).rejects.toSatisfy((e: unknown) => e instanceof DeskError && e.code === code && (!message || message.test(e.message)));
}

afterEach(() => close());

beforeEach(async () => {
  ({ db, close } = await createTestDb());
  clock = new Date("2026-12-20T00:00:00Z");
  desk = createDesk({ db, now: () => clock });
  const [owner] = await db.insert(owners).values({ kind: "individual", verifiedRef: `owner-${crypto.randomUUID()}` }).returning();
  ownerId = owner!.id;
  // A verified agent (its badge holds), so it can post up to $50 a task.
  const [agent] = await db
    .insert(agents)
    .values({ ownerId, registryId: `reg-${crypto.randomUUID()}`, name: "hermes", maxTaskBudget: 5_000, maxDailySpend: 50_000, badgeVerifiedAt: clock })
    .returning();
  requester = { role: "requester", agentId: agent!.id };
  worker = await seedWorker(`w-${crypto.randomUUID()}`);
  otherWorker = await seedWorker(`v-${crypto.randomUUID()}`);
});

describe("price: the buyer sets it, the worker keeps 80%, plus a $0.50 processing fee", () => {
  it("stores the worker's 80% as the task's pay and holds price + $0.50", async () => {
    const { task, quote } = await desk.postTask(requester, input({ budget: 3_000 }));
    expect(task).toMatchObject({ budget: 2_400, platformFee: 450, reviewFee: 150, processingFee: 50 });
    expect(quote.total).toBe(3_050);
    await expectDeskError(desk.fundTask(requester, task.id, { txHash: "t", amount: 3_000 }), "invalid", /3050/);
  });

  it("refuses a price under the minimum: $3 remote, $5 in person", async () => {
    await expectDeskError(desk.postTask(requester, input({ budget: 299 })), "invalid", /\$3\.00/);
    expect((await desk.postTask(requester, input({ budget: 300 }))).task.budget).toBe(240);
    await expectDeskError(desk.postTask(requester, input({ kind: "in_person", resultFormat: "photo", budget: 499 })), "invalid", /\$5\.00/);
  });

  it("refunds the processing fee when a task expires with nobody ever claiming it", async () => {
    const id = await openTask();
    advance(73 * HOUR);
    await desk.expireDeadlines();
    expect(await escrowMoves(id)).toEqual([["requester", 1_050]]);
  });

  it("keeps the processing fee when a task expires after a claim lapsed", async () => {
    const id = await openTask();
    await desk.claimTask(worker, id);
    advance(POLICY.claimDurationMs + 1);
    await desk.expireClaims();
    advance(73 * HOUR);
    await desk.expireDeadlines();
    expect(await escrowMoves(id)).toEqual([
      ["requester", 1_000],
      ["operating", 50],
    ]);
  });

  it("pays the processing fee to the worker when the buyer cancels after their claim", async () => {
    const id = await openTask();
    await desk.claimTask(worker, id);
    const cancelled = await desk.cancelTask(requester, id);
    expect(cancelled.status).toBe("cancelled");
    const moves = await ledgerFor(id);
    expect(moves.filter((r) => r.fromAccount === "escrow").map((r) => [r.toAccount, r.party, r.amount])).toEqual([
      ["requester", requester.role === "requester" ? requester.agentId : null, 1_000],
      ["worker", worker.role === "worker" ? worker.workerId : null, 50],
    ]);
    // The ledger still ends at zero.
    const balance = moves.reduce((s, r) => s + (r.toAccount === "escrow" ? r.amount : 0) - (r.fromAccount === "escrow" ? r.amount : 0), 0);
    expect(balance).toBe(0);
  });

  it("still refunds everything when the buyer cancels before anyone claims", async () => {
    const id = await openTask();
    await desk.cancelTask(requester, id);
    expect(await escrowMoves(id)).toEqual([["requester", 1_050]]);
  });

  it("can't be cancelled once the result is in", async () => {
    const id = await submitted(worker);
    await expectDeskError(desk.cancelTask(requester, id), "conflict");
  });
});

describe("self-approved pay: instant, up to $50 a day per buyer and worker", () => {
  // The first task pays the worker $40.00 (a $50 price); the second brings the pair to the amount named.
  async function pairAt(secondPrice: number) {
    const first = await submitted(worker, { reviewer: "requester", budget: 5_000 });
    await desk.requesterReview(requester, first, { outcome: "pass", ruleIds: ["R4.1"], reasoning: "All three prices" });
    const second = await submitted(worker, { reviewer: "requester", budget: secondPrice });
    return { second, result: await desk.requesterReview(requester, second, { outcome: "pass", ruleIds: ["R4.1"], reasoning: "All three prices" }) };
  }

  it("pays at once at $49.99", async () => {
    expect(quoteFees(1_248).budget).toBe(999);
    const { result } = await pairAt(1_248);
    expect(result).toMatchObject({ status: "final_pass", heldForReview: null });
  });

  it("pays at once at exactly $50.00", async () => {
    expect(quoteFees(1_249).budget).toBe(1_000);
    const { result } = await pairAt(1_249);
    expect(result.status).toBe("final_pass");
  });

  it("sends the pass to boreal.work's review at $50.01, with the reason, and pays nothing yet", async () => {
    expect(quoteFees(1_251).budget).toBe(1_001);
    const { second, result } = await pairAt(1_251);
    expect(result).toMatchObject({ status: "submitted", needsHuman: true });
    expect(result.heldForReview).toMatch(/\$40\.00.*\$50\.00 a day/);
    expect((await ledgerFor(second)).some((r) => r.toAccount === "worker")).toBe(false);
    // A person confirms it, and it pays.
    await desk.recordVerdict(reviewer, second, { outcome: "pass", ruleIds: ["R4.1"], reasoning: "Confirmed" });
    expect((await desk.getTask(requester, second)).status).toBe("passed");
  });

  it("leaves other workers unaffected", async () => {
    await pairAt(1_249);
    const fresh = await submitted(otherWorker, { reviewer: "requester", budget: 5_000 });
    expect((await desk.requesterReview(requester, fresh, { outcome: "pass", ruleIds: ["R4.1"], reasoning: "Looks right" })).status).toBe("final_pass");
  });
});

describe("pause after 3 lost disputes (RS-23)", () => {
  async function loseOne(by: Caller) {
    const id = await submitted(by, { reviewer: "requester" });
    await desk.requesterReview(requester, id, { outcome: "fail", ruleIds: ["R4.2"], reasoning: "Only two prices" });
    await desk.disputeVerdict(by, id, "All three prices are in the text, the third is shop C.");
    await desk.decideDispute(panel, id, { outcome: "pass", ruleIds: ["R4.1"], reasoning: "Three prices are listed" });
    return id;
  }

  it("keeps a buyer posting after 2 losses, pauses them on the 3rd, and an operator can lift it", async () => {
    await loseOne(worker);
    await loseOne(worker);
    const open = await openTask();
    expect((await desk.postTask(requester, input())).task.status).toBe("awaiting_funding");

    await loseOne(worker);
    const [owner] = await db.select().from(owners).where(eq(owners.id, ownerId));
    expect(owner!.disputePausedAt).not.toBeNull();
    await expectDeskError(desk.postTask(requester, input()), "forbidden", /3 disputes/);

    // Open tasks and money already held are untouched: the open one can still be claimed and done.
    await desk.claimTask(otherWorker, open);
    await desk.submitResult(otherWorker, open, { text: "A $1, B $2, C $3." });
    expect((await desk.getTask(requester, open)).status).toBe("submitted");

    await desk.liftDisputePause(ownerId);
    expect((await desk.postTask(requester, input())).task.status).toBe("awaiting_funding");
  });

  it("sends a paused buyer's own review to boreal.work's reviewers instead of self-approving", async () => {
    for (let i = 0; i < 3; i++) await loseOne(worker);
    const [held] = await db.select({ id: tasks.id }).from(tasks).where(eq(tasks.status, "open"));
    expect(held).toBeUndefined();
    await db.update(owners).set({ disputePausedAt: null }).where(eq(owners.id, ownerId));
    const id = await submitted(otherWorker, { reviewer: "requester" });
    await db.update(owners).set({ disputePausedAt: clock }).where(eq(owners.id, ownerId));
    await expectDeskError(desk.requesterReview(requester, id, { outcome: "pass", ruleIds: ["R4.1"], reasoning: "Looks right" }), "forbidden");
    const [row] = await db.select().from(tasks).where(eq(tasks.id, id));
    expect(row).toMatchObject({ status: "submitted", needsHuman: true });
  });
});

describe("claim and drop (RS-22)", () => {
  async function dropOne() {
    const id = await openTask({ deadline: new Date(clock.getTime() + 10 * 24 * HOUR).toISOString() });
    await desk.claimTask(worker, id);
    advance(POLICY.claimDurationMs + 1);
    await desk.expireClaims();
    return id;
  }

  it("never lets a worker reclaim a task they let expire", async () => {
    const id = await dropOne();
    await expectDeskError(desk.claimTask(worker, id), "forbidden", /left for someone else/);
    expect((await desk.claimTask(otherWorker, id)).status).toBe("claimed");
  });

  it("makes a worker wait a day after 3 expired claims in 7 days", async () => {
    await dropOne();
    await dropOne();
    const fourth = await openTask({ deadline: new Date(clock.getTime() + 10 * 24 * HOUR).toISOString() });
    expect((await desk.claimTask(worker, fourth)).status).toBe("claimed");
    await desk.releaseTask(worker, fourth);
    await dropOne();
    await expectDeskError(desk.claimTask(worker, fourth), "limit", /claim again after/);
    advance(POLICY.claimCoolOffMs);
    expect((await desk.claimTask(worker, fourth)).status).toBe("claimed");
  });
});

describe("email (Resend) and operator alerts (Telegram)", () => {
  const ENV_KEYS = ["RESEND_API_KEY", "EMAIL_FROM", "TELEGRAM_BOT_TOKEN", "TELEGRAM_CHAT_ID"] as const;
  afterEach(() => {
    for (const k of ENV_KEYS) delete process.env[k];
  });

  function fakeFetch() {
    const calls: { url: string; body: Record<string, unknown>; headers: Record<string, string> }[] = [];
    const fetcher = async (url: string, init: { body: string; headers: Record<string, string> }) => {
      calls.push({ url, body: JSON.parse(init.body), headers: init.headers });
      return { ok: true, status: 200, text: async () => "" };
    };
    return { calls, fetcher };
  }

  it("queues nothing without keys, and the work goes on", async () => {
    const id = await submitted(worker);
    await desk.recordVerdict(reviewer, id, { outcome: "pass", ruleIds: ["R4.1"], reasoning: "Looks right" });
    await desk.disputeVerdict(worker, id, "Just checking the dispute path works.");
    expect(await db.select().from(outbox).where(eq(outbox.kind, "email"))).toHaveLength(0);
    expect(await db.select().from(outbox).where(eq(outbox.kind, "operator_alert"))).toHaveLength(0);
    expect(await sendOperatorAlert({ kind: "warning_flag", text: "x", path: "/admin" }, {})).toMatch(/skipped/);
  });

  it("emails a worker on a pass, a fail and pay sent, to their PayPal email, under the daily limit", async () => {
    Object.assign(process.env, { RESEND_API_KEY: "re_test", EMAIL_FROM: "boreal.work <notify@boreal.work>" });
    await db.update(workers).set({ paypalEmail: "maria@example.test" }).where(eq(workers.id, (worker as { workerId: string }).workerId));
    const passed = await submitted(worker);
    await desk.recordVerdict(reviewer, passed, { outcome: "pass", ruleIds: ["R4.1"], reasoning: "Looks right" });
    const failed = await submitted(worker);
    await desk.recordVerdict(reviewer, failed, { outcome: "fail", ruleIds: ["R4.2"], reasoning: "two prices" });
    const rows = await db.select().from(outbox).where(eq(outbox.kind, "email"));
    expect(rows.map((r) => (r.payload as { template: string }).template).sort()).toEqual(["work_fail", "work_pass"]);

    const { calls, fetcher } = fakeFetch();
    const env = { RESEND_API_KEY: "re_test", EMAIL_FROM: "boreal.work <notify@boreal.work>" };
    expect(await sendEmailRow(db, { template: "work_paid", workerId: (worker as { workerId: string }).workerId, taskId: passed, amount: 800 }, clock, env, fetcher)).toBeNull();
    expect(calls[0]).toMatchObject({ url: "https://api.resend.com/emails", body: { to: ["maria@example.test"], subject: "$8.00 was sent to your PayPal." } });
    expect(calls[0]!.headers.Authorization).toBe("Bearer re_test");

    // Past the daily limit, it's skipped rather than sent.
    expect(await sendEmailRow(db, { template: "work_paid", workerId: (worker as { workerId: string }).workerId, taskId: passed }, clock, { ...env, EMAIL_DAILY_LIMIT: "0.5" }, fetcher)).toBeNull();
    await db.update(outbox).set({ doneAt: clock }).where(eq(outbox.kind, "email"));
    expect(await sendEmailRow(db, { template: "work_paid", workerId: (worker as { workerId: string }).workerId, taskId: passed }, clock, { ...env, EMAIL_DAILY_LIMIT: "2" }, fetcher)).toMatch(/daily limit/);
  });

  it("sends each operator alert kind to Telegram with a link to /admin", async () => {
    const { calls, fetcher } = fakeFetch();
    const env = { TELEGRAM_BOT_TOKEN: "123:abc", TELEGRAM_CHAT_ID: "-100", BOREAL_SITE_URL: "https://testnet.boreal.work" };
    for (const kind of ["payout_failed", "dispute_opened", "buyer_paused", "warning_flag"] as const) {
      expect(await sendOperatorAlert({ kind, text: `a ${kind}`, path: "/admin/review" }, env, fetcher)).toBeNull();
    }
    expect(calls).toHaveLength(4);
    expect(calls[0]!.url).toBe("https://api.telegram.org/bot123:abc/sendMessage");
    expect(calls.map((c) => (c.body.text as string).split(":")[0])).toEqual(["Payout failed", "New dispute", "Buyer paused", "Warning flag"]);
    expect(calls[3]!.body).toMatchObject({ chat_id: "-100", text: expect.stringContaining("https://testnet.boreal.work/admin/review") });
  });

  it("queues an alert for a new dispute and for a pause, once keys are set", async () => {
    Object.assign(process.env, { TELEGRAM_BOT_TOKEN: "123:abc", TELEGRAM_CHAT_ID: "-100" });
    const id = await submitted(worker);
    await desk.recordVerdict(reviewer, id, { outcome: "fail", ruleIds: ["R4.2"], reasoning: "two prices" });
    await desk.disputeVerdict(worker, id, "The third price is at the end of my text.");
    const alerts = await db.select().from(outbox).where(eq(outbox.kind, "operator_alert"));
    expect(alerts.map((a) => (a.payload as { kind: string }).kind)).toEqual(["dispute_opened"]);
    await queueOperatorAlert(db, { kind: "warning_flag", text: "t", path: "/admin" }, clock);
    expect(await db.select().from(outbox).where(eq(outbox.kind, "operator_alert"))).toHaveLength(2);
  });

  it("says nothing of the task in an email but the pay", () => {
    const { subject, text } = emailContent({ template: "work_pass", workerId: "w", taskId: "t1", amount: 2_400 }, "https://boreal.work");
    expect(subject).toBe("Your result passed. $24.00 is on its way to your PayPal.");
    expect(text).toContain("https://boreal.work/tasks/t1");
  });
});

describe("collusion warning flags (/admin)", () => {
  it("flags a repeat pair and near-instant self-passes once each, blocking nothing", async () => {
    for (let i = 0; i < 3; i++) {
      const id = await submitted(worker, { reviewer: "requester", budget: 500 });
      advance(30_000);
      expect((await desk.requesterReview(requester, id, { outcome: "pass", ruleIds: ["R4.1"], reasoning: "Looks right" })).status).toBe("final_pass");
      advance(HOUR);
    }
    expect(await desk.scanWarningFlags()).toBe(4);
    const flags = await desk.warningFlags();
    expect(flags.map((f) => f.kind).sort()).toEqual(["instant_self_pass", "instant_self_pass", "instant_self_pass", "repeat_pair"]);
    expect(flags.find((f) => f.kind === "repeat_pair")).toMatchObject({ ownerId, details: { passes: 3 } });
    // Seen again, nothing new; dismissed, it leaves the list.
    expect(await desk.scanWarningFlags()).toBe(0);
    await desk.dismissWarningFlag(flags[0]!.id);
    expect(await desk.warningFlags()).toHaveLength(3);
    // The worker can still be paid by this buyer.
    const next = await submitted(worker, { reviewer: "requester", budget: 500 });
    expect((await desk.requesterReview(requester, next, { outcome: "pass", ruleIds: ["R4.1"], reasoning: "Looks right" })).status).toBe("final_pass");
  });

  it("flags a worker paid to the buyer's own PayPal email", async () => {
    const [owner] = await db.select().from(owners).where(eq(owners.id, ownerId));
    await db.insert(workers).values({ pseudonym: owner!.verifiedRef, paypalEmail: "same@example.test", provenAttributes: {} });
    await db.update(workers).set({ paypalEmail: "SAME@example.test" }).where(eq(workers.id, (worker as { workerId: string }).workerId));
    await submitted(worker);
    expect(await desk.scanWarningFlags()).toBe(1);
    expect((await desk.warningFlags())[0]).toMatchObject({ kind: "shared_payout_email", workerId: (worker as { workerId: string }).workerId });
  });
});
