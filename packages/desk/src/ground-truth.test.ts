import { agents, type Database, owners, workers } from "@boreal/db";
import { createTestDb } from "@boreal/db/testing";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { type Caller, createDesk, type Desk } from "./desk";
import { AI_REVIEWER } from "./review-loop";

let db: Database;
let close: () => Promise<void>;
let clock: Date;
let desk: Desk;
let requester: Caller;
let worker: Caller;

const later = (minutes: number) => {
  clock = new Date(clock.getTime() + minutes * 60_000);
};

beforeEach(async () => {
  ({ db, close } = await createTestDb());
  clock = new Date("2026-12-01T00:00:00Z");
  desk = createDesk({ db, now: () => clock });
  const [owner] = await db.insert(owners).values({ kind: "individual", verifiedRef: "o" }).returning();
  const [agent] = await db.insert(agents).values({ ownerId: owner!.id, registryId: "dev-a", name: "a", maxTaskBudget: 5_000, maxDailySpend: 50_000 }).returning();
  const [w] = await db.insert(workers).values({ pseudonym: "w", provenAttributes: {}, paypalVerified: true }).returning();
  requester = { role: "requester", agentId: agent!.id };
  worker = { role: "worker", workerId: w!.id };
});
afterEach(() => close());

describe("ground truth: speed, track records and independent checks", () => {
  it("reports minutes to claim, to result and to verdict, and verdicts overturned on dispute", async () => {
    expect(await desk.trustTimes()).toMatchObject({ tasksClaimed: 0, toClaim: { p50: null }, verdicts: 0 });

    const { task } = await desk.postTask(requester, {
      description: "Photograph the posted opening hours on the bank's door on the main square.",
      acceptanceCriteria: ["Hours readable"],
      resultFormat: "text",
      budget: 300,
      deadline: new Date(clock.getTime() + 48 * 3600_000).toISOString(),
    });
    await desk.fundTask(requester, task.id, { txHash: "t", amount: task.budget + task.platformFee + task.reviewFee });
    await desk.screenTask(AI_REVIEWER, task.id, { outcome: "ok" });
    later(30);
    await desk.claimTask(worker, task.id);
    later(45);
    await desk.submitResult(worker, task.id, { text: "Mon to Sat, 9 to 5" });
    later(2);
    await desk.recordVerdict(AI_REVIEWER, task.id, { outcome: "fail", ruleIds: ["R4.1"], reasoning: "no photo" });

    const record = await desk.workerTrackRecord(worker.role === "worker" ? worker.workerId : "");
    expect(record).toMatchObject({ passed: 0, failed: 0, lapsed: 0, proof: "paypal" });

    const t = await desk.trustTimes();
    expect(t).toMatchObject({ tasksClaimed: 1, toClaim: { p50: 30 }, toResult: { p50: 45 }, toVerdict: { p50: 2 }, verdicts: 1, overturnedOnDispute: 0 });
  });

  it("keeps independent checks for different people", async () => {
    const brief = {
      description: "Confirm the supplier runs a warehouse at its listed address: sign and street number.",
      acceptanceCriteria: ["Sign readable"],
      resultFormat: "text" as const,
      budget: 300,
      deadline: new Date(clock.getTime() + 48 * 3600_000).toISOString(),
    };
    const { task: first } = await desk.postTask(requester, brief);
    const { task: second } = await desk.postTask(requester, { ...brief, independentOf: first.id });
    expect(second.groupId).toBe(first.id);
    for (const t of [first, second]) {
      await desk.fundTask(requester, t.id, { txHash: `f-${t.id}`, amount: t.budget + t.platformFee + t.reviewFee });
      await desk.screenTask(AI_REVIEWER, t.id, { outcome: "ok" });
    }
    await desk.claimTask(worker, first.id);
    await desk.releaseTask(worker, first.id);
    await expect(desk.claimTask(worker, second.id)).rejects.toMatchObject({ code: "forbidden" });
    const [other] = await db.insert(workers).values({ pseudonym: "w2", provenAttributes: {}, paypalVerified: true }).returning();
    await desk.claimTask({ role: "worker", workerId: other!.id }, second.id);
    await expect(desk.postTask({ role: "requester", agentId: "00000000-0000-4000-8000-000000000000" }, { ...brief, independentOf: first.id })).rejects.toBeTruthy();
  });

  it("counts a claim handed back in the worker's record", async () => {
    const { task } = await desk.postTask(requester, {
      description: "Time the queue at the café on the corner from paying to getting the order.",
      acceptanceCriteria: ["Minutes given"],
      resultFormat: "text",
      budget: 300,
      deadline: new Date(clock.getTime() + 48 * 3600_000).toISOString(),
    });
    await desk.fundTask(requester, task.id, { txHash: "t2", amount: task.budget + task.platformFee + task.reviewFee });
    await desk.screenTask(AI_REVIEWER, task.id, { outcome: "ok" });
    await desk.claimTask(worker, task.id);
    await desk.releaseTask(worker, task.id);
    expect(await desk.workerTrackRecord(worker.role === "worker" ? worker.workerId : "")).toMatchObject({ lapsed: 1 });
  });
});
