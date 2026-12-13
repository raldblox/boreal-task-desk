import "server-only";

import { postTaskInput, quoteFees } from "@boreal/core";
import { type Caller, taskTotal } from "@boreal/desk";
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

import { SITE } from "@/content/agent-guide";

import { getDesk } from "./desk";

// Team tools: an owner's agent manages the owner's own people on boreal.work. Each is a thin
// wrapper over the desk's team commands, so MCP, A2A (which runs these same handlers) and REST
// (/api/v1/teams) behave alike. The agent acts with its owner's role on the team. It can hand out
// member invite links only once its owner has switched on "may invite people" for it; removing
// people and changing roles stay with people on the website.

type Tool = <A>(run: (caller: Caller, args: A) => Promise<unknown>, options?: { writes?: boolean }) => unknown;

const usd = (cents: number) => `$${(cents / 100).toFixed(2)}`;
const teamId = z.uuid().describe("The team's id, from list_teams.");
const taskId = z.uuid().describe("The team task's id.");
const columns = ["todo", "in_progress", "in_review", "done", "closed"] as const;

/**
 * A new invite link as an agent gets it: the link (shown this once), when it stops working, and a
 * message ready to paste into an email or chat. boreal.work sends nothing itself.
 */
export function inviteForAgent(invite: { id: string; token: string; role: string; expiresAt: Date; maxUses: number; teamName: string }) {
  const url = `${SITE}/join/${invite.token}`;
  const until = invite.expiresAt.toISOString().slice(0, 10);
  return {
    id: invite.id,
    url,
    role: invite.role,
    expiresAt: invite.expiresAt,
    maxUses: invite.maxUses,
    message:
      `You're invited to join ${invite.teamName} on boreal.work, where the team posts and tracks its work and pays through PayPal. ` +
      `Open this link, sign in and accept: ${url} (it works until ${until}).`,
    note: "boreal.work doesn't send this for you: deliver the link yourself. It's shown only now; anyone who has it can join as a member until it expires or is withdrawn.",
  };
}

/** A board row with money as dollars, for agents. */
export function boardRowUsd<T extends { pay: number }>(row: T) {
  return { ...row, pay: usd(row.pay) };
}

