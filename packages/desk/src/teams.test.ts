import { taskTotal } from "./money";
import { POLICY, quoteFees } from "@boreal/core";
import { agents, asc, type Database, eq, ledgerEntries, outbox, owners, taskEvents, teamInvites, workers } from "@boreal/db";
import { createTestDb } from "@boreal/db/testing";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { type Caller, createDesk, type Desk } from "./desk";
import { DeskError } from "./errors";

// Teams: private tasks only members see or claim, roles that limit what each person can do,
// assignment as a state transition, and money that settles exactly once like any task.

const HOUR = 60 * 60 * 1000;
let db: Database;
let close: () => Promise<void>;
let clock: Date;
let desk: Desk;

const reviewer: Caller = { role: "reviewer", reviewerRef: "boreal-ai-reviewer" };

/** People: the business owner (signed in with PayPal), a manager, two members, someone outside. */
let owner: Extract<Caller, { role: "worker" }>;
let manager: Extract<Caller, { role: "worker" }>;
let member: Extract<Caller, { role: "worker" }>;
let member2: Extract<Caller, { role: "worker" }>;
let outsider: Extract<Caller, { role: "worker" }>;
/** The owner's AI agent, and an agent whose owner isn't on the team. */
let ownerAgent: Extract<Caller, { role: "requester" }>;
let strangerAgent: Extract<Caller, { role: "requester" }>;
let teamId: string;

const hex = () => crypto.randomUUID().replace(/-/g, "").repeat(2);

async function seedPerson(name: string, { verified = true } = {}) {
  const [worker] = await db
    .insert(workers)
    .values({
      pseudonym: `${name}-${crypto.randomUUID()}`,
      paypalRef: `pp:${hex()}`,
      paypalVerified: verified,
      paypalEmail: `${name}@example.com`,
      provenAttributes: {},
    })
    .returning();
  return worker!;
}

async function seedAgentFor(pseudonym: string, name: string) {
  const [o] = await db.insert(owners).values({ kind: "business", verifiedRef: pseudonym }).returning();
  const [agent] = await db
    .insert(agents)
    .values({ ownerId: o!.id, registryId: `registry-${name}-${crypto.randomUUID()}`, name, maxTaskBudget: 5_000, maxDailySpend: 50_000 })
    .returning();
  return agent!;
}

const taskInput = (overrides: Record<string, unknown> = {}) => ({
  description: "Count the boxes delivered to the back store room and photograph the stack.",
  acceptanceCriteria: ["Photo shows the whole stack", "Count is written in the result"],
  requiredAttributes: [],
  resultFormat: "photo",
  budget: 800,
  deadline: new Date(clock.getTime() + 48 * HOUR).toISOString(),
  ...overrides,
});

async function join(person: Extract<Caller, { role: "worker" }>, name: string, role: "member" | "manager" = "member") {
  const invite = await desk.createTeamInvite(owner, teamId, role);
  await desk.joinTeam(person, invite.token, name);
}

/** Posts a team task as the owner's agent, funds it and screens it. */
async function screenedTeamTask(options: { assigneeId?: string; projectId?: string } = {}) {
  const { task } = await desk.postTeamTask(ownerAgent, teamId, taskInput(), options);
  const total = taskTotal(task);
  await desk.fundTask(ownerAgent, task.id, { txHash: `tx-${task.id}`, amount: total });
  return desk.screenTask(reviewer, task.id, { outcome: "ok" });
}

async function expectDeskError(promise: Promise<unknown>, code: DeskError["code"]) {
  await expect(promise).rejects.toSatisfy((e: unknown) => e instanceof DeskError && e.code === code);
}

afterEach(() => close());

