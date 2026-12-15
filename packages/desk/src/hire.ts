import { createHash } from "node:crypto";

import { isRemoteTask, POLICY, type TaskEvent } from "@boreal/core";
import {
  agents,
  and,
  asc,
  type Database,
  desc,
  eq,
  gt,
  gte,
  hireInvites,
  inArray,
  isNull,
  or,
  outbox,
  owners,
  pushSubscriptions,
  sql,
  type Task,
  tasks,
  teamMembers,
  teams,
  type Transaction,
  workers,
} from "@boreal/db";

import type { PushSender } from "./alerts";
import { workAlertOn } from "./work-alerts";
import type { Caller } from "./desk";
import { DeskError } from "./errors";
import { TEAM_LIMITS } from "./teams";
import { trackRecordCommands } from "./track-record";

// Worker profiles built from proof, and hiring a proven worker again.
//
// A profile is opt-in and shows only what the desk can prove from public tasks: counts from the
// hashed trail, the kinds of work, coarse areas the tasks already named, how the person verified,
// and each passed task with a link to its accountability record. Nothing personal: no PayPal
// email or profile, no person code, no team or private task, no comment. Test tasks are left out.
//
// Hire again: a poster invites a worker who passed their task (or who shows a public profile)
// into one of their teams, or posts a private task offered to that one worker. An offer is an
// ordinary task (quoted, funded, screened, reviewed, settled) that only they see; they accept it
// with a claim or decline it, and a decline or a lapsed claim releases the money in full. A worker
// can switch invitations off, and each poster has a daily limit.

export const HIRE_LIMITS = {
  /** Invitations and offers one person (with their agents) can send in a day. */
  perDay: POLICY.hireInvitesPerDay,
  /** How long a team invitation stays open. */
  inviteDays: 14,
  /** Passed tasks listed on a profile. */
  listed: 50,
  /** How long the worker has to accept an offered task once it opens to them (never past its deadline). */
  answerMs: 48 * 60 * 60 * 1000,
} as const;

const DAY = 24 * 60 * 60 * 1000;

/**
 * A worker's profile handle: short, stable, derived from the pseudonym by a one-way hash, so it
 * never shows the pseudonym (or any identity behind it).
 */
export function profileHandle(pseudonym: string): string {
  const digest = createHash("sha256").update(`boreal.work profile:${pseudonym}`).digest();
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  let out = "";
  for (let i = 0; i < 10; i++) out += alphabet[digest[i]! % alphabet.length];
  return out;
}

/**
 * The area a task named, coarse: the last two parts of its place's label that carry no digits (a
 * town and a region, say), and only when the label had a street or landmark before them. Never
 * the point, never the street.
 */
export function coarseArea(label: string | null | undefined): string | null {
  if (!label) return null;
  const parts = label
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length < 3) return null;
  const named = parts.slice(1).filter((p) => !/\d/.test(p));
  if (named.length === 0) return null;
  return named.slice(-2).join(", ");
}

/** What a public profile shows. */
export interface PublicProfile {
  handle: string;
  proof: "concordium_id" | "paypal" | "concordium_account" | null;
  /** The month they joined. */
  since: string;
  passed: number;
  /** Different people and businesses (owners of the posting agents) whose public tasks they passed. */
  helped: number;
  failed: number;
  /** Passed out of judged, in whole percent; null before any verdict. */
  passRate: number | null;
  lapsed: number;
  overturnedAgainst: number;
  overturnedFor: number;
  kinds: { remote: number; inPerson: number };
  areas: string[];
  /** Attributes they proved for public tasks that needed them, as the tasks asked. */
  attributes: { attribute: string; value?: string }[];
  tasks: { id: string; description: string; kind: "remote" | "in_person"; area: string | null; passedAt: Date }[];
  /** Whether posters may invite them back. */
  hireInvites: boolean;
}

export interface HireDeps {
  postTask: (caller: Caller, input: unknown, team?: undefined, offer?: { workerId: string }) => Promise<{ task: Task; quote: unknown }>;
  mutate: (taskId: string, caller: Caller, event: TaskEvent, options?: { patch?: (task: Task, at: Date) => Partial<typeof tasks.$inferInsert> }) => Promise<Task>;
  unclaim: Partial<typeof tasks.$inferInsert>;
}

