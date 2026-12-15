import { POLICY, quoteFees } from "@boreal/core";
import { agents, type Database, eq, hireInvites, ledgerEntries, outbox, owners, pushSubscriptions, tasks, workers } from "@boreal/db";
import { createTestDb } from "@boreal/db/testing";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { type Caller, createDesk, type Desk } from "./desk";
import { fanOutJobAlert } from "./alerts";
import { DeskError } from "./errors";
import { coarseArea, HIRE_LIMITS, profileHandle } from "./hire";

// Worker profiles built from proof (opt-in, public tasks only, nothing personal) and hiring a
// proven worker again: a team invitation they answer, or a task offered to them alone whose money
// settles once on a pass and is released in full on a decline or a lapse.

const HOUR = 60 * 60 * 1000;
let db: Database;
let close: () => Promise<void>;
let clock: Date;
let desk: Desk;

const reviewer: Caller = { role: "reviewer", reviewerRef: "boreal-ai-reviewer" };
type Worker = Extract<Caller, { role: "worker" }>;

let poster: Worker;
let posterAgent: Extract<Caller, { role: "requester" }>;
let worker: Worker;
let workerRow: typeof workers.$inferSelect;
let other: Worker;
let teamId: string;

const hex = () => crypto.randomUUID().replace(/-/g, "").repeat(2);

async function seedPerson(name: string) {
  const [row] = await db
    .insert(workers)
    .values({
      pseudonym: `${name}-${crypto.randomUUID()}`,
      paypalRef: `pp:${hex()}`,
      paypalVerified: true,
      paypalEmail: `${name}@example.com`,
      personRef: `ccdp:${hex()}`,
      paypalProfile: { name: `${name} Secret-Surname`, phone: "+1 555 0100" } as never,
      provenAttributes: {},
    })
    .returning();
  return row!;
}

async function seedAgentFor(pseudonym: string, name: string) {
  const [o] = await db.insert(owners).values({ kind: "business", verifiedRef: pseudonym }).returning();
  const [agent] = await db
    .insert(agents)
    .values({ ownerId: o!.id, registryId: `registry-${name}-${crypto.randomUUID()}`, name, maxTaskBudget: 5_000, maxDailySpend: 500_000 })
    .returning();
  return agent!;
}

const taskInput = (overrides: Record<string, unknown> = {}) => ({
  description: "Check whether the community notice board lists this week's opening hours.",
  acceptanceCriteria: ["The hours are written in the result", "Says whether the board was readable"],
  requiredAttributes: [],
  resultFormat: "text",
  budget: 800,
  deadline: new Date(clock.getTime() + 48 * HOUR).toISOString(),
  place: { label: "12 Harbour Road, Northvale, Westshire", lat: 10.31, lng: 123.89, radiusM: 150 },
  ...overrides,
});

async function fundAndScreen(taskId: string, by = posterAgent) {
  const [task] = await db.select().from(tasks).where(eq(tasks.id, taskId));
  await desk.fundTask(by, taskId, { txHash: `tx-${taskId}`, amount: quoteFees(task!.budget).total });
  return desk.screenTask(reviewer, taskId, { outcome: "ok" });
}

/** A public task the worker does and passes. */
async function passedTask(overrides: Record<string, unknown> = {}, by = worker) {
  const { task } = await desk.postTask(posterAgent, taskInput(overrides));
  await fundAndScreen(task.id);
  await desk.claimTask(by, task.id);
  await desk.submitResult(by, task.id, { text: "Open 9 to 5, board readable." });
  await desk.recordVerdict(reviewer, task.id, { outcome: "pass", ruleIds: [], reasoning: "Hours given" });
  await desk.acceptEarly(posterAgent, task.id);
  return task.id;
}

const ledgerFor = (taskId: string) => db.select().from(ledgerEntries).where(eq(ledgerEntries.taskId, taskId));
const escrowOf = (rows: (typeof ledgerEntries.$inferSelect)[]) =>
  rows.reduce((s, e) => s + (e.toAccount === "escrow" ? e.amount : 0) - (e.fromAccount === "escrow" ? e.amount : 0), 0);

