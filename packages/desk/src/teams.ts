import { createHash, randomBytes } from "node:crypto";

import { POLICY, type TaskEvent, type TaskStatus } from "@boreal/core";
import {
  agents,
  and,
  asc,
  type Database,
  desc,
  eq,
  gte,
  hireInvites,
  inArray,
  isNull,
  ledgerEntries,
  owners,
  sql,
  type Task,
  taskComments,
  taskEvents,
  tasks,
  teamInvites,
  teamMembers,
  teamProjects,
  teams,
  type Transaction,
  workers,
} from "@boreal/db";

import type { Caller } from "./desk";
import { DeskError } from "./errors";
import { appendEvent } from "./trail";

// Teams: a business brings its own people. The owner (or a manager, or the owner's agent) posts
// private tasks only the team sees, can assign each to one member, and tracks them on a board.
// The money path is every task's: posted, funded (held), screened against the rulebook, done,
// reviewed, settled. Team code never moves a task's state itself: assignment and taking work
// back are `assign` / `unassign` transitions through the desk's `mutate`.

export type TeamRole = "owner" | "manager" | "member";

/** Where a task sits on a team's board. */
export type BoardColumn = "todo" | "in_progress" | "in_review" | "done" | "closed";

export const BOARD_COLUMNS: { id: BoardColumn; label: string }[] = [
  { id: "todo", label: "To do" },
  { id: "in_progress", label: "In progress" },
  { id: "in_review", label: "In review" },
  { id: "done", label: "Done" },
  { id: "closed", label: "Closed" },
];

export function boardColumn(status: TaskStatus): BoardColumn {
  switch (status) {
    case "awaiting_funding":
    case "posted":
    case "open":
      return "todo";
    case "claimed":
      return "in_progress";
    case "submitted":
    case "passed":
    case "failed":
    case "disputed":
      return "in_review";
    case "final_pass":
      return "done";
    default:
      return "closed";
  }
}

export const TEAM_LIMITS = {
  name: { min: 2, max: 80 },
  displayName: { min: 1, max: 60 },
  comment: { min: 1, max: 2000 },
  /** People per team, owner included. */
  members: 200,
  /** Teams one person can own. */
  ownedTeams: 10,
  projects: 100,
  inviteDays: 14,
  inviteUses: 50,
} as const;

const DAY = 24 * 60 * 60 * 1000;

/** How the team sees who made something: an agent by its name, a person by their name on the team. */
function madeBy(agentName: string | null, personName: string | null): string {
  if (agentName) return `${agentName} (agent)`;
  return personName ?? "someone who has left";
}

type Q = Database | Transaction;

/** Whether this worker is on the team now. */
export async function isTeamMember(q: Pick<Database, "select">, teamId: string, workerId: string): Promise<boolean> {
  const [row] = await q
    .select({ role: teamMembers.role })
    .from(teamMembers)
    .where(and(eq(teamMembers.teamId, teamId), eq(teamMembers.workerId, workerId)));
  return Boolean(row);
}

/** The teams this worker is on. */
export async function teamIdsOf(q: Pick<Database, "select">, workerId: string): Promise<Set<string>> {
  const rows = await q.select({ teamId: teamMembers.teamId }).from(teamMembers).where(eq(teamMembers.workerId, workerId));
  return new Set(rows.map((r) => r.teamId));
}

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

function cleanName(value: string, what: string, { min, max }: { min: number; max: number }): string {
  const name = value.replace(/\s+/g, " ").trim();
  if (name.length < min || name.length > max) throw new DeskError("invalid", `${what}: ${min} to ${max} characters`);
  return name;
}

/** The desk internals team commands need; passed in so state still moves only through `mutate`. */
export interface TeamDeps {
  mutate: (
    taskId: string,
    caller: Caller,
    event: TaskEvent,
    options?: {
      check?: (tx: Transaction, task: Task, at: Date) => Promise<void> | void;
      patch?: (task: Task, at: Date) => Partial<typeof tasks.$inferInsert>;
      payload?: unknown;
    },
  ) => Promise<Task>;
  assertCanTake: (tx: Transaction, task: Task, worker: typeof workers.$inferSelect, at: Date, how: "claim" | "assign") => Promise<void>;
  claimPatch: (task: Task, workerId: string, at: Date) => Partial<typeof tasks.$inferInsert>;
  unclaim: Partial<typeof tasks.$inferInsert>;
  postTask: (
    caller: Caller,
    input: unknown,
    team: { teamId: string; projectId: string | null; assigneeId: string | null },
  ) => Promise<{ task: Task; quote: unknown }>;
}

/**
 * Who is acting on a team: a person (their web session), or an agent acting for its owner with
 * the owner's role. `agentId` is set for an agent, and for a person when they post through their
 * own requester.
 */
interface Seat {
  teamId: string;
  workerId: string;
  role: TeamRole;
  agentId: string | null;
  /** An AI agent acting for its owner, not the person themselves. */
  viaAgent: boolean;
  closed: boolean;
}

const MANAGES: readonly TeamRole[] = ["owner", "manager"];