beforeEach(async () => {
  ({ db, close } = await createTestDb());
  clock = new Date("2026-12-01T00:00:00Z");
  desk = createDesk({ db, now: () => clock });
  const ownerWorker = await seedPerson("owner");
  owner = { role: "worker", workerId: ownerWorker.id };
  manager = { role: "worker", workerId: (await seedPerson("manager")).id };
  member = { role: "worker", workerId: (await seedPerson("member")).id };
  member2 = { role: "worker", workerId: (await seedPerson("member2")).id };
  const outsiderWorker = await seedPerson("outsider");
  outsider = { role: "worker", workerId: outsiderWorker.id };
  ownerAgent = { role: "requester", agentId: (await seedAgentFor(ownerWorker.pseudonym, "Hermes")).id };
  strangerAgent = { role: "requester", agentId: (await seedAgentFor(outsiderWorker.pseudonym, "Other")).id };

  teamId = (await desk.createTeam(owner, { name: "North Depot", displayName: "Ana (owner)" })).id;
  await join(manager, "Ben");
  await desk.setTeamRole(owner, teamId, manager.workerId, "manager");
  await join(member, "Carla");
  await join(member2, "Dan");
});

describe("making a team and joining it", () => {
  it("needs a PayPal sign-in to start a team", async () => {
    const [noPayPal] = await db.insert(workers).values({ pseudonym: `ccd-${crypto.randomUUID()}`, concordiumRef: `ccd-${crypto.randomUUID()}`, provenAttributes: {} }).returning();
    await expectDeskError(desk.createTeam({ role: "worker", workerId: noPayPal!.id }, { name: "Mine", displayName: "Me" }), "forbidden");
  });

  it("joins by link once, and refuses a withdrawn or expired link", async () => {
    const invite = await desk.createTeamInvite(owner, teamId);
    expect(await desk.previewTeamInvite(invite.token)).toMatchObject({ teamName: "North Depot", role: "member", usable: true });
    const newcomer: Caller = { role: "worker", workerId: (await seedPerson("newcomer")).id };
    expect(await desk.joinTeam(newcomer, invite.token, "Eve")).toEqual({ teamId, joined: true });
    expect(await desk.joinTeam(newcomer, invite.token, "Eve")).toEqual({ teamId, joined: false });

    await desk.revokeTeamInvite(owner, teamId, invite.id);
    const late: Caller = { role: "worker", workerId: (await seedPerson("late")).id };
    await expectDeskError(desk.joinTeam(late, invite.token, "Late"), "not_found");

    const old = await desk.createTeamInvite(owner, teamId);
    clock = new Date(clock.getTime() + 15 * 24 * HOUR);
    await expectDeskError(desk.joinTeam(late, old.token, "Late"), "not_found");
    // Only the hash is stored.
    const rows = await db.select().from(teamInvites).where(eq(teamInvites.teamId, teamId));
    expect(rows.every((r) => !r.tokenHash.startsWith("bt_"))).toBe(true);
  });

  it("lists members with whether each can be given work yet", async () => {
    const unverified: Caller = { role: "worker", workerId: (await seedPerson("fresh", { verified: false })).id };
    await join(unverified as Extract<Caller, { role: "worker" }>, "Fresh");
    const team = await desk.getTeam(member, teamId);
    expect(team.members.map((m) => [m.name, m.role, m.ready])).toEqual([
      ["Ana (owner)", "owner", true],
      ["Ben", "manager", true],
      ["Carla", "member", true],
      ["Dan", "member", true],
      ["Fresh", "member", false],
    ]);
  });
});

describe("roles", () => {
  it("lets a member do only a member's part", async () => {
    await expectDeskError(desk.createTeamInvite(member, teamId), "forbidden");
    await expectDeskError(desk.createTeamProject(member, teamId, "Week 49"), "forbidden");
    await expectDeskError(desk.removeTeamMember(member, teamId, member2.workerId), "forbidden");
    await expectDeskError(desk.setTeamRole(member, teamId, member2.workerId, "manager"), "forbidden");
    // A member's own requester can't post to the team either.
    const mine = await desk.personalRequester(member.workerId);
    await expectDeskError(desk.postTeamTask({ role: "requester", agentId: mine.id }, teamId, taskInput()), "forbidden");
    const task = await screenedTeamTask();
    await expectDeskError(desk.assignTeamTask(member, task.id, member2.workerId), "forbidden");
    await expectDeskError(desk.setTeamTaskProject(member, task.id, null), "forbidden");
  });

  it("lets a manager invite and remove members, but not managers or the owner", async () => {
    await expectDeskError(desk.createTeamInvite(manager, teamId, "manager"), "forbidden");
    await desk.createTeamInvite(manager, teamId, "member");
    await desk.removeTeamMember(manager, teamId, member2.workerId);
    await expectDeskError(desk.removeTeamMember(manager, teamId, owner.workerId), "forbidden");
    const otherManager = await seedPerson("m2");
    await join({ role: "worker", workerId: otherManager.id }, "Max", "manager");
    await expectDeskError(desk.removeTeamMember(manager, teamId, otherManager.id), "forbidden");
    // Removed: the team is gone from their view.
    await expectDeskError(desk.teamBoard(member2, teamId), "not_found");
  });

  it("lets members leave, never the owner", async () => {
    await desk.leaveTeam(member, teamId);
    await expectDeskError(desk.teamBoard(member, teamId), "not_found");
    await expectDeskError(desk.leaveTeam(owner, teamId), "forbidden");
  });
});