async function expectDeskError(promise: Promise<unknown>, code: DeskError["code"]) {
  await expect(promise).rejects.toSatisfy((e: unknown) => e instanceof DeskError && e.code === code);
}

afterEach(() => close());

beforeEach(async () => {
  ({ db, close } = await createTestDb());
  clock = new Date("2026-12-01T00:00:00Z");
  desk = createDesk({ db, now: () => clock });
  const posterRow = await seedPerson("poster");
  poster = { role: "worker", workerId: posterRow.id };
  posterAgent = { role: "requester", agentId: (await seedAgentFor(posterRow.pseudonym, "Hermes")).id };
  workerRow = await seedPerson("worker");
  worker = { role: "worker", workerId: workerRow.id };
  other = { role: "worker", workerId: (await seedPerson("other")).id };
  teamId = (await desk.createTeam(poster, { name: "North Depot", displayName: "Ana" })).id;
});

describe("public profiles", () => {
  it("is off by default, and shows only public, provable facts once on", async () => {
    const publicId = await passedTask();
    await passedTask({ kind: "remote", place: undefined, description: "Read the linked public notice and say which date it gives for the next meeting." });
    // A team task they did, and a test task: neither may show.
    const invite = await desk.createTeamInvite(poster, teamId);
    await desk.joinTeam(worker, invite.token, "Carla the courier");
    const { task: teamTask } = await desk.postTeamTask(posterAgent, teamId, taskInput({ description: "Team only: restock the back room shelves and photograph them." }), { assigneeId: worker.workerId });
    await fundAndScreen(teamTask.id);
    await desk.submitResult(worker, teamTask.id, { text: "Restocked." });
    await desk.recordVerdict(reviewer, teamTask.id, { outcome: "pass", ruleIds: [], reasoning: "ok" });
    await desk.acceptEarly(posterAgent, teamTask.id);

    const handle = profileHandle(workerRow.pseudonym);
    expect(await desk.publicProfile(handle)).toBeNull();
    expect(await desk.profileSettings(worker.workerId)).toEqual({ publicProfile: false, handle: null, hireInvites: true });

    const on = await desk.setProfileSettings(worker.workerId, { publicProfile: true });
    expect(on.handle).toBe(handle);
    expect(handle).toMatch(/^[a-z0-9]{10}$/);
    expect(workerRow.pseudonym).not.toContain(handle);

    const profile = (await desk.publicProfile(handle))!;
    expect(profile).toMatchObject({ passed: 2, helped: 1, failed: 0, passRate: 100, lapsed: 0, proof: "paypal", kinds: { remote: 1, inPerson: 1 }, areas: ["Northvale, Westshire"] });
    expect(profile.tasks.map((t) => t.id)).toContain(publicId);
    expect(profile.tasks.map((t) => t.id)).not.toContain(teamTask.id);

    // Nothing personal, nothing from the team.
    const text = JSON.stringify(profile);
    for (const secret of [workerRow.pseudonym, workerRow.paypalEmail!, workerRow.paypalRef!, workerRow.personRef!, "Secret-Surname", "555 0100", "Carla the courier", "North Depot", "Team only", "10.31", "123.89", "12 Harbour"]) {
      expect(text).not.toContain(secret);
    }

    // Switched off: gone. On again: the same handle.
    await desk.setProfileSettings(worker.workerId, { publicProfile: false });
    expect(await desk.publicProfile(handle)).toBeNull();
    expect(await desk.publicHandleOf(worker.workerId)).toBeNull();
    expect((await desk.setProfileSettings(worker.workerId, { publicProfile: true })).handle).toBe(handle);
    expect(await desk.publicHandleOf(worker.workerId)).toBe(handle);
  });

  it("goes when the account closes", async () => {
    await desk.setProfileSettings(worker.workerId, { publicProfile: true });
    const handle = profileHandle(workerRow.pseudonym);
    await desk.closeAccount(worker.workerId);
    expect(await desk.publicProfile(handle)).toBeNull();
    const [row] = await db.select().from(workers).where(eq(workers.id, worker.workerId));
    expect(row).toMatchObject({ publicProfile: false, profileHandle: null });
  });

  it("keeps areas coarse", () => {
    expect(coarseArea("12 Harbour Road, Northvale, Westshire")).toBe("Northvale, Westshire");
    expect(coarseArea("Unit 4, 9 Mill Lane, Easton, 4021")).toBe("Easton");
    expect(coarseArea("The old lighthouse")).toBeNull();
    expect(coarseArea("Main St 5, Townsville")).toBeNull();
  });
});

