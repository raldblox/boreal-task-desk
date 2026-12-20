import { taskTotal } from "./money";
import type { Reviewer, ReviewInput } from "@boreal/brain";
import type { CaptureRecord } from "@boreal/core";
import { agents, type Database, owners, taskEvents, workers } from "@boreal/db";
import { createTestDb } from "@boreal/db/testing";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { type Caller, createDesk, type Desk } from "./desk";
import { AI_REVIEWER, runAiReview } from "./review-loop";

let db: Database;
let close: () => Promise<void>;
let clock: Date;
let desk: Desk;
let requester: Caller;
let worker: Caller;

const place = { label: "Warehouse, Mandaue", lat: 10.3236, lng: 123.9447, radiusM: 150 };

function reviewerSpy() {
  const seen: ReviewInput[] = [];
  const reviewer: Reviewer = {
    screen: async () => ({ outcome: "ok", reasoning: "ok" }),
    review: async (input) => {
      seen.push(input);
      return { outcome: "pass", ruleIds: [], reasoning: "ok", model: "test" };
    },
    dispute: async () => ({ outcome: "needs_human", reason: "not scripted" }),
  };
  return { reviewer, seen };
}

async function claimedTask() {
  const { task } = await desk.postTask(requester, {
    description: "Photograph the warehouse sign and street number at the supplier's listed address.",
    acceptanceCriteria: ["Sign and street number readable"],
    resultFormat: "photo",
    budget: 600,
    deadline: new Date(clock.getTime() + 24 * 3600_000).toISOString(),
    place,
  });
  await desk.fundTask(requester, task.id, { txHash: `t-${task.id}`, amount: taskTotal(task) });
  await desk.screenTask(AI_REVIEWER, task.id, { outcome: "ok" });
  return desk.claimTask(worker, task.id);
}

const record = (taskId: string, device: CaptureRecord["device"]): CaptureRecord => ({
  path: `submissions/${taskId}/a.jpg`,
  sha256: "b".repeat(64),
  bytes: 1234,
  contentType: "image/jpeg",
  receivedAt: clock.toISOString(),
  device,
  takenAt: null,
  exifLocation: null,
});

beforeEach(async () => {
  ({ db, close } = await createTestDb());
  clock = new Date("2026-12-01T02:00:00Z");
  desk = createDesk({ db, now: () => clock });
  const [owner] = await db.insert(owners).values({ kind: "individual", verifiedRef: "o" }).returning();
  const [agent] = await db.insert(agents).values({ ownerId: owner!.id, registryId: "dev-a", name: "a", maxTaskBudget: 5_000, maxDailySpend: 50_000 }).returning();
  const [w] = await db.insert(workers).values({ pseudonym: "w", provenAttributes: {}, paypalVerified: true }).returning();
  requester = { role: "requester", agentId: agent!.id };
  worker = { role: "worker", workerId: w!.id };
});
afterEach(() => close());

describe("capture attestation", () => {
  it("issues a challenge word at each claim, and clears it on release", async () => {
    const task = await claimedTask();
    expect(task.challengeWord).toMatch(/^[a-z]+-\d{2}$/);
    expect(task.claimedAt).toEqual(clock);
    const released = await desk.releaseTask(worker, task.id);
    expect(released.challengeWord).toBeNull();
    expect(released.claimedAt).toBeNull();
  });

  it("sends a photo taken far from the place to a person, before the AI sees it", async () => {
    const task = await claimedTask();
    clock = new Date(clock.getTime() + 20 * 60_000);
    const far = record(task.id, { lat: place.lat + 0.05, lng: place.lng, accuracyM: 10, at: clock.toISOString() });
    await desk.submitResult(worker, task.id, { fileUrls: [far.path], captures: [far] });
    const { reviewer, seen } = reviewerSpy();
    await runAiReview(desk, reviewer, { readFile: async () => ({ bytes: Buffer.from([1]), contentType: "image/jpeg" }) });
    expect(seen).toHaveLength(0);
    const after = await desk.getTask(AI_REVIEWER, task.id);
    expect(after.needsHuman).toBe(true);
    expect(after.humanReason).toMatch(/outside its 150 m radius/);
  });

  it("gives the AI the capture record for a photo taken on the spot, and keeps hashes, not coordinates, in the trail", async () => {
    const task = await claimedTask();
    clock = new Date(clock.getTime() + 20 * 60_000);
    const near = record(task.id, { lat: place.lat + 0.0003, lng: place.lng, accuracyM: 12, at: clock.toISOString() });
    await desk.submitResult(worker, task.id, { fileUrls: [near.path], captures: [near] });
    const { reviewer, seen } = reviewerSpy();
    await runAiReview(desk, reviewer, { readFile: async () => ({ bytes: Buffer.from([1]), contentType: "image/jpeg" }) });
    expect(seen).toHaveLength(1);
    expect(seen[0]!.capture).toContain(`Challenge word issued at claim: ${task.challengeWord}`);
    expect(seen[0]!.capture).toMatch(/inside the radius/);
    const events = await db.select().from(taskEvents);
    const submit = events.find((e) => e.type === "submit")!;
    expect(JSON.stringify(submit.payload)).toContain("b".repeat(64));
    expect(JSON.stringify(submit.payload)).not.toContain(String(place.lat + 0.0003));
  });

  it("ignores capture records for files the submission doesn't include", async () => {
    const task = await claimedTask();
    const stray = { ...record(task.id, null), path: `submissions/${task.id}/other.jpg` };
    await desk.submitResult(worker, task.id, { fileUrls: [`submissions/${task.id}/a.jpg`], captures: [stray] });
    const submission = await desk.getSubmission(AI_REVIEWER, task.id);
    expect(submission!.capture!.records).toEqual([]);
    expect(submission!.capture!.finding.concerns[0]).toMatch(/no usable location/);
  });
});