describe("private tasks", () => {
  it("are invisible and unclaimable outside the team", async () => {
    const task = await screenedTeamTask();
    expect(task.status).toBe("open");

    expect((await desk.browseOpenTasks(outsider)).map((t) => t.id)).not.toContain(task.id);
    await expectDeskError(desk.getTask(outsider, task.id), "not_found");
    await expectDeskError(desk.claimTask(outsider, task.id), "not_found");
    await expectDeskError(desk.teamBoard(outsider, teamId), "not_found");
    await expectDeskError(desk.teamTaskDetail(outsider, task.id), "not_found");
    await expectDeskError(desk.addTaskComment(outsider, task.id, "let me in"), "not_found");
    // An agent whose owner isn't on the team sees nothing either.
    await expectDeskError(desk.teamBoard(strangerAgent, teamId), "not_found");
    await expectDeskError(desk.postTeamTask(strangerAgent, teamId, taskInput()), "not_found");

    expect((await desk.browseOpenTasks(member)).map((t) => t.id)).toContain(task.id);
    const claimed = await desk.claimTask(member, task.id);
    expect(claimed).toMatchObject({ status: "claimed", claimedBy: member.workerId, assigneeId: member.workerId });
    // A team claim lasts until the deadline, not the usual few hours.
    expect(claimed.claimExpiresAt?.getTime()).toBe(claimed.deadline.getTime());
  });

  it("are always for people, never AI workers", async () => {
    const { task } = await desk.postTeamTask(ownerAgent, teamId, taskInput({ resultFormat: "text", fulfillers: "people_or_agents" }));
    expect(task.fulfillers).toBe("people");
  });

  it("don't count against a member's one-public-task-at-a-time limit", async () => {
    const a = await screenedTeamTask({ assigneeId: member.workerId });
    const b = await screenedTeamTask({ assigneeId: member.workerId });
    expect([a.status, b.status]).toEqual(["claimed", "claimed"]);
  });
});