describe("hire again: team invitations", () => {
  it("invites the worker from a passed task; they accept and join the team", async () => {
    const taskId = await passedTask();
    expect(await desk.hireOptions(poster, { taskId })).toMatchObject({ canHire: true, teams: [{ id: teamId, name: "North Depot" }] });
    const sent = await desk.inviteToTeam(poster, teamId, { taskId });
    expect(sent).toMatchObject({ team: "North Depot", status: "pending", created: true });
    // Sending it again returns the same invitation.
    expect((await desk.inviteToTeam(posterAgent, teamId, { taskId })).id).toBe(sent.id);

    const mine = await desk.myHireInvites(worker);
    expect(mine).toMatchObject([{ id: sent.id, team: "North Depot", fromTask: { id: taskId } }]);
    await expectDeskError(desk.answerHireInvite(other, sent.id, { accept: false }), "not_found");

    await desk.answerHireInvite(worker, sent.id, { accept: true, displayName: "Carla" });
    expect((await desk.listTeams(worker)).map((t) => [t.id, t.role])).toEqual([[teamId, "member"]]);
    expect(await desk.myHireInvites(worker)).toEqual([]);
    await expectDeskError(desk.answerHireInvite(worker, sent.id, { accept: false }), "conflict");
    await expectDeskError(desk.inviteToTeam(poster, teamId, { taskId }), "conflict");
  });

  it("can be declined, and never adds them", async () => {
    const taskId = await passedTask();
    const sent = await desk.inviteToTeam(poster, teamId, { taskId });
    expect(await desk.answerHireInvite(worker, sent.id, { accept: false })).toMatchObject({ status: "declined" });
    expect(await desk.listTeams(worker)).toEqual([]);
  });

  it("only from your own passed task or a public profile, only by a team's owner or manager", async () => {
    const taskId = await passedTask();
    // Someone else's poster can't use this task to reach the worker.
    const strangerTeam = (await desk.createTeam(other, { name: "Elsewhere", displayName: "O" })).id;
    await expectDeskError(desk.inviteToTeam(other, strangerTeam, { taskId }), "not_found");
    // No public profile yet: a handle finds nothing.
    await expectDeskError(desk.inviteToTeam(other, strangerTeam, { handle: profileHandle(workerRow.pseudonym) }), "not_found");
    await desk.setProfileSettings(worker.workerId, { publicProfile: true });
    expect((await desk.inviteToTeam(other, strangerTeam, { handle: profileHandle(workerRow.pseudonym) })).created).toBe(true);
    // A plain member can't invite.
    const invite = await desk.createTeamInvite(poster, teamId);
    await desk.joinTeam(other, invite.token, "Member");
    await expectDeskError(desk.inviteToTeam(other, teamId, { taskId }), "forbidden");
  });

  it("respects a worker who switched invitations off", async () => {
    const taskId = await passedTask();
    await desk.setProfileSettings(worker.workerId, { hireInvites: false });
    expect(await desk.hireOptions(poster, { taskId })).toMatchObject({ canHire: false });
    await expectDeskError(desk.inviteToTeam(poster, teamId, { taskId }), "forbidden");
    await expectDeskError(desk.offerTask(posterAgent, { taskId }, taskInput()), "forbidden");
  });

  it("limits invitations per poster per day", async () => {
    const handles: string[] = [];
    for (let i = 0; i <= HIRE_LIMITS.perDay; i++) {
      const w = await seedPerson(`w${i}`);
      handles.push((await desk.setProfileSettings(w.id, { publicProfile: true })).handle!);
    }
    for (const handle of handles.slice(0, HIRE_LIMITS.perDay)) await desk.inviteToTeam(poster, teamId, { handle });
    await expectDeskError(desk.inviteToTeam(poster, teamId, { handle: handles.at(-1)! }), "limit");
    clock = new Date(clock.getTime() + 25 * HOUR);
    expect((await desk.inviteToTeam(poster, teamId, { handle: handles.at(-1)! })).created).toBe(true);
  });

  it("pushes the invitation to a worker with alerts, saying nothing about who", async () => {
    const taskId = await passedTask();
    await db.insert(pushSubscriptions).values({ workerId: worker.workerId, endpoint: "https://fcm.googleapis.com/fcm/send/abc", p256dh: "key", auth: "auth", remote: true });
    const sent = await desk.inviteToTeam(poster, teamId, { taskId });
    const pushes = (await db.select().from(outbox).where(eq(outbox.kind, "push"))).filter((o) => (o.payload as { hire?: unknown }).hire);
    expect(pushes.map((p) => p.payload)).toEqual([{ hire: { workerId: worker.workerId, invite: sent.id } }]);
    expect(await db.select().from(hireInvites)).toHaveLength(1);
  });
});