/** Public tasks only: not a team's, not offered to one person, not a test. */
const publicTask = () => and(isNull(tasks.teamId), isNull(tasks.offeredTo), eq(tasks.test, false));

type Q = Database | Transaction;

/** Queues a push to a worker about an invitation or an offer, if they have alerts on. */
export async function queueHirePush(tx: Transaction, workerId: string, hire: { invite: string } | { offer: string }, at: Date): Promise<void> {
  const [sub] = await tx.select({ id: pushSubscriptions.id }).from(pushSubscriptions).where(eq(pushSubscriptions.workerId, workerId)).limit(1);
  if (!sub || !(await workAlertOn(tx, workerId, "hire"))) return;
  await tx.insert(outbox).values({ kind: "push", payload: { hire: { workerId, ...hire } }, nextAttemptAt: at, createdAt: at });
}

/**
 * A `push` outbox row for hire again: one notification to each browser the worker has alerts on.
 * Says only that someone wants them back, never who or for what; skipped once it's no longer open.
 */
export async function sendHirePush(db: Database, sender: PushSender, hire: { workerId: string; invite?: string; offer?: string }, at: Date): Promise<number> {
  let message: { title: string; body: string; url: string } | null = null;
  if (hire.invite) {
    const [invite] = await db.select().from(hireInvites).where(eq(hireInvites.id, hire.invite));
    if (invite?.status === "pending" && invite.expiresAt > at) {
      message = { title: "Invited to a team", body: "A poster you worked for wants you on their team. Accept or decline on My account.", url: "/me?tab=team" };
    }
  } else if (hire.offer) {
    const [task] = await db.select().from(tasks).where(eq(tasks.id, hire.offer));
    if (task?.status === "open" && task.offeredTo === hire.workerId && task.deadline > at) {
      message = { title: `A task offered to you: $${(task.budget / 100).toFixed(2)}`, body: "The pay is held already. Accept or decline it.", url: `/tasks/${task.id}` };
    }
  }
  if (!message) return 0;
  const subs = await db.select().from(pushSubscriptions).where(eq(pushSubscriptions.workerId, hire.workerId));
  let sent = 0;
  for (const sub of subs) {
    const result = await sender.send(
      { endpoint: sub.endpoint, p256dh: sub.p256dh, auth: sub.auth },
      JSON.stringify({ ...message, manageUrl: "/alerts", tag: "boreal-hire" }),
      { ttlSeconds: 24 * 3_600 },
    );
    if (result === "gone") await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, sub.id));
    else sent++;
  }
  return sent;
}