describe("assignment", () => {
  it("goes straight to the assignee once screened, as a system transition, and pays them exactly once", async () => {
    const task = await screenedTeamTask({ assigneeId: member.workerId });
    expect(task).toMatchObject({ status: "claimed", claimedBy: member.workerId, assigneeId: member.workerId });
    const trail = await db.select().from(taskEvents).where(eq(taskEvents.taskId, task.id)).orderBy(asc(taskEvents.id));
    expect(trail.map((e) => [e.type, e.actor])).toEqual([
      ["posted", "requester"],
      ["fund", "requester"],
      ["screen_ok", "reviewer"],
      ["assign", "system"],
    ]);
    // Nobody else on the team can take it.
    await expectDeskError(desk.claimTask(member2, task.id), "conflict");

    await desk.submitResult(member, task.id, { fileUrls: [`submissions/${task.id}/stack.jpg`] });
    await desk.recordVerdict(reviewer, task.id, { outcome: "pass", ruleIds: [], reasoning: "Stack and count shown" });
    await desk.acceptEarly(ownerAgent, task.id);
    // Sweeps running again move nothing and pay nothing twice.
    clock = new Date(clock.getTime() + POLICY.objectionWindowMs + HOUR);
    expect(await desk.closeObjectionWindows()).toBe(0);

    const ledger = await db.select().from(ledgerEntries).where(eq(ledgerEntries.taskId, task.id));
    const toWorker = ledger.filter((e) => e.toAccount === "worker");
    expect(toWorker).toHaveLength(1);
    expect(toWorker[0]).toMatchObject({ party: member.workerId, amount: task.budget });
    expect(ledger.find((e) => e.toAccount === "operating")?.amount).toBe(task.platformFee + task.processingFee);
    const escrow = ledger.reduce((s, e) => s + (e.toAccount === "escrow" ? e.amount : 0) - (e.fromAccount === "escrow" ? e.amount : 0), 0);
    expect(escrow).toBe(0);
    const payouts = (await db.select().from(outbox).where(eq(outbox.kind, "payout"))).filter((o) =>
      (o.payload as { ledgerKey: string }).ledgerKey.startsWith(task.id),
    );
    expect(payouts).toHaveLength(3);

    const summary = await desk.teamMemberSummary(owner, teamId);
    expect(summary.find((s) => s.workerId === member.workerId)).toMatchObject({ tasks: { done: 1 }, paying: task.budget, earned: 0 });
    // A member sees only their own row.
    expect((await desk.teamMemberSummary(member2, teamId)).map((s) => s.workerId)).toEqual([member2.workerId]);
  });

  it("leaves the task open to the team, and says why, when the assignee can't take it yet", async () => {
    const fresh = await seedPerson("fresh", { verified: false });
    await join({ role: "worker", workerId: fresh.id }, "Fresh");
    const task = await screenedTeamTask({ assigneeId: fresh.id });
    expect(task).toMatchObject({ status: "open", assigneeId: null, claimedBy: null });
    const activity = await desk.teamTaskActivity(owner, task.id);
    expect(activity.at(-1)).toMatchObject({ type: "assign_skipped", member: "Fresh" });
  });

  it("lets a manager reassign work in progress; only the person who hands it in is paid", async () => {
    const task = await screenedTeamTask({ assigneeId: member.workerId });
    const moved = await desk.assignTeamTask(manager, task.id, member2.workerId);
    expect(moved).toMatchObject({ status: "claimed", claimedBy: member2.workerId, assigneeId: member2.workerId });
    await expectDeskError(desk.submitResult(member, task.id, { fileUrls: [`submissions/${task.id}/x.jpg`] }), "forbidden");

    await desk.submitResult(member2, task.id, { fileUrls: [`submissions/${task.id}/stack.jpg`] });
    await expectDeskError(desk.assignTeamTask(manager, task.id, member.workerId), "conflict");
    await desk.recordVerdict(reviewer, task.id, { outcome: "pass", ruleIds: [], reasoning: "ok" });
    await desk.acceptEarly(ownerAgent, task.id);
    const toWorker = (await db.select().from(ledgerEntries).where(eq(ledgerEntries.taskId, task.id))).filter((e) => e.toAccount === "worker");
    expect(toWorker.map((e) => e.party)).toEqual([member2.workerId]);

    const activity = await desk.teamTaskActivity(manager, task.id);
    expect(activity.filter((a) => a.member).map((a) => [a.type, a.member])).toEqual([
      ["assign", "Carla"],
      ["unassign", "Carla"],
      ["assign", "Dan"],
      ["submit", "Dan"],
    ]);
  });

  it("only assigns to members, and notes an assignee before screening without moving the task", async () => {
    const { task } = await desk.postTeamTask(ownerAgent, teamId, taskInput());
    await expectDeskError(desk.assignTeamTask(owner, task.id, outsider.workerId), "invalid");
    await expectDeskError(desk.postTeamTask(ownerAgent, teamId, taskInput(), { assigneeId: outsider.workerId }), "invalid");
    const noted = await desk.assignTeamTask(owner, task.id, member.workerId);
    expect(noted).toMatchObject({ status: "awaiting_funding", assigneeId: member.workerId });
    // The owner never works their own team's task.
    await expectDeskError(desk.postTeamTask(ownerAgent, teamId, taskInput(), { assigneeId: owner.workerId }), "invalid");
  });

  it("is never something a worker or reviewer can do through the team commands", async () => {
    const task = await screenedTeamTask();
    await expectDeskError(desk.assignTeamTask(reviewer, task.id, member.workerId), "forbidden");
  });
});