describe("hire again: a task offered to one worker", () => {
  async function offered(overrides: Record<string, unknown> = {}) {
    const taskId = await passedTask();
    const { task } = await desk.offerTask(posterAgent, { taskId }, taskInput(overrides));
    expect(task.offeredTo).toBe(worker.workerId);
    return task;
  }

  it("is seen and taken only by them, and settles exactly once on a pass", async () => {
    const task = await offered();
    await fundAndScreen(task.id);
    expect((await desk.browseOpenTasks(other)).map((t) => t.id)).not.toContain(task.id);
    await expectDeskError(desk.getTask(other, task.id), "not_found");
    await expectDeskError(desk.claimTask(other, task.id), "not_found");
    await expectDeskError(desk.declineOffer(other, task.id), "not_found");
    expect((await desk.myOffers(worker)).map((t) => t.id)).toEqual([task.id]);

    await desk.claimTask(worker, task.id);
    await desk.submitResult(worker, task.id, { text: "Open 9 to 5." });
    await desk.recordVerdict(reviewer, task.id, { outcome: "pass", ruleIds: [], reasoning: "ok" });
    await desk.acceptEarly(posterAgent, task.id);
    clock = new Date(clock.getTime() + POLICY.objectionWindowMs + HOUR);
    expect(await desk.closeObjectionWindows()).toBe(0);
    expect(await desk.expireClaims()).toBe(0);

    const ledger = await ledgerFor(task.id);
    const toWorker = ledger.filter((e) => e.toAccount === "worker");
    expect(toWorker).toHaveLength(1);
    expect(toWorker[0]).toMatchObject({ party: worker.workerId, amount: task.budget });
    expect(ledger.filter((e) => e.toAccount === "requester")).toHaveLength(0);
    expect(escrowOf(ledger)).toBe(0);
    // An offered task isn't on their public profile.
    await desk.setProfileSettings(worker.workerId, { publicProfile: true });
    const profile = await desk.publicProfile(profileHandle(workerRow.pseudonym));
    expect(profile!.tasks.map((t) => t.id)).not.toContain(task.id);
    expect(profile!.passed).toBe(1);
  });

  it("is released in full when they decline it", async () => {
    const task = await offered();
    await fundAndScreen(task.id);
    const declined = await desk.declineOffer(worker, task.id);
    expect(declined.status).toBe("cancelled");
    const ledger = await ledgerFor(task.id);
    expect(ledger.find((e) => e.toAccount === "requester")?.amount).toBe(quoteFees(task.budget).total);
    expect(ledger.filter((e) => e.toAccount === "worker")).toHaveLength(0);
    expect(escrowOf(ledger)).toBe(0);
    await expectDeskError(desk.declineOffer(worker, task.id), "conflict");
  });

  it("is released in full when declined during screening, or handed back after accepting", async () => {
    const a = await offered();
    const [row] = await db.select().from(tasks).where(eq(tasks.id, a.id));
    await desk.fundTask(posterAgent, a.id, { txHash: "tx-a", amount: quoteFees(row!.budget).total });
    expect((await desk.declineOffer(worker, a.id)).status).toBe("cancelled");
    expect((await ledgerFor(a.id)).find((e) => e.toAccount === "requester")?.amount).toBe(quoteFees(a.budget).total);

    const { task: b } = await desk.offerTask(posterAgent, { handle: (await desk.setProfileSettings(worker.workerId, { publicProfile: true })).handle! }, taskInput());
    await fundAndScreen(b.id);
    await desk.claimTask(worker, b.id);
    expect((await desk.releaseTask(worker, b.id)).status).toBe("cancelled");
    expect((await ledgerFor(b.id)).find((e) => e.toAccount === "requester")?.amount).toBe(quoteFees(b.budget).total);
  });

  it("is released in full when their claim lapses", async () => {
    const task = await offered();
    await fundAndScreen(task.id);
    await desk.claimTask(worker, task.id);
    clock = new Date(clock.getTime() + POLICY.claimDurationMs + 60_000);
    expect(await desk.expireClaims()).toBe(1);
    const [row] = await db.select().from(tasks).where(eq(tasks.id, task.id));
    expect(row).toMatchObject({ status: "cancelled", claimedBy: null });
    const ledger = await ledgerFor(task.id);
    expect(ledger.find((e) => e.toAccount === "requester")?.amount).toBe(quoteFees(task.budget).total);
    expect(escrowOf(ledger)).toBe(0);
  });

  it("tells only them it opened, never a job alert to everyone", async () => {
    await db.insert(pushSubscriptions).values({ endpoint: "https://fcm.googleapis.com/fcm/send/anyone", p256dh: "key", auth: "auth", remote: true });
    await db.insert(pushSubscriptions).values({ workerId: worker.workerId, endpoint: "https://fcm.googleapis.com/fcm/send/mine", p256dh: "key", auth: "auth", remote: true });
    const task = await offered({ kind: "remote", place: undefined });
    await fundAndScreen(task.id);
    const rows = await db.select().from(outbox);
    expect(rows.map((o) => o.payload)).toContainEqual({ hire: { workerId: worker.workerId, offer: task.id } });
    // The job alert fans out to nobody.
    expect(await fanOutJobAlert(db, task.id, clock)).toBe(0);
  });

  it("gives them 48 hours to accept, then closes and releases the money in full", async () => {
    const task = await offered();
    const opened = await fundAndScreen(task.id);
    expect(opened.offerAnswerBy?.getTime()).toBe(clock.getTime() + HIRE_LIMITS.answerMs);
    clock = new Date(clock.getTime() + HIRE_LIMITS.answerMs - 60_000);
    expect(await desk.expireClaims()).toBe(0);
    expect((await desk.myOffers(worker)).map((t) => t.id)).toEqual([task.id]);
    clock = new Date(clock.getTime() + 2 * 60_000);
    // Past the window but before the sweep: too late to accept.
    await expectDeskError(desk.claimTask(worker, task.id), "conflict");
    expect(await desk.myOffers(worker)).toEqual([]);
    expect(await desk.expireClaims()).toBe(1);
    const [row] = await db.select().from(tasks).where(eq(tasks.id, task.id));
    expect(row!.status).toBe("cancelled");
    const ledger = await ledgerFor(task.id);
    expect(ledger.find((e) => e.toAccount === "requester")?.amount).toBe(quoteFees(task.budget).total);
    expect(escrowOf(ledger)).toBe(0);
    expect(await desk.expireClaims()).toBe(0);
  });

  it("stops the answer window once they accept", async () => {
    const task = await offered();
    await fundAndScreen(task.id);
    await desk.claimTask(worker, task.id);
    await desk.submitResult(worker, task.id, { text: "Open 9 to 5." });
    clock = new Date(clock.getTime() + HIRE_LIMITS.answerMs + HOUR);
    expect(await desk.expireClaims()).toBe(0);
    const [row] = await db.select().from(tasks).where(eq(tasks.id, task.id));
    expect(row!.status).toBe("submitted");
  });

  it("never runs the window past the task's deadline", async () => {
    const task = await offered({ deadline: new Date(clock.getTime() + 24 * HOUR).toISOString() });
    const opened = await fundAndScreen(task.id);
    expect(opened.offerAnswerBy?.getTime()).toBe(clock.getTime() + 24 * HOUR);
  });

  it("can't be closed away while an offer waits on them", async () => {
    const task = await offered();
    await fundAndScreen(task.id);
    await expectDeskError(desk.closeAccount(worker.workerId), "conflict");
  });
});