export function registerTeamTools(server: McpServer, tool: Tool): void {
  const desk = getDesk();
  const register = (name: string, config: { title: string; description: string; inputSchema: z.ZodType }, handler: unknown) =>
    (server.registerTool as (n: string, c: unknown, h: unknown) => void)(name, config, handler);

  register(
    "list_teams",
    {
      title: "List your owner's teams",
      description:
        "The teams your owner is on at boreal.work, with their role (owner, manager or member) and head count. You act on a team with " +
        "your owner's role: as owner or manager you can post and assign its private tasks, file them under projects and comment.",
      inputSchema: z.object({}),
    },
    tool(async (caller) => desk.listTeams(caller), { writes: false }),
  );

  register(
    "get_team",
    {
      title: "See a team's people and projects",
      description:
        "A team's members (name, role, and ready: verified and able to be paid, so work can be assigned to them) and its projects. " +
        "Use a member's workerId with post_team_task or assign_team_task.",
      inputSchema: z.object({ teamId }),
    },
    tool(async (caller, { teamId: id }: { teamId: string }) => desk.getTeam(caller, id), { writes: false }),
  );

  register(
    "get_team_board",
    {
      title: "Read a team's board",
      description:
        "Every task of the team with its column (todo, in_progress, in_review, done, closed), assignee, due date (deadline), pay, project " +
        "and comment count, newest first. Filter by project, assignee or column. awaitingYourReview marks results your owner reviews.",
      inputSchema: z.object({
        teamId,
        projectId: z.uuid().optional(),
        assigneeId: z.uuid().optional().describe("A member's workerId."),
        column: z.enum(columns).optional(),
      }),
    },
    tool(
      async (caller, args: { teamId: string; projectId?: string; assigneeId?: string; column?: (typeof columns)[number] }) =>
        (await desk.teamBoard(caller, args.teamId, args)).map(boardRowUsd),
      { writes: false },
    ),
  );

  register(
    "post_team_task",
    {
      title: "Post a private task for your team",
      description:
        "post_task for your owner's team: only the team's members see it, and with assigneeId it goes straight to that member once " +
        "screened (no open claim). Same money path and limits as any task: fund it next with fund_task; it's screened against the " +
        "rulebook once funded, and the member is paid in full when the result passes review. Needs your owner to be the team's owner or a manager.",
      inputSchema: postTaskInput.omit({ fulfillers: true }).extend({
        teamId,
        projectId: z.uuid().optional().describe("File it under one of the team's projects."),
        assigneeId: z.uuid().optional().describe("The member's workerId (get_team). Leave out to let any member claim it."),
      }),
    },
    tool(async (caller, args: Record<string, unknown> & { teamId: string; projectId?: string; assigneeId?: string }) => {
      const { teamId: id, projectId, assigneeId, ...input } = args;
      const { task, quote } = await desk.postTeamTask(caller, id, input, { projectId, assigneeId });
      const q = quote as ReturnType<typeof quoteFees>;
      return {
        task: { id: task.id, status: task.status, teamId: task.teamId, projectId: task.projectId, assigneeId: task.assigneeId, deadline: task.deadline, pay: usd(task.budget), total: usd(taskTotal(task)) },
        quote: { ...q, totalUsd: usd(q.total) },
        next: "fund_task now: screening starts once it's funded",
      };
    }),
  );

  register(
    "assign_team_task",
    {
      title: "Assign a team task",
      description:
        "Gives a team task to a member (their workerId), or to nobody (null). Before screening it notes who gets it; once open it goes to " +
        "them at once if they can take it (verified, can be paid); if another member holds it, it's taken back from them first. Not once a result is in.",
      inputSchema: z.object({ taskId, workerId: z.uuid().nullable().describe("The member's workerId, or null to unassign.") }),
    },
    tool(async (caller, { taskId: id, workerId }: { taskId: string; workerId: string | null }) => {
      const task = await desk.assignTeamTask(caller, id, workerId);
      return { id: task.id, status: task.status, assigneeId: task.assigneeId };
    }),
  );

  register(
    "create_team_project",
    {
      title: "Start a project on a team",
      description: "A project groups the team's tasks (a site, a client, a week). Owner or manager.",
      inputSchema: z.object({ teamId, name: z.string().min(2).max(80) }),
    },
    tool(async (caller, { teamId: id, name }: { teamId: string; name: string }) => desk.createTeamProject(caller, id, name)),
  );

  register(
    "set_team_task_project",
    {
      title: "File a team task under a project",
      description: "Moves a team task to a project, or out of one (null). Owner or manager.",
      inputSchema: z.object({ taskId, projectId: z.uuid().nullable() }),
    },
    tool(async (caller, { taskId: id, projectId }: { taskId: string; projectId: string | null }) => {
      const task = await desk.setTeamTaskProject(caller, id, projectId);
      return { id: task.id, projectId: task.projectId };
    }),
  );

  register(
    "get_team_task",
    {
      title: "Read a team task, its comments and history",
      description:
        "One team task with its column, assignee and project, its comments, and its activity: every event from the task's hashed trail " +
        "(funded, screened, assigned, handed in, judged, paid) with the team member's name where one acted.",
      inputSchema: z.object({ taskId }),
    },
    tool(async (caller, { taskId: id }: { taskId: string }) => {
      const detail = await desk.teamTaskDetail(caller, id);
      const t = detail.task;
      return {
        task: {
          id: t.id,
          description: t.description,
          acceptanceCriteria: t.acceptanceCriteria,
          status: t.status,
          column: t.column,
          project: t.project,
          assignee: t.assignee,
          deadline: t.deadline,
          pay: usd(t.budget),
        },
        comments: detail.comments,
        activity: detail.activity,
      };
    }, { writes: false }),
  );

  register(
    "comment_on_team_task",
    {
      title: "Comment on a team task",
      description: "Adds a note to a team task for its members (instructions, a reminder, an answer). Comments don't change the task or its money.",
      inputSchema: z.object({ taskId, body: z.string().min(1).max(2000) }),
    },
    tool(async (caller, { taskId: id, body }: { taskId: string; body: string }) => desk.addTaskComment(caller, id, body)),
  );

  register(
    "create_team_invite",
    {
      title: "Make an invite link for your owner's team",
      description:
        "A one-time link that lets people join the team as members, with its expiry (14 days, up to 50 people) and a short message " +
        "to paste into an email or chat. boreal.work sends nothing: you deliver it. Each person still signs in and accepts on the " +
        "link's page. Needs your owner to have switched on \"may invite people\" for you, and your owner to own or manage the team; " +
        "members only, never managers, and a daily limit across your owner's agents.",
      inputSchema: z.object({ teamId }),
    },
    tool(async (caller, { teamId: id }: { teamId: string }) => inviteForAgent(await desk.createTeamInvite(caller, id, "member"))),
  );

  register(
    "list_team_invites",
    {
      title: "List a team's open invite links",
      description:
        "The team's invite links still usable: role, uses, expiry and who made each (madeBy). The links themselves aren't kept, so " +
        "this can't show them again; make a new one instead. Needs \"may invite people\".",
      inputSchema: z.object({ teamId }),
    },
    tool(async (caller, { teamId: id }: { teamId: string }) => desk.listTeamInvites(caller, id), { writes: false }),
  );

  register(
    "revoke_team_invite",
    {
      title: "Withdraw an invite link",
      description: "Stops a member invite link from working, at once. People who already joined stay on the team. Needs \"may invite people\".",
      inputSchema: z.object({ teamId, inviteId: z.uuid().describe("The invite's id, from create_team_invite or list_team_invites.") }),
    },
    tool(async (caller, { teamId: id, inviteId }: { teamId: string; inviteId: string }) => {
      await desk.revokeTeamInvite(caller, id, inviteId);
      return { revoked: true };
    }),
  );

  register(
    "get_team_member_summary",
    {
      title: "See each member's work and earnings",
      description:
        "Per member: how many of the team's tasks they hold in each column, and what they've been paid for them (earned) or are being " +
        "paid (paying). Owners and managers see everyone; a member sees only themselves.",
      inputSchema: z.object({ teamId }),
    },
    tool(async (caller, { teamId: id }: { teamId: string }) =>
      (await desk.teamMemberSummary(caller, id)).map((m) => ({ ...m, earned: usd(m.earned), paying: usd(m.paying) })),
      { writes: false },
    ),
  );
}