describe("tracking", () => {
  it("files tasks under projects and shows them on the board by column, with comments", async () => {
    const project = await desk.createTeamProject(ownerAgent, teamId, "Store rooms");
    const a = await screenedTeamTask({ projectId: project.id, assigneeId: member.workerId });
    clock = new Date(clock.getTime() + 60_000);
    const { task: b } = await desk.postTeamTask(ownerAgent, teamId, taskInput());
    await desk.setTeamTaskProject(manager, b.id, project.id);

    const board = await desk.teamBoard(member, teamId, { projectId: project.id });
    expect(board.map((t) => [t.id, t.column, t.assignee?.name ?? null, t.project])).toEqual([
      [b.id, "todo", null, "Store rooms"],
      [a.id, "in_progress", "Carla", "Store rooms"],
    ]);
    expect(board[1]).toMatchObject({ pay: 640, deadline: a.deadline });

    await desk.addTaskComment(member, a.id, "Back door is locked until 9am.");
    await desk.addTaskComment(ownerAgent, a.id, "Ask the guard for the key.");
    const comments = await desk.listTaskComments(owner, a.id);
    expect(comments.map((c) => [c.author.kind, c.author.name, c.body])).toEqual([
      ["person", "Carla", "Back door is locked until 9am."],
      ["agent", "Hermes", "Ask the guard for the key."],
    ]);
    expect((await desk.teamBoard(owner, teamId)).find((t) => t.id === a.id)?.comments).toBe(2);

    await desk.archiveTeamProject(manager, teamId, project.id);
    await expectDeskError(desk.postTeamTask(ownerAgent, teamId, taskInput(), { projectId: project.id }), "conflict");
  });

  it("keeps a paused agent to reading", async () => {
    await db.update(agents).set({ pausedAt: clock }).where(eq(agents.id, ownerAgent.agentId));
    expect(await desk.teamBoard(ownerAgent, teamId)).toEqual([]);
    await expectDeskError(desk.postTeamTask(ownerAgent, teamId, taskInput()), "forbidden");
    await expectDeskError(desk.createTeamProject(ownerAgent, teamId, "Nope"), "forbidden");
  });

  it("lets an agent manage but not remove people", async () => {
    await expectDeskError(desk.removeTeamMember(ownerAgent, teamId, member.workerId), "forbidden");
    expect((await desk.listTeams(ownerAgent)).map((t) => [t.name, t.role])).toEqual([["North Depot", "owner"]]);
  });
});