export function teamCommands(db: Database, now: () => Date, deps: TeamDeps) {
  /** The person behind a caller: the worker itself, or an agent's owner. */
  async function personOf(q: Q, caller: Caller, { writes }: { writes: boolean }): Promise<{ workerId: string; agentId: string | null; viaAgent: boolean }> {
    if (caller.role === "worker") {
      const [worker] = await q.select({ id: workers.id, kind: workers.kind, closedAt: workers.closedAt }).from(workers).where(eq(workers.id, caller.workerId));
      if (!worker || worker.closedAt) throw new DeskError("not_found", "sign in again");
      if (worker.kind !== "person") throw new DeskError("forbidden", "teams are for people; an AI worker can't join one");
      return { workerId: worker.id, agentId: null, viaAgent: false };
    }
    if (caller.role === "requester") {
      const [row] = await q
        .select({ agent: agents, workerId: workers.id })
        .from(agents)
        .innerJoin(owners, eq(owners.id, agents.ownerId))
        .innerJoin(workers, and(eq(workers.pseudonym, owners.verifiedRef), isNull(workers.closedAt)))
        .where(eq(agents.id, caller.agentId));
      if (!row) throw new DeskError("not_found", "your owner has no boreal.work account to act for");
      if (writes) {
        if (row.agent.status !== "active") throw new DeskError("forbidden", "agent is frozen");
        if (row.agent.pausedAt) throw new DeskError("forbidden", "your owner has paused you; they can resume you on My account");
      }
      // A person's own requester is the person; any other agent acts for its owner.
      return { workerId: row.workerId, agentId: row.agent.id, viaAgent: row.agent.kind !== "personal" };
    }
    throw new DeskError("forbidden", `${caller.role} has no place on a team`);
  }

  /** The caller's seat on the team; a team they aren't on is "not found", so it never leaks. */
  async function seat(q: Q, caller: Caller, teamId: string, { writes = false, manage = false } = {}): Promise<Seat> {
    if (!/^[0-9a-f-]{36}$/i.test(teamId)) throw new DeskError("not_found", "team not found");
    const person = await personOf(q, caller, { writes });
    const [row] = await q
      .select({ role: teamMembers.role, closedAt: teams.closedAt })
      .from(teamMembers)
      .innerJoin(teams, eq(teams.id, teamMembers.teamId))
      .where(and(eq(teamMembers.teamId, teamId), eq(teamMembers.workerId, person.workerId)));
    if (!row) throw new DeskError("not_found", "team not found");
    if (writes && row.closedAt) throw new DeskError("conflict", "this team is closed");
    if (manage && !MANAGES.includes(row.role)) throw new DeskError("forbidden", "only the team's owner or a manager can do this");
    return { teamId, workerId: person.workerId, role: row.role, agentId: person.agentId, viaAgent: person.viaAgent, closed: row.closedAt !== null };
  }

  /** A team task and the caller's seat on its team. Tasks of other teams, or no team, are "not found". */
  async function teamTask(q: Q, caller: Caller, taskId: string, options: { writes?: boolean; manage?: boolean } = {}) {
    if (!/^[0-9a-f-]{36}$/i.test(taskId)) throw new DeskError("not_found", "task not found");
    const [task] = await q.select().from(tasks).where(eq(tasks.id, taskId));
    if (!task?.teamId) throw new DeskError("not_found", "task not found");
    try {
      return { task, seat: await seat(q, caller, task.teamId, options) };
    } catch (error) {
      if (error instanceof DeskError && error.message === "team not found") throw new DeskError("not_found", "task not found");
      throw error;
    }
  }

  /** Acting on a task's state as its requester: a manager steps in for whoever posted it. */
  const requesterOf = (task: Task): Caller => ({ role: "requester", agentId: task.agentId });

  /**
   * Who may hand out or withdraw invite links: a person who owns or manages the team, or the
   * owner's agent (never a person's own requester) acting for such a person, once its owner has
   * let it invite people. A paused or frozen agent can still list them, but not make or withdraw.
   */
  async function inviter(q: Q, caller: Caller, teamId: string, { writes }: { writes: boolean }) {
    let agent: { id: string; name: string } | null = null;
    if (caller.role === "requester") {
      const [row] = await q.select({ id: agents.id, name: agents.name, kind: agents.kind, mayInvite: agents.mayInvite }).from(agents).where(eq(agents.id, caller.agentId));
      if (!row || row.kind !== "agent") throw new DeskError("forbidden", "only a person on the team, or their agent, can invite people");
      if (!row.mayInvite) {
        throw new DeskError("forbidden", "your owner hasn't let you invite people; they can switch on \"may invite people\" for you on My account → Agents");
      }
      agent = { id: row.id, name: row.name };
    } else if (caller.role !== "worker") {
      throw new DeskError("forbidden", "only a person on the team, or their agent, can invite people");
    }
    const me = await seat(q, caller, teamId, { writes, manage: true });
    const [team] = await q.select({ name: teams.name }).from(teams).where(eq(teams.id, teamId));
    return { seat: me, agent, teamName: team!.name };
  }

  async function names(q: Q, teamId: string): Promise<Map<string, string>> {
    const rows = await q.select({ workerId: teamMembers.workerId, name: teamMembers.displayName }).from(teamMembers).where(eq(teamMembers.teamId, teamId));
    return new Map(rows.map((r) => [r.workerId, r.name]));
  }

  async function projectOf(q: Q, teamId: string, projectId: string | null | undefined): Promise<string | null> {
    if (!projectId) return null;
    if (!/^[0-9a-f-]{36}$/i.test(projectId)) throw new DeskError("invalid", "projectId: no such project on this team");
    const [project] = await q.select().from(teamProjects).where(and(eq(teamProjects.id, projectId), eq(teamProjects.teamId, teamId)));
    if (!project) throw new DeskError("invalid", "projectId: no such project on this team");
    if (project.archivedAt) throw new DeskError("conflict", "that project is archived");
    return project.id;
  }

  async function assignee(q: Q, teamId: string, workerId: string) {
    const [row] = await q
      .select({ worker: workers })
      .from(teamMembers)
      .innerJoin(workers, eq(workers.id, teamMembers.workerId))
      .where(and(eq(teamMembers.teamId, teamId), eq(teamMembers.workerId, workerId)));
    if (!row) throw new DeskError("invalid", "assignee: not a member of this team");
    return row.worker;
  }

  /** Hands an open team task to a member: the `assign` transition, with every claim check. */
  async function assignOpen(task: Task, workerId: string, by: Caller) {
    return deps.mutate(task.id, by, { type: "assign", workerId }, {
      payload: { type: "assign", workerId, fulfiller: "person" },
      async check(tx, locked, at) {
        const [worker] = await tx.select().from(workers).where(eq(workers.id, workerId));
        if (!worker) throw new DeskError("invalid", "assignee: no such person");
        await deps.assertCanTake(tx, { ...locked, assigneeId: null }, worker, at, "assign");
      },
      patch: (locked, at) => deps.claimPatch(locked, workerId, at),
    });
  }

  return {
    /**
     * Runs right after a team task is screened open: if it was assigned, it goes straight to that
     * member. If they can't take it now (not verified yet, no payout account, left the team), it
     * stays open to the whole team and the trail says why.
     */
    async assignAfterScreening(task: Task): Promise<Task> {
      if (!task.teamId || !task.assigneeId || task.status !== "open") return task;
      try {
        return await assignOpen(task, task.assigneeId, { role: "system" });
      } catch (error) {
        if (!(error instanceof DeskError)) throw error;
        const reason = error.message;
        return db.transaction(async (tx) => {
          const at = now();
          const [locked] = await tx.select().from(tasks).where(eq(tasks.id, task.id)).for("update");
          if (!locked || locked.status !== "open") return locked!;
          const [updated] = await tx.update(tasks).set({ assigneeId: null, updatedAt: at }).where(eq(tasks.id, task.id)).returning();
          await appendEvent(tx, { taskId: task.id, type: "assign_skipped", actor: "system", payload: { workerId: task.assigneeId, reason }, at });
          return updated!;
        });
      }
    },

    /** Starts a team. The person must have signed in with PayPal: it's the account they pay from. */
    async createTeam(caller: Caller, input: { name: string; displayName: string }) {
      if (caller.role !== "worker") throw new DeskError("forbidden", "a person starts a team from their own account");
      const name = cleanName(input.name, "team name", TEAM_LIMITS.name);
      const displayName = cleanName(input.displayName, "your name on the team", TEAM_LIMITS.displayName);
      return db.transaction(async (tx) => {
        const [worker] = await tx.select().from(workers).where(eq(workers.id, caller.workerId)).for("update");
        if (!worker || worker.closedAt) throw new DeskError("not_found", "sign in again");
        if (worker.kind !== "person") throw new DeskError("forbidden", "teams are for people");
        if (!worker.paypalRef) throw new DeskError("forbidden", "log in with PayPal first: a team's tasks are paid from that PayPal account");
        const [owned] = await tx.select({ n: sql<number>`count(*)::int` }).from(teams).where(and(eq(teams.ownerId, worker.id), isNull(teams.closedAt)));
        if ((owned?.n ?? 0) >= TEAM_LIMITS.ownedTeams) throw new DeskError("limit", `you can own up to ${TEAM_LIMITS.ownedTeams} teams`);
        const at = now();
        const [team] = await tx.insert(teams).values({ name, ownerId: worker.id, createdAt: at, updatedAt: at }).returning();
        await tx.insert(teamMembers).values({ teamId: team!.id, workerId: worker.id, role: "owner", displayName, joinedAt: at });
        return team!;
      });
    },

    /** The teams the caller (or, for an agent, its owner) is on, with their role and head count. */
    async listTeams(caller: Caller) {
      const person = await personOf(db, caller, { writes: false });
      const rows = await db
        .select({
          id: teams.id,
          name: teams.name,
          role: teamMembers.role,
          closed: sql<boolean>`${teams.closedAt} is not null`,
          members: sql<number>`(select count(*)::int from ${teamMembers} m where m.team_id = ${teams.id})`,
          createdAt: teams.createdAt,
        })
        .from(teamMembers)
        .innerJoin(teams, eq(teams.id, teamMembers.teamId))
        .where(eq(teamMembers.workerId, person.workerId))
        .orderBy(asc(teams.createdAt));
      return rows;
    },

    /**
     * A team as its members see it: who's on it and whether each can be given work yet (verified,
     * with a PayPal email to be paid at), and its projects.
     */
    async getTeam(caller: Caller, teamId: string) {
      const me = await seat(db, caller, teamId);
      const [team] = await db.select().from(teams).where(eq(teams.id, teamId));
      const members = await db
        .select({
          workerId: teamMembers.workerId,
          name: teamMembers.displayName,
          role: teamMembers.role,
          joinedAt: teamMembers.joinedAt,
          verified: sql<boolean>`(${workers.paypalVerified} or ${workers.concordiumRef} is not null or ${workers.concordiumWalletRef} is not null or ${workers.testMode})`,
          canBePaid: sql<boolean>`${workers.paypalEmail} is not null`,
          invitedByWorker: teamInvites.createdBy,
          invitedByAgent: agents.name,
        })
        .from(teamMembers)
        .innerJoin(workers, eq(workers.id, teamMembers.workerId))
        .leftJoin(teamInvites, eq(teamInvites.id, teamMembers.invitedVia))
        .leftJoin(agents, eq(agents.id, teamInvites.agentId))
        .where(eq(teamMembers.teamId, teamId))
        .orderBy(sql`case ${teamMembers.role} when 'owner' then 0 when 'manager' then 1 else 2 end`, asc(teamMembers.joinedAt));
      const projects = await db
        .select({ id: teamProjects.id, name: teamProjects.name, archived: sql<boolean>`${teamProjects.archivedAt} is not null`, createdAt: teamProjects.createdAt })
        .from(teamProjects)
        .where(eq(teamProjects.teamId, teamId))
        .orderBy(asc(teamProjects.createdAt));
      return {
        id: team!.id,
        name: team!.name,
        closed: me.closed,
        you: { workerId: me.workerId, role: me.role },
        members: members.map(({ invitedByWorker, invitedByAgent, ...m }) => ({
          ...m,
          ready: m.verified && m.canBePaid,
          /** Who made the link they joined with: "<agent name> (agent)" or a person's name on the team. */
          invitedBy: invitedByWorker ? madeBy(invitedByAgent, members.find((x) => x.workerId === invitedByWorker)?.name ?? null) : null,
        })),
        projects,
      };
    },

    async renameTeam(caller: Caller, teamId: string, name: string) {
      const me = await seat(db, caller, teamId, { writes: true });
      if (me.role !== "owner") throw new DeskError("forbidden", "only the team's owner can rename it");
      const clean = cleanName(name, "team name", TEAM_LIMITS.name);
      await db.update(teams).set({ name: clean, updatedAt: now() }).where(eq(teams.id, teamId));
    },

    /**
     * A link to join the team. Shown once: only its hash is kept. The owner can invite managers;
     * managers invite members. The owner's agent can make member links too, for a team its owner
     * owns or manages, once the owner has switched on "may invite people" for it; its links count
     * against a daily limit and the team sees which agent made each one.
     */
    async createTeamInvite(caller: Caller, teamId: string, role: "member" | "manager" = "member") {
      if (role !== "member" && role !== "manager") throw new DeskError("invalid", "role: member or manager");
      return db.transaction(async (tx) => {
        const me = await inviter(tx, caller, teamId, { writes: true });
        if (role === "manager") {
          if (me.agent) throw new DeskError("forbidden", "an agent can invite members only; your owner invites managers on the website");
          if (me.seat.role !== "owner") throw new DeskError("forbidden", "only the team's owner can invite managers");
        }
        const at = now();
        if (me.agent) {
          // Locks the owner's row, so links made at once count against the limit one by one.
          await tx.select({ id: workers.id }).from(workers).where(eq(workers.id, me.seat.workerId)).for("update");
          const [made] = await tx
            .select({ n: sql<number>`count(*)::int` })
            .from(teamInvites)
            .where(and(eq(teamInvites.createdBy, me.seat.workerId), sql`${teamInvites.agentId} is not null`, gte(teamInvites.createdAt, new Date(at.getTime() - DAY))));
          if ((made?.n ?? 0) >= POLICY.agentTeamInvitesPerDay) {
            throw new DeskError("limit", `your owner's agents can make up to ${POLICY.agentTeamInvitesPerDay} team invite links a day; try again tomorrow`);
          }
        }
        const token = `bt_${randomBytes(24).toString("base64url")}`;
        const expiresAt = new Date(at.getTime() + TEAM_LIMITS.inviteDays * DAY);
        const [invite] = await tx
          .insert(teamInvites)
          .values({
            teamId,
            tokenHash: hashToken(token),
            role,
            createdBy: me.seat.workerId,
            agentId: me.agent?.id ?? null,
            maxUses: TEAM_LIMITS.inviteUses,
            expiresAt,
            createdAt: at,
          })
          .returning();
        return { id: invite!.id, token, role, expiresAt, maxUses: invite!.maxUses, teamName: me.teamName };
      });
    },

    /** Invites still usable, for the owner and managers (and their agent, if it may invite). The links themselves aren't kept. */
    async listTeamInvites(caller: Caller, teamId: string) {
      await inviter(db, caller, teamId, { writes: false });
      const at = now();
      const rows = await db
        .select({ invite: teamInvites, agentName: agents.name, byName: teamMembers.displayName })
        .from(teamInvites)
        .leftJoin(agents, eq(agents.id, teamInvites.agentId))
        .leftJoin(teamMembers, and(eq(teamMembers.teamId, teamInvites.teamId), eq(teamMembers.workerId, teamInvites.createdBy)))
        .where(and(eq(teamInvites.teamId, teamId), isNull(teamInvites.revokedAt)))
        .orderBy(desc(teamInvites.createdAt));
      return rows
        .filter(({ invite: i }) => i.expiresAt > at && i.uses < i.maxUses)
        .map(({ invite: i, agentName, byName }) => ({
          id: i.id,
          role: i.role,
          uses: i.uses,
          maxUses: i.maxUses,
          expiresAt: i.expiresAt,
          createdAt: i.createdAt,
          madeBy: madeBy(agentName, byName),
        }));
    },

    /** Withdraws a link. The owner and managers can withdraw any; an agent that may invite, member links only. */
    async revokeTeamInvite(caller: Caller, teamId: string, inviteId: string) {
      const me = await inviter(db, caller, teamId, { writes: true });
      if (!/^[0-9a-f-]{36}$/i.test(inviteId)) throw new DeskError("not_found", "invite not found");
      const [revoked] = await db
        .update(teamInvites)
        .set({ revokedAt: now(), revokedBy: me.seat.workerId, revokedByAgentId: me.agent?.id ?? null })
        .where(
          and(
            eq(teamInvites.id, inviteId),
            eq(teamInvites.teamId, teamId),
            isNull(teamInvites.revokedAt),
            ...(me.agent ? [eq(teamInvites.role, "member" as const)] : []),
          ),
        )
        .returning({ id: teamInvites.id });
      if (!revoked) throw new DeskError("not_found", "invite not found");
    },

    /**
     * Who invited whom, newest first: invite links made and withdrawn, who joined with which link,
     * and invitations sent to workers hired again. For the owner and managers.
     */
    async teamInviteHistory(caller: Caller, teamId: string, limit = 50) {
      await seat(db, caller, teamId, { manage: true });
      const who = await names(db, teamId);
      const links = await db
        .select({ invite: teamInvites, agentName: agents.name })
        .from(teamInvites)
        .leftJoin(agents, eq(agents.id, teamInvites.agentId))
        .where(eq(teamInvites.teamId, teamId))
        .orderBy(desc(teamInvites.createdAt))
        .limit(limit);
      const revokers = links.some((l) => l.invite.revokedByAgentId)
        ? new Map(
            (await db.select({ id: agents.id, name: agents.name }).from(agents).where(inArray(agents.id, links.flatMap((l) => (l.invite.revokedByAgentId ? [l.invite.revokedByAgentId] : [])))))
              .map((a) => [a.id, a.name]),
          )
        : new Map<string, string>();
      const joined = await db
        .select({ name: teamMembers.displayName, joinedAt: teamMembers.joinedAt, via: teamMembers.invitedVia })
        .from(teamMembers)
        .where(and(eq(teamMembers.teamId, teamId), sql`${teamMembers.invitedVia} is not null`));
      const hires = await db
        .select({ invite: hireInvites, agentName: agents.name })
        .from(hireInvites)
        .leftJoin(agents, eq(agents.id, hireInvites.agentId))
        .where(eq(hireInvites.teamId, teamId))
        .orderBy(desc(hireInvites.createdAt))
        .limit(limit);
      const byLink = new Map(links.map((l) => [l.invite.id, l]));

      type Entry = { at: Date; kind: "link_made" | "link_withdrawn" | "joined" | "hire_invited"; by: string; detail: string };
      const out: Entry[] = [];
      for (const { invite: i, agentName } of links) {
        const by = madeBy(agentName, who.get(i.createdBy) ?? null);
        out.push({ at: i.createdAt, kind: "link_made", by, detail: `a ${i.role} invite link` });
        if (i.revokedAt) {
          const revoker = i.revokedByAgentId ? madeBy(revokers.get(i.revokedByAgentId) ?? "an agent", null) : madeBy(null, i.revokedBy ? (who.get(i.revokedBy) ?? null) : null);
          out.push({ at: i.revokedAt, kind: "link_withdrawn", by: revoker, detail: `a ${i.role} invite link made by ${by}` });
        }
      }
      for (const j of joined) {
        const link = j.via ? byLink.get(j.via) : undefined;
        const by = link ? madeBy(link.agentName, who.get(link.invite.createdBy) ?? null) : "an invite link";
        out.push({ at: j.joinedAt, kind: "joined", by: j.name, detail: `with a link from ${by}` });
      }
      for (const { invite: h, agentName } of hires) {
        const name = who.get(h.workerId);
        out.push({
          at: h.createdAt,
          kind: "hire_invited",
          by: madeBy(agentName, who.get(h.invitedBy) ?? null),
          detail: `${name ?? "a worker they hired before"} (${h.status})`,
        });
      }
      return out.sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, limit);
    },

    /** What an invite link is for, before signing in: the team's name and the role. Nothing else. */
    async previewTeamInvite(token: string) {
      const [row] = await db
        .select({ invite: teamInvites, team: { name: teams.name, closedAt: teams.closedAt } })
        .from(teamInvites)
        .innerJoin(teams, eq(teams.id, teamInvites.teamId))
        .where(eq(teamInvites.tokenHash, hashToken(token)));
      if (!row) return null;
      const usable = !row.invite.revokedAt && !row.team.closedAt && row.invite.expiresAt > now() && row.invite.uses < row.invite.maxUses;
      return { teamId: row.invite.teamId, teamName: row.team.name, role: row.invite.role, usable };
    },

    /** Joins with an invite link. Signing in is the normal one; work is only assigned once verified. */
    async joinTeam(caller: Caller, token: string, displayName: string) {
      if (caller.role !== "worker") throw new DeskError("forbidden", "sign in to join a team");
      const name = cleanName(displayName, "your name on the team", TEAM_LIMITS.displayName);
      return db.transaction(async (tx) => {
        const [invite] = await tx.select().from(teamInvites).where(eq(teamInvites.tokenHash, hashToken(token))).for("update");
        const at = now();
        if (!invite || invite.revokedAt || invite.expiresAt <= at || invite.uses >= invite.maxUses) {
          throw new DeskError("not_found", "this invite link has expired or was withdrawn; ask for a new one");
        }
        const [team] = await tx.select().from(teams).where(eq(teams.id, invite.teamId)).for("update");
        if (!team || team.closedAt) throw new DeskError("conflict", "this team is closed");
        const [worker] = await tx.select().from(workers).where(eq(workers.id, caller.workerId));
        if (!worker || worker.closedAt) throw new DeskError("not_found", "sign in again");
        if (worker.kind !== "person") throw new DeskError("forbidden", "teams are for people");
        if (await isTeamMember(tx, team.id, worker.id)) return { teamId: team.id, joined: false };
        const [count] = await tx.select({ n: sql<number>`count(*)::int` }).from(teamMembers).where(eq(teamMembers.teamId, team.id));
        if ((count?.n ?? 0) >= TEAM_LIMITS.members) throw new DeskError("limit", `a team can have up to ${TEAM_LIMITS.members} people`);
        await tx.insert(teamMembers).values({ teamId: team.id, workerId: worker.id, role: invite.role === "owner" ? "member" : invite.role, displayName: name, joinedAt: at, invitedVia: invite.id });
        await tx.update(teamInvites).set({ uses: invite.uses + 1 }).where(eq(teamInvites.id, invite.id));
        return { teamId: team.id, joined: true };
      });
    },

    /** Leaves a team. Work already given to you stays yours to finish or hand back. The owner can't leave. */
    async leaveTeam(caller: Caller, teamId: string) {
      if (caller.role !== "worker") throw new DeskError("forbidden", "a person leaves a team themselves");
      const me = await seat(db, caller, teamId);
      if (me.role === "owner") throw new DeskError("forbidden", "the owner can't leave their own team");
      await db.delete(teamMembers).where(and(eq(teamMembers.teamId, teamId), eq(teamMembers.workerId, me.workerId)));
    },

    /**
     * Takes someone off the team. Managers remove members; the owner removes anyone else. Work
     * they hold stays theirs (they can still hand it in and be paid); a manager can take it back.
     */
    async removeTeamMember(caller: Caller, teamId: string, workerId: string) {
      if (caller.role !== "worker") throw new DeskError("forbidden", "only a person on the team can remove people");
      const me = await seat(db, caller, teamId, { writes: true, manage: true });
      if (workerId === me.workerId) throw new DeskError("invalid", "to leave the team yourself, use leave");
      return db.transaction(async (tx) => {
        const [them] = await tx
          .select()
          .from(teamMembers)
          .where(and(eq(teamMembers.teamId, teamId), eq(teamMembers.workerId, workerId)))
          .for("update");
        if (!them) throw new DeskError("not_found", "that person isn't on this team");
        if (them.role === "owner") throw new DeskError("forbidden", "the owner can't be removed");
        if (them.role === "manager" && me.role !== "owner") throw new DeskError("forbidden", "only the owner can remove a manager");
        await tx.delete(teamMembers).where(and(eq(teamMembers.teamId, teamId), eq(teamMembers.workerId, workerId)));
        // Assigned but not yet started (still in screening): nobody is holding it now.
        await tx
          .update(tasks)
          .set({ assigneeId: null, updatedAt: now() })
          .where(and(eq(tasks.teamId, teamId), eq(tasks.assigneeId, workerId), inArray(tasks.status, ["awaiting_funding", "posted"])));
      });
    },

    /** The owner makes a member a manager, or a manager a member. */
    async setTeamRole(caller: Caller, teamId: string, workerId: string, role: "manager" | "member") {
      if (caller.role !== "worker") throw new DeskError("forbidden", "only the team's owner can change roles");
      const me = await seat(db, caller, teamId, { writes: true });
      if (me.role !== "owner") throw new DeskError("forbidden", "only the team's owner can change roles");
      if (role !== "manager" && role !== "member") throw new DeskError("invalid", "role: manager or member");
      if (workerId === me.workerId) throw new DeskError("invalid", "the owner stays the owner");
      const [updated] = await db
        .update(teamMembers)
        .set({ role })
        .where(and(eq(teamMembers.teamId, teamId), eq(teamMembers.workerId, workerId)))
        .returning({ workerId: teamMembers.workerId });
      if (!updated) throw new DeskError("not_found", "that person isn't on this team");
    },

    /** Your own name on a team. */
    async setTeamDisplayName(caller: Caller, teamId: string, displayName: string) {
      const me = await seat(db, caller, teamId);
      if (caller.role !== "worker") throw new DeskError("forbidden", "a person sets their own name");
      const name = cleanName(displayName, "your name on the team", TEAM_LIMITS.displayName);
      await db.update(teamMembers).set({ displayName: name }).where(and(eq(teamMembers.teamId, teamId), eq(teamMembers.workerId, me.workerId)));
    },

    async createTeamProject(caller: Caller, teamId: string, name: string) {
      await seat(db, caller, teamId, { writes: true, manage: true });
      const clean = cleanName(name, "project name", { min: 2, max: 80 });
      const [count] = await db.select({ n: sql<number>`count(*)::int` }).from(teamProjects).where(eq(teamProjects.teamId, teamId));
      if ((count?.n ?? 0) >= TEAM_LIMITS.projects) throw new DeskError("limit", `a team can have up to ${TEAM_LIMITS.projects} projects`);
      const at = now();
      const [project] = await db.insert(teamProjects).values({ teamId, name: clean, createdAt: at, updatedAt: at }).returning();
      return { id: project!.id, name: project!.name };
    },

    async archiveTeamProject(caller: Caller, teamId: string, projectId: string, archived = true) {
      await seat(db, caller, teamId, { writes: true, manage: true });
      if (!/^[0-9a-f-]{36}$/i.test(projectId)) throw new DeskError("not_found", "project not found");
      const at = now();
      const [updated] = await db
        .update(teamProjects)
        .set({ archivedAt: archived ? at : null, updatedAt: at })
        .where(and(eq(teamProjects.id, projectId), eq(teamProjects.teamId, teamId)))
        .returning({ id: teamProjects.id });
      if (!updated) throw new DeskError("not_found", "project not found");
    },

    /**
     * Posts a private team task: post_task with the team, an optional project and an optional
     * assignee. The caller is a requester (an agent, or a person's own requester) whose owner is
     * the team's owner or a manager; the agent's own limits apply as for any task. It's funded with
     * fund_task like any other, screened, and once open goes straight to the assignee if there is one.
     */
    async postTeamTask(caller: Caller, teamId: string, input: unknown, options: { projectId?: string | null; assigneeId?: string | null } = {}) {
      if (caller.role !== "requester") throw new DeskError("forbidden", "post a team task as a requester (your agent, or your own account)");
      const me = await seat(db, caller, teamId, { writes: true, manage: true });
      const projectId = await projectOf(db, teamId, options.projectId);
      let assigneeId: string | null = null;
      if (options.assigneeId) {
        const worker = await assignee(db, teamId, options.assigneeId);
        if (worker.id === me.workerId) throw new DeskError("invalid", "assignee: you can't assign your own task to yourself");
        assigneeId = worker.id;
      }
      // Team work is for the team's own people: never open to AI workers.
      const body = input && typeof input === "object" ? { ...(input as Record<string, unknown>), fulfillers: "people" } : input;
      return deps.postTask(caller, body, { teamId, projectId, assigneeId });
    },

    /**
     * Gives a team task to a member, or to nobody (null). Before screening it only notes who gets
     * it; once open it goes to them at once (the `assign` transition, with every claim check); if
     * someone else holds it, it's taken back from them first. A result already handed in stays.
     */
    async assignTeamTask(caller: Caller, taskId: string, workerId: string | null) {
      const { task, seat: me } = await teamTask(db, caller, taskId, { writes: true, manage: true });
      if (workerId) {
        const worker = await assignee(db, task.teamId!, workerId);
        if (worker.id === task.claimedBy && task.status === "claimed") return task;
      }
      const by = requesterOf(task);
      const payload = { by: me.viaAgent ? { agentId: me.agentId } : { workerId: me.workerId } };
      switch (task.status) {
        case "awaiting_funding":
        case "posted":
          return db.transaction(async (tx) => {
            const at = now();
            const [locked] = await tx.select().from(tasks).where(eq(tasks.id, taskId)).for("update");
            if (!locked || (locked.status !== "awaiting_funding" && locked.status !== "posted")) throw new DeskError("conflict", "the task moved on; try again");
            const [updated] = await tx.update(tasks).set({ assigneeId: workerId, updatedAt: at }).where(eq(tasks.id, taskId)).returning();
            await appendEvent(tx, { taskId, type: "assignee_set", actor: "requester", payload: { workerId, ...payload }, at });
            return updated!;
          });
        case "open":
          return workerId ? assignOpen(task, workerId, by) : task;
        case "claimed": {
          const back = await deps.mutate(taskId, by, { type: "unassign" }, { payload: { type: "unassign", workerId: task.claimedBy, ...payload }, patch: () => deps.unclaim });
          return workerId ? assignOpen(back, workerId, by) : back;
        }
        default:
          throw new DeskError("conflict", task.status === "submitted" ? "the result is already in; it can't be reassigned now" : `a ${task.status} task can't be reassigned`);
      }
    },

    /** Files a team task under a project, or none. Not a state change, so not in the trail. */
    async setTeamTaskProject(caller: Caller, taskId: string, projectId: string | null) {
      const { task } = await teamTask(db, caller, taskId, { writes: true, manage: true });
      const project = await projectOf(db, task.teamId!, projectId);
      const [updated] = await db.update(tasks).set({ projectId: project, updatedAt: now() }).where(eq(tasks.id, taskId)).returning();
      return updated!;
    },

    /**
     * The team's board: every team task with its column, assignee, due date and pay, newest first.
     * Members see the whole board; filters narrow it to a project, a person or a column.
     */
    async teamBoard(caller: Caller, teamId: string, filter: { projectId?: string; assigneeId?: string; column?: BoardColumn; limit?: number } = {}) {
      await seat(db, caller, teamId);
      const limit = Math.min(Math.max(filter.limit ?? 200, 1), 500);
      const conditions = [eq(tasks.teamId, teamId)];
      if (filter.projectId) conditions.push(eq(tasks.projectId, filter.projectId));
      if (filter.assigneeId) conditions.push(eq(tasks.assigneeId, filter.assigneeId));
      const rows = await db
        .select({
          task: tasks,
          project: teamProjects.name,
          poster: agents.name,
          posterKind: agents.kind,
          comments: sql<number>`(select count(*)::int from ${taskComments} c where c.task_id = ${tasks.id})`,
        })
        .from(tasks)
        .innerJoin(agents, eq(agents.id, tasks.agentId))
        .leftJoin(teamProjects, eq(teamProjects.id, tasks.projectId))
        .where(and(...conditions))
        .orderBy(desc(tasks.createdAt))
        .limit(limit);
      const who = await names(db, teamId);
      const items = rows.map(({ task, project, poster, posterKind, comments }) => ({
        id: task.id,
        description: task.description,
        status: task.status,
        column: boardColumn(task.status),
        projectId: task.projectId,
        project,
        assignee: task.assigneeId ? { workerId: task.assigneeId, name: who.get(task.assigneeId) ?? "Former member" } : null,
        /** Due date: the task's deadline. */
        deadline: task.deadline,
        /** What the worker is paid, in cents. */
        pay: task.budget,
        resultFormat: task.resultFormat,
        /** The poster reviews this one themselves, and it's waiting for them. */
        awaitingYourReview: task.status === "submitted" && task.reviewMode === "requester" && !task.needsHuman,
        postedBy: posterKind === "personal" ? "person" : poster,
        comments,
        updatedAt: task.updatedAt,
      }));
      return filter.column ? items.filter((i) => i.column === filter.column) : items;
    },

    /** One team task for its team: the task, its comments and its history from the hashed trail. */
    async teamTaskDetail(caller: Caller, taskId: string) {
      const { task } = await teamTask(db, caller, taskId);
      const who = await names(db, task.teamId!);
      const [project] = task.projectId ? await db.select({ name: teamProjects.name }).from(teamProjects).where(eq(teamProjects.id, task.projectId)) : [];
      return {
        task: {
          ...task,
          column: boardColumn(task.status),
          project: project?.name ?? null,
          assignee: task.assigneeId ? { workerId: task.assigneeId, name: who.get(task.assigneeId) ?? "Former member" } : null,
        },
        comments: await this.listTaskComments(caller, taskId),
        activity: await this.teamTaskActivity(caller, taskId),
      };
    },

    /**
     * What happened to a team task, in order, from its hashed trail: each event's type, who
     * (system, requester, reviewer, or the team member by name) and when, with its hash.
     */
    async teamTaskActivity(caller: Caller, taskId: string) {
      const { task } = await teamTask(db, caller, taskId);
      const who = await names(db, task.teamId!);
      const events = await db.select().from(taskEvents).where(eq(taskEvents.taskId, taskId)).orderBy(asc(taskEvents.id));
      let holder: string | null = null;
      return events.map((e) => {
        const payload = (e.payload ?? {}) as { workerId?: string | null; ruleIds?: string[] };
        let person: string | null = null;
        if (e.type === "claim" || e.type === "assign") holder = payload.workerId ?? null;
        if (e.type === "assignee_set" || e.type === "assign_skipped") person = payload.workerId ?? null;
        else if (["claim", "assign", "submit", "release", "unassign", "claim_expired", "dispute"].includes(e.type)) person = holder;
        if (e.type === "release" || e.type === "unassign" || e.type === "claim_expired") holder = null;
        return {
          type: e.type,
          actor: e.actor,
          member: person ? (who.get(person) ?? "Former member") : null,
          ruleIds: payload.ruleIds ?? null,
          at: e.createdAt,
          hash: e.hash,
        };
      });
    },

    /** Comments on a team task, oldest first. Any member, or an agent acting for one, can comment. */
    async addTaskComment(caller: Caller, taskId: string, body: string) {
      const { task, seat: me } = await teamTask(db, caller, taskId, { writes: true });
      const text = body.trim();
      if (text.length < TEAM_LIMITS.comment.min || text.length > TEAM_LIMITS.comment.max) {
        throw new DeskError("invalid", `comment: ${TEAM_LIMITS.comment.min} to ${TEAM_LIMITS.comment.max} characters`);
      }
      const [comment] = await db
        .insert(taskComments)
        .values({ taskId: task.id, authorWorkerId: me.viaAgent ? null : me.workerId, authorAgentId: me.viaAgent ? me.agentId : null, body: text, createdAt: now() })
        .returning();
      return { id: comment!.id, body: comment!.body, at: comment!.createdAt };
    },

    async listTaskComments(caller: Caller, taskId: string) {
      const { task } = await teamTask(db, caller, taskId);
      const who = await names(db, task.teamId!);
      const rows = await db
        .select({ comment: taskComments, agentName: agents.name })
        .from(taskComments)
        .leftJoin(agents, eq(agents.id, taskComments.authorAgentId))
        .where(eq(taskComments.taskId, taskId))
        .orderBy(asc(taskComments.createdAt), asc(taskComments.id));
      return rows.map(({ comment, agentName }) => ({
        id: comment.id,
        body: comment.body,
        at: comment.createdAt,
        author: comment.authorWorkerId
          ? { kind: "person" as const, workerId: comment.authorWorkerId, name: who.get(comment.authorWorkerId) ?? "Former member" }
          : { kind: "agent" as const, name: agentName ?? "An agent" },
      }));
    },

    /**
     * Each member's team work and earnings: how many of the team's tasks they hold in each
     * column, and what they've been paid for them (settled) or are being paid (pending). The
     * owner and managers see everyone; a member sees their own row.
     */
    async teamMemberSummary(caller: Caller, teamId: string) {
      const me = await seat(db, caller, teamId);
      const members = await db.select().from(teamMembers).where(eq(teamMembers.teamId, teamId));
      const visible = MANAGES.includes(me.role) ? members : members.filter((m) => m.workerId === me.workerId);
      const ids = visible.map((m) => m.workerId);
      if (ids.length === 0) return [];
      const work = await db
        .select({ workerId: tasks.claimedBy, status: tasks.status, n: sql<number>`count(*)::int` })
        .from(tasks)
        .where(and(eq(tasks.teamId, teamId), inArray(tasks.claimedBy, ids)))
        .groupBy(tasks.claimedBy, tasks.status);
      const paid = await db
        .select({ party: ledgerEntries.party, status: ledgerEntries.status, total: sql<number>`coalesce(sum(${ledgerEntries.amount}), 0)::int` })
        .from(ledgerEntries)
        .innerJoin(tasks, eq(tasks.id, ledgerEntries.taskId))
        .where(and(eq(tasks.teamId, teamId), eq(ledgerEntries.toAccount, "worker"), inArray(ledgerEntries.party, ids)))
        .groupBy(ledgerEntries.party, ledgerEntries.status);
      return visible.map((m) => {
        const columns: Record<BoardColumn, number> = { todo: 0, in_progress: 0, in_review: 0, done: 0, closed: 0 };
        for (const w of work) if (w.workerId === m.workerId) columns[boardColumn(w.status)] += w.n;
        const mine = paid.filter((p) => p.party === m.workerId);
        return {
          workerId: m.workerId,
          name: m.displayName,
          role: m.role,
          tasks: columns,
          /** Cents paid out for the team's tasks. */
          earned: mine.filter((p) => p.status === "settled").reduce((s, p) => s + p.total, 0),
          /** Cents on their way (written, transfer not confirmed yet). */
          paying: mine.filter((p) => p.status === "pending").reduce((s, p) => s + p.total, 0),
        };
      });
    },

    /** The team's tasks a member holds or is lined up for, for "My work". */
    async myTeamWork(caller: Caller) {
      if (caller.role !== "worker") throw new DeskError("forbidden", "a person's own work");
      return db
        .select({ task: tasks, team: teams.name })
        .from(tasks)
        .innerJoin(teams, eq(teams.id, tasks.teamId))
        .where(and(eq(tasks.assigneeId, caller.workerId), inArray(tasks.status, ["awaiting_funding", "posted", "open", "claimed"])))
        .orderBy(asc(tasks.deadline));
    },
  };
}