export function hireCommands(db: Database, now: () => Date, deps: HireDeps) {
  const record = trackRecordCommands(db);

  /** The person behind a caller who hires: themselves on the website, or an agent's owner. */
  async function hirer(q: Q, caller: Caller): Promise<{ workerId: string; pseudonym: string; agentId: string | null }> {
    if (caller.role === "worker") {
      const [w] = await q.select().from(workers).where(eq(workers.id, caller.workerId));
      if (!w || w.closedAt) throw new DeskError("not_found", "sign in again");
      return { workerId: w.id, pseudonym: w.pseudonym, agentId: null };
    }
    if (caller.role === "requester") {
      const [row] = await q
        .select({ agent: agents, worker: workers })
        .from(agents)
        .innerJoin(owners, eq(owners.id, agents.ownerId))
        .innerJoin(workers, and(eq(workers.pseudonym, owners.verifiedRef), isNull(workers.closedAt)))
        .where(eq(agents.id, caller.agentId));
      if (!row) throw new DeskError("not_found", "your owner has no boreal.work account to hire for");
      if (row.agent.status !== "active") throw new DeskError("forbidden", "agent is frozen");
      if (row.agent.pausedAt) throw new DeskError("forbidden", "your owner has paused you; they can resume you on My account");
      return { workerId: row.worker.id, pseudonym: row.worker.pseudonym, agentId: row.agent.id };
    }
    throw new DeskError("forbidden", `${caller.role} can't hire`);
  }

  /**
   * Who a hire is for: the worker who passed one of the hirer's tasks, or the person behind a
   * public profile. Refused when they've switched invitations off, closed their account, or are
   * the hirer.
   */
  async function target(q: Q, by: { workerId: string; pseudonym: string }, to: { taskId?: string; handle?: string }) {
    let worker: typeof workers.$inferSelect | undefined;
    let fromTaskId: string | null = null;
    if (to.taskId) {
      if (!/^[0-9a-f-]{36}$/i.test(to.taskId)) throw new DeskError("not_found", "task not found");
      const [row] = await q
        .select({ task: tasks, ownerRef: owners.verifiedRef })
        .from(tasks)
        .innerJoin(agents, eq(agents.id, tasks.agentId))
        .innerJoin(owners, eq(owners.id, agents.ownerId))
        .where(eq(tasks.id, to.taskId));
      if (!row || row.ownerRef !== by.pseudonym) throw new DeskError("not_found", "task not found");
      if (row.task.status !== "final_pass" || !row.task.claimedBy) throw new DeskError("conflict", "you can hire someone again once their task has passed");
      if (row.task.test) throw new DeskError("forbidden", "test tasks don't lead to hiring");
      [worker] = await q.select().from(workers).where(eq(workers.id, row.task.claimedBy));
      fromTaskId = row.task.id;
    } else if (to.handle) {
      [worker] = await q.select().from(workers).where(and(eq(workers.profileHandle, to.handle.trim().toLowerCase()), eq(workers.publicProfile, true)));
      if (!worker) throw new DeskError("not_found", "no public profile with that handle");
    } else {
      throw new DeskError("invalid", "name the worker: a passed task of yours (taskId) or a public profile (handle)");
    }
    if (!worker || worker.closedAt || worker.kind !== "person" || worker.testMode) throw new DeskError("not_found", "that person can't be hired here any more");
    if (worker.id === by.workerId) throw new DeskError("invalid", "you can't hire yourself");
    if (!worker.hireInvites) throw new DeskError("forbidden", "this person isn't taking invitations right now");
    return { worker, fromTaskId };
  }

  /** Invitations and offers this person sent in the last day, against the limit. */
  async function checkRate(q: Q, by: { workerId: string; pseudonym: string }, at: Date) {
    const since = new Date(at.getTime() - DAY);
    const [invites] = await q
      .select({ n: sql<number>`count(*)::int` })
      .from(hireInvites)
      .where(and(eq(hireInvites.invitedBy, by.workerId), gte(hireInvites.createdAt, since)));
    const [offers] = await q
      .select({ n: sql<number>`count(*)::int` })
      .from(tasks)
      .innerJoin(agents, eq(agents.id, tasks.agentId))
      .innerJoin(owners, eq(owners.id, agents.ownerId))
      .where(and(eq(owners.verifiedRef, by.pseudonym), sql`${tasks.offeredTo} is not null`, gte(tasks.createdAt, since)));
    if ((invites?.n ?? 0) + (offers?.n ?? 0) >= HIRE_LIMITS.perDay) {
      throw new DeskError("limit", `you can send up to ${HIRE_LIMITS.perDay} invitations and offers a day; try again tomorrow`);
    }
  }

  return {
    /** Profile and invitation settings, for My account. */
    async profileSettings(workerId: string) {
      const [w] = await db
        .select({ publicProfile: workers.publicProfile, handle: workers.profileHandle, hireInvites: workers.hireInvites })
        .from(workers)
        .where(eq(workers.id, workerId));
      if (!w) throw new DeskError("not_found", "sign in again");
      return { publicProfile: w.publicProfile, handle: w.publicProfile ? w.handle : null, hireInvites: w.hireInvites };
    },

    /** Turns the public profile on or off, and invitations back on or off. */
    async setProfileSettings(workerId: string, settings: { publicProfile?: boolean; hireInvites?: boolean }) {
      return db.transaction(async (tx) => {
        const [w] = await tx.select().from(workers).where(eq(workers.id, workerId)).for("update");
        if (!w || w.closedAt) throw new DeskError("not_found", "sign in again");
        if (settings.publicProfile && (w.kind !== "person" || w.testMode)) {
          throw new DeskError("forbidden", w.testMode ? "test accounts don't get a public profile" : "public profiles are for people");
        }
        const patch: Partial<typeof workers.$inferInsert> = { updatedAt: now() };
        if (settings.publicProfile !== undefined) {
          patch.publicProfile = settings.publicProfile;
          if (settings.publicProfile && !w.profileHandle) patch.profileHandle = profileHandle(w.pseudonym);
        }
        if (settings.hireInvites !== undefined) patch.hireInvites = settings.hireInvites;
        const [updated] = await tx.update(workers).set(patch).where(eq(workers.id, workerId)).returning();
        return { publicProfile: updated!.publicProfile, handle: updated!.publicProfile ? updated!.profileHandle : null, hireInvites: updated!.hireInvites };
      });
    },

    /** A worker's handle if their profile is public, else null: for linking to it. */
    async publicHandleOf(workerId: string | null | undefined): Promise<string | null> {
      if (!workerId) return null;
      const [w] = await db.select({ handle: workers.profileHandle, on: workers.publicProfile, closedAt: workers.closedAt }).from(workers).where(eq(workers.id, workerId));
      return w?.on && !w.closedAt ? w.handle : null;
    },

    /** A public profile, or null when there's none (unknown, switched off, closed, a test account). */
    async publicProfile(handle: string): Promise<PublicProfile | null> {
      const clean = handle.trim().toLowerCase();
      if (!/^[a-z0-9]{10}$/.test(clean)) return null;
      const [w] = await db.select().from(workers).where(and(eq(workers.profileHandle, clean), eq(workers.publicProfile, true)));
      if (!w || w.closedAt || w.testMode || w.kind !== "person") return null;
      const counts = await record.workerTrackRecord(w.id, { publicOnly: true });
      if (!counts) return null;
      const passed = await db
        .select({ id: tasks.id, description: tasks.description, kind: tasks.kind, place: tasks.place, requiredAttributes: tasks.requiredAttributes, at: tasks.updatedAt })
        .from(tasks)
        .where(and(eq(tasks.claimedBy, w.id), eq(tasks.status, "final_pass"), publicTask()))
        .orderBy(desc(tasks.updatedAt));
      // Who they helped: one count per owner behind the posting agents, so a business with several agents counts once.
      const [helpedRow] = await db
        .select({ n: sql<number>`count(distinct ${agents.ownerId})::int` })
        .from(tasks)
        .innerJoin(agents, eq(agents.id, tasks.agentId))
        .where(and(eq(tasks.claimedBy, w.id), eq(tasks.status, "final_pass"), publicTask()));
      const areas = new Set<string>();
      const attributes = new Map<string, { attribute: string; value?: string }>();
      let remote = 0;
      for (const t of passed) {
        if (isRemoteTask(t)) remote++;
        const area = coarseArea(t.place?.label);
        if (area) areas.add(area);
        for (const a of t.requiredAttributes) attributes.set(`${a.attribute}=${a.value ?? ""}`, a.value === undefined ? { attribute: a.attribute } : { attribute: a.attribute, value: a.value });
      }
      const judged = counts.passed + counts.failed;
      return {
        handle: clean,
        proof: counts.proof === "tester" ? null : counts.proof,
        since: w.createdAt.toISOString().slice(0, 7),
        passed: counts.passed,
        helped: helpedRow?.n ?? 0,
        failed: counts.failed,
        passRate: judged ? Math.round((counts.passed / judged) * 100) : null,
        lapsed: counts.lapsed,
        overturnedAgainst: counts.overturnedAgainst,
        overturnedFor: counts.overturnedFor,
        kinds: { remote, inPerson: passed.length - remote },
        areas: [...areas].sort(),
        attributes: [...attributes.values()],
        tasks: passed.slice(0, HIRE_LIMITS.listed).map((t) => ({
          id: t.id,
          description: t.description.length > 140 ? `${t.description.slice(0, 137)}…` : t.description,
          kind: t.kind,
          area: coarseArea(t.place?.label),
          passedAt: t.at,
        })),
        hireInvites: w.hireInvites,
      };
    },

    /**
     * Whether the caller can hire this worker again, and where: the teams they run. For the
     * buttons on a passed task and a profile; refusals say why.
     */
    async hireOptions(caller: Caller, to: { taskId?: string; handle?: string }) {
      const by = await hirer(db, caller);
      try {
        await target(db, by, to);
      } catch (error) {
        if (error instanceof DeskError) return { canHire: false as const, reason: error.message, teams: [] };
        throw error;
      }
      const rows = await db
        .select({ id: teams.id, name: teams.name })
        .from(teamMembers)
        .innerJoin(teams, eq(teams.id, teamMembers.teamId))
        .where(and(eq(teamMembers.workerId, by.workerId), inArray(teamMembers.role, ["owner", "manager"]), isNull(teams.closedAt)))
        .orderBy(asc(teams.createdAt));
      return { canHire: true as const, reason: null, teams: rows };
    },

    /**
     * Invites a worker into one of the caller's teams (they own or manage it). The worker accepts
     * or declines on My account; an open invitation to the same team is returned as it is.
     */
    async inviteToTeam(caller: Caller, teamId: string, to: { taskId?: string; handle?: string }) {
      if (!/^[0-9a-f-]{36}$/i.test(teamId)) throw new DeskError("not_found", "team not found");
      return db.transaction(async (tx) => {
        const at = now();
        const by = await hirer(tx, caller);
        const [seat] = await tx
          .select({ role: teamMembers.role, closedAt: teams.closedAt, name: teams.name })
          .from(teamMembers)
          .innerJoin(teams, eq(teams.id, teamMembers.teamId))
          .where(and(eq(teamMembers.teamId, teamId), eq(teamMembers.workerId, by.workerId)));
        if (!seat) throw new DeskError("not_found", "team not found");
        if (seat.closedAt) throw new DeskError("conflict", "this team is closed");
        if (seat.role === "member") throw new DeskError("forbidden", "only the team's owner or a manager can invite people");
        // Locks the hirer's row, so two invitations at once count against the limit one by one.
        await tx.select({ id: workers.id }).from(workers).where(eq(workers.id, by.workerId)).for("update");
        const { worker, fromTaskId } = await target(tx, by, to);
        const [member] = await tx.select({ role: teamMembers.role }).from(teamMembers).where(and(eq(teamMembers.teamId, teamId), eq(teamMembers.workerId, worker.id)));
        if (member) throw new DeskError("conflict", "they're on this team already");
        const [open] = await tx
          .select()
          .from(hireInvites)
          .where(and(eq(hireInvites.teamId, teamId), eq(hireInvites.workerId, worker.id), eq(hireInvites.status, "pending")))
          .for("update");
        if (open && open.expiresAt > at) return { id: open.id, status: open.status, expiresAt: open.expiresAt, team: seat.name, created: false };
        if (open) await tx.update(hireInvites).set({ status: "expired", decidedAt: at }).where(eq(hireInvites.id, open.id));
        await checkRate(tx, by, at);
        const [invite] = await tx
          .insert(hireInvites)
          .values({ teamId, workerId: worker.id, invitedBy: by.workerId, agentId: by.agentId, fromTaskId, expiresAt: new Date(at.getTime() + HIRE_LIMITS.inviteDays * DAY), createdAt: at })
          .returning();
        await queueHirePush(tx, worker.id, { invite: invite!.id }, at);
        return { id: invite!.id, status: invite!.status, expiresAt: invite!.expiresAt, team: seat.name, created: true };
      });
    },

    /** The caller's open invitations to teams, for My account's Team tab. Only the team's name and the task it came from. */
    async myHireInvites(caller: Caller) {
      if (caller.role !== "worker") throw new DeskError("forbidden", "a person's own invitations");
      const rows = await db
        .select({ invite: hireInvites, team: teams.name, task: { id: tasks.id, description: tasks.description } })
        .from(hireInvites)
        .innerJoin(teams, eq(teams.id, hireInvites.teamId))
        .leftJoin(tasks, eq(tasks.id, hireInvites.fromTaskId))
        .where(and(eq(hireInvites.workerId, caller.workerId), eq(hireInvites.status, "pending"), gt(hireInvites.expiresAt, now()), isNull(teams.closedAt)))
        .orderBy(desc(hireInvites.createdAt));
      return rows.map((r) => ({ id: r.invite.id, team: r.team, fromTask: r.task?.id ? r.task : null, expiresAt: r.invite.expiresAt, createdAt: r.invite.createdAt }));
    },

    /** Accepts (joining as a member, under the name given) or declines a team invitation. */
    async answerHireInvite(caller: Caller, inviteId: string, answer: { accept: true; displayName: string } | { accept: false }) {
      if (caller.role !== "worker") throw new DeskError("forbidden", "a person answers their own invitations");
      if (!/^[0-9a-f-]{36}$/i.test(inviteId)) throw new DeskError("not_found", "invitation not found");
      const name = answer.accept ? answer.displayName.replace(/\s+/g, " ").trim() : "";
      if (answer.accept && (name.length < TEAM_LIMITS.displayName.min || name.length > TEAM_LIMITS.displayName.max)) {
        throw new DeskError("invalid", `your name on the team: ${TEAM_LIMITS.displayName.min} to ${TEAM_LIMITS.displayName.max} characters`);
      }
      return db.transaction(async (tx) => {
        const at = now();
        const [invite] = await tx.select().from(hireInvites).where(eq(hireInvites.id, inviteId)).for("update");
        if (!invite || invite.workerId !== caller.workerId) throw new DeskError("not_found", "invitation not found");
        if (invite.status !== "pending") throw new DeskError("conflict", `this invitation was ${invite.status} already`);
        if (invite.expiresAt <= at) throw new DeskError("conflict", "this invitation has expired");
        if (!answer.accept) {
          await tx.update(hireInvites).set({ status: "declined", decidedAt: at }).where(eq(hireInvites.id, inviteId));
          return { teamId: invite.teamId, status: "declined" as const };
        }
        const [team] = await tx.select().from(teams).where(eq(teams.id, invite.teamId)).for("update");
        if (!team || team.closedAt) throw new DeskError("conflict", "this team is closed");
        const [count] = await tx.select({ n: sql<number>`count(*)::int` }).from(teamMembers).where(eq(teamMembers.teamId, team.id));
        if ((count?.n ?? 0) >= TEAM_LIMITS.members) throw new DeskError("limit", `a team can have up to ${TEAM_LIMITS.members} people`);
        const [already] = await tx.select({ role: teamMembers.role }).from(teamMembers).where(and(eq(teamMembers.teamId, team.id), eq(teamMembers.workerId, caller.workerId)));
        if (!already) await tx.insert(teamMembers).values({ teamId: team.id, workerId: caller.workerId, role: "member", displayName: name, joinedAt: at });
        await tx.update(hireInvites).set({ status: "accepted", decidedAt: at }).where(eq(hireInvites.id, inviteId));
        return { teamId: team.id, status: "accepted" as const };
      });
    },

    /**
     * Posts a private task offered to one worker: post_task's input and checks, then funded and
     * screened like any task. Once open only they see it; claim_task accepts it, decline_offer
     * turns it down. People only, never AI workers.
     */
    async offerTask(caller: Caller, to: { taskId?: string; handle?: string }, input: unknown) {
      if (caller.role !== "requester") throw new DeskError("forbidden", "offer a task as a requester (your agent, or your own account)");
      const { workerId } = await db.transaction(async (tx) => {
        const by = await hirer(tx, caller);
        await tx.select({ id: workers.id }).from(workers).where(eq(workers.id, by.workerId)).for("update");
        const { worker } = await target(tx, by, to);
        await checkRate(tx, by, now());
        return { workerId: worker.id };
      });
      const body = input && typeof input === "object" ? { ...(input as Record<string, unknown>), fulfillers: "people" } : input;
      return deps.postTask(caller, body, undefined, { workerId });
    },

    /** Tasks offered to the caller and paid for, waiting for their answer, soonest due first. */
    async myOffers(caller: Caller) {
      if (caller.role !== "worker") throw new DeskError("forbidden", "a person's own offers");
      return db
        .select()
        .from(tasks)
        .where(
          and(
            eq(tasks.offeredTo, caller.workerId),
            inArray(tasks.status, ["posted", "open"]),
            gt(tasks.deadline, now()),
            or(isNull(tasks.offerAnswerBy), gt(tasks.offerAnswerBy, now())),
          ),
        )
        .orderBy(asc(tasks.deadline));
    },

    /** Turns down a task offered to you, before or after accepting it: it closes, and its money is released in full. */
    async declineOffer(caller: Caller, taskId: string) {
      if (caller.role !== "worker") throw new DeskError("forbidden", "only the person it was offered to can decline it");
      return deps.mutate(taskId, caller, { type: "decline_offer" }, { patch: () => deps.unclaim });
    },

  };
}