describe("invite links made by the owner's agent", () => {
  const allow = (agentId: string, on = true) => desk.ownerSetMayInvite(owner.workerId, agentId, on);

  it("are refused until the owner switches on \"may invite people\"", async () => {
    await expectDeskError(desk.createTeamInvite(ownerAgent, teamId), "forbidden");
    await expectDeskError(desk.listTeamInvites(ownerAgent, teamId), "forbidden");
    await allow(ownerAgent.agentId);
    const invite = await desk.createTeamInvite(ownerAgent, teamId);
    expect(invite).toMatchObject({ role: "member", teamName: "North Depot" });
    const newcomer: Caller = { role: "worker", workerId: (await seedPerson("newcomer")).id };
    expect(await desk.joinTeam(newcomer, invite.token, "Eve")).toEqual({ teamId, joined: true });
    // Switched off again, it can't make more.
    await allow(ownerAgent.agentId, false);
    await expectDeskError(desk.createTeamInvite(ownerAgent, teamId), "forbidden");
  });

  it("are refused while the agent is paused, though it can still list them", async () => {
    await allow(ownerAgent.agentId);
    const invite = await desk.createTeamInvite(ownerAgent, teamId);
    await desk.ownerSetPaused(owner.workerId, ownerAgent.agentId, true);
    await expectDeskError(desk.createTeamInvite(ownerAgent, teamId), "forbidden");
    await expectDeskError(desk.revokeTeamInvite(ownerAgent, teamId, invite.id), "forbidden");
    expect((await desk.listTeamInvites(ownerAgent, teamId)).map((i) => i.id)).toContain(invite.id);
  });

  it("are for members only, never managers", async () => {
    await allow(ownerAgent.agentId);
    await expectDeskError(desk.createTeamInvite(ownerAgent, teamId, "manager"), "forbidden");
    // Nor can it withdraw a manager link its owner made.
    const managerLink = await desk.createTeamInvite(owner, teamId, "manager");
    await expectDeskError(desk.revokeTeamInvite(ownerAgent, teamId, managerLink.id), "not_found");
  });

  it("only while its owner owns or manages the team", async () => {
    const memberWorker = (await db.select().from(workers).where(eq(workers.id, member.workerId)))[0]!;
    const memberAgent: Caller = { role: "requester", agentId: (await seedAgentFor(memberWorker.pseudonym, "Helper")).id };
    await desk.ownerSetMayInvite(member.workerId, memberAgent.agentId, true);
    await expectDeskError(desk.createTeamInvite(memberAgent, teamId), "forbidden");
    // An agent whose owner isn't on the team can't even see it.
    await desk.ownerSetMayInvite(outsider.workerId, strangerAgent.agentId, true);
    await expectDeskError(desk.createTeamInvite(strangerAgent, teamId), "not_found");
  });

  it("count against a daily limit for all of the owner's agents together", async () => {
    await allow(ownerAgent.agentId);
    const ownerWorker = (await db.select().from(workers).where(eq(workers.id, owner.workerId)))[0]!;
    const [second] = await db
      .insert(agents)
      .values({ ownerId: (await db.select().from(agents).where(eq(agents.id, ownerAgent.agentId)))[0]!.ownerId, registryId: `registry-two-${crypto.randomUUID()}`, name: "Second", maxTaskBudget: 5_000, maxDailySpend: 50_000, mayInvite: true })
      .returning();
    expect(ownerWorker.id).toBe(owner.workerId);
    for (let i = 0; i < POLICY.agentTeamInvitesPerDay; i++) {
      await desk.createTeamInvite(i % 2 ? ownerAgent : { role: "requester", agentId: second!.id }, teamId);
    }
    await expectDeskError(desk.createTeamInvite(ownerAgent, teamId), "limit");
    await expectDeskError(desk.createTeamInvite({ role: "requester", agentId: second!.id }, teamId), "limit");
    // People on the website aren't held to it.
    await desk.createTeamInvite(owner, teamId);
    clock = new Date(clock.getTime() + 24 * HOUR + 1);
    await desk.createTeamInvite(ownerAgent, teamId);
  });

  it("can be withdrawn by the owner, and show which agent made them in the team's history", async () => {
    await allow(ownerAgent.agentId);
    const used = await desk.createTeamInvite(ownerAgent, teamId);
    clock = new Date(clock.getTime() + HOUR);
    const newcomer: Caller = { role: "worker", workerId: (await seedPerson("newcomer")).id };
    await desk.joinTeam(newcomer, used.token, "Eve");
    clock = new Date(clock.getTime() + HOUR);
    const unwanted = await desk.createTeamInvite(ownerAgent, teamId);
    expect((await desk.listTeamInvites(owner, teamId)).find((i) => i.id === unwanted.id)?.madeBy).toBe("Hermes (agent)");
    clock = new Date(clock.getTime() + HOUR);
    await desk.revokeTeamInvite(owner, teamId, unwanted.id);
    expect(await desk.previewTeamInvite(unwanted.token)).toMatchObject({ usable: false });

    const history = await desk.teamInviteHistory(owner, teamId);
    expect(history.slice(0, 4).map((h) => [h.kind, h.by, h.detail])).toEqual([
      ["link_withdrawn", "Ana (owner)", "a member invite link made by Hermes (agent)"],
      ["link_made", "Hermes (agent)", "a member invite link"],
      ["joined", "Eve", "with a link from Hermes (agent)"],
      ["link_made", "Hermes (agent)", "a member invite link"],
    ]);
    // Members don't see the history.
    await expectDeskError(desk.teamInviteHistory(member, teamId), "forbidden");
  });
});

describe("closing an account", () => {
  it("takes the person off every team and closes the teams they own", async () => {
    await desk.closeAccount(member.workerId);
    expect((await desk.getTeam(owner, teamId)).members.map((m) => m.name)).not.toContain("Carla");
    await desk.closeAccount(owner.workerId);
    const team = await desk.getTeam(manager, teamId);
    expect(team.closed).toBe(true);
    await expectDeskError(desk.createTeamProject(manager, teamId, "After"), "conflict");
  });
});
