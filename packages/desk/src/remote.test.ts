import type { Reviewer, ReviewInput, ScreenInput } from "@boreal/brain";
import { isRemoteTask, POLICY, quoteFees } from "@boreal/core";
import { agents, asc, type Database, eq, ledgerEntries, owners, workers } from "@boreal/db";
import { createTestDb } from "@boreal/db/testing";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { type Caller, createDesk, type Desk } from "./desk";
import { DeskError } from "./errors";
import { AI_REVIEWER, runAiReview } from "./review-loop";

// Remote tasks: done from a screen, anywhere. No place, no photo, no challenge word; the same
// funding, claim, review and payout path as every other task.

const HOUR = 3_600_000;
let db: Database;
let close: () => Promise<void>;
let clock: Date;
let desk: Desk;
let requester: Caller;
let worker: Caller;

const remoteInput = (overrides: Record<string, unknown> = {}) => ({
  kind: "remote",
  description: "Read the two product descriptions below and pick the one a first-time buyer would understand faster. A: ... B: ...",
  acceptanceCriteria: ["The answer names A or B", "The answer gives at least one reason from the chosen description"],
  resultFormat: "text",
  budget: 300,
  deadline: new Date(clock.getTime() + 24 * HOUR).toISOString(),
  ...overrides,
});

function reviewerSpy() {
  const screened: ScreenInput[] = [];
  const reviewed: ReviewInput[] = [];
  const reviewer: Reviewer = {
    screen: async (input) => {
      screened.push(input);
      return { outcome: "ok", reasoning: "Clear remote task." };
    },
    review: async (input) => {
      reviewed.push(input);
      return { outcome: "pass", ruleIds: ["R4.1"], reasoning: "Names B and gives a reason.", model: "test" };
    },
    dispute: async () => ({ outcome: "needs_human", reason: "not scripted" }),
  };
  return { reviewer, screened, reviewed };
}

async function expectDeskError(promise: Promise<unknown>, code: DeskError["code"], message?: RegExp) {
  await expect(promise).rejects.toSatisfy((e: unknown) => e instanceof DeskError && e.code === code && (!message || message.test(e.message)));
}

beforeEach(async () => {
  ({ db, close } = await createTestDb());
  clock = new Date("2026-12-13T02:00:00Z");
  desk = createDesk({ db, now: () => clock });
  const [owner] = await db.insert(owners).values({ kind: "individual", verifiedRef: "o" }).returning();
  const [agent] = await db.insert(agents).values({ ownerId: owner!.id, registryId: "dev-r", name: "r", maxTaskBudget: 5_000, maxDailySpend: 50_000 }).returning();
  const [w] = await db.insert(workers).values({ pseudonym: "remote-w", provenAttributes: {}, paypalVerified: true }).returning();
  requester = { role: "requester", agentId: agent!.id };
  worker = { role: "worker", workerId: w!.id };
});
afterEach(() => close());

describe("remote tasks", () => {
  it("posts as in person by default, and remote when asked", async () => {
    const { task: inPerson } = await desk.postTask(requester, remoteInput({ kind: undefined, budget: 500 }));
    expect(inPerson.kind).toBe("in_person");
    expect(isRemoteTask(inPerson)).toBe(false);
    const { task: remote } = await desk.postTask(requester, remoteInput());
    expect(remote.kind).toBe("remote");
    expect(remote.place).toBeNull();
    expect(isRemoteTask(remote)).toBe(true);
  });

  it("refuses a remote task with a place or a photo result", async () => {
    const place = { label: "Somewhere", lat: 10, lng: 120, radiusM: 150 };
    await expectDeskError(desk.postTask(requester, remoteInput({ place })), "invalid", /no place/);
    await expectDeskError(desk.postTask(requester, remoteInput({ resultFormat: "photo" })), "invalid", /text or a file/);
    // A file result is fine.
    expect((await desk.postTask(requester, remoteInput({ resultFormat: "file" }))).task.kind).toBe("remote");
  });

  it("is screened, claimed, reviewed and paid end to end on the usual path", async () => {
    const { task, quote } = await desk.postTask(requester, remoteInput());
    await desk.fundTask(requester, task.id, { txHash: `tx-${task.id}`, amount: quote.total });

    const { reviewer, screened, reviewed } = reviewerSpy();
    const readFile = async () => null;
    await runAiReview(desk, reviewer, { readFile });
    expect(screened).toHaveLength(1);
    expect(screened[0]!.kind).toBe("remote");
    expect((await desk.getTask(requester, task.id)).status).toBe("open");

    // Workers can find it among remote tasks, not among in-person ones.
    expect((await desk.browseOpenTasks(worker, { kind: "remote" })).map((t) => t.id)).toEqual([task.id]);
    expect(await desk.browseOpenTasks(worker, { kind: "in_person" })).toHaveLength(0);
    expect((await desk.browseOpenTasks(worker)).map((t) => t.id)).toEqual([task.id]);

    const claimed = await desk.claimTask(worker, task.id);
    expect(claimed.challengeWord).toBeNull();

    clock = new Date(clock.getTime() + 20 * 60_000);
    await expectDeskError(desk.submitResult(worker, task.id, { text: "  " }), "invalid");
    await desk.submitResult(worker, task.id, { text: "B. It says what the product does in its first sentence." });
    const submission = await desk.getSubmission(AI_REVIEWER, task.id);
    expect(submission!.capture).toBeNull();

    await runAiReview(desk, reviewer, { readFile });
    expect(reviewed).toHaveLength(1);
    expect(reviewed[0]!.kind).toBe("remote");
    expect(reviewed[0]!.capture).toBeUndefined();
    expect((await desk.getTask(requester, task.id)).status).toBe("passed");

    clock = new Date(clock.getTime() + POLICY.objectionWindowMs);
    expect(await desk.closeObjectionWindows()).toBe(1);
    expect((await desk.getTask(requester, task.id)).status).toBe("final_pass");

    const fees = quoteFees(300);
    const payouts = (await db.select().from(ledgerEntries).where(eq(ledgerEntries.taskId, task.id)).orderBy(asc(ledgerEntries.id))).filter(
      (r) => r.fromAccount === "escrow",
    );
    expect(payouts.map((r) => [r.toAccount, r.amount])).toEqual([
      ["worker", fees.budget],
      ["reviewer", fees.reviewFee],
      ["operating", fees.platformFee + fees.processingFee],
    ]);
  });

  it("keeps the worker's dispute right on a remote fail", async () => {
    const { task, quote } = await desk.postTask(requester, remoteInput());
    await desk.fundTask(requester, task.id, { txHash: `tx-${task.id}`, amount: quote.total });
    await desk.screenTask(AI_REVIEWER, task.id, { outcome: "ok" });
    await desk.claimTask(worker, task.id);
    await desk.submitResult(worker, task.id, { text: "A." });
    await desk.recordVerdict(AI_REVIEWER, task.id, { outcome: "fail", ruleIds: ["R4.1"], reasoning: "No reason given for the choice." });
    expect((await desk.disputeVerdict(worker, task.id, "The task asked for a reason only loosely; I named A.")).status).toBe("disputed");
  });
});
