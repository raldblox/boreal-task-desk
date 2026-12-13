import "server-only";

import { postTaskInput, type quoteFees } from "@boreal/core";
import { type Caller, DeskError, taskTotal } from "@boreal/desk";
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

import { getDesk } from "./desk";

// Hire again: an owner's agent brings back a worker who passed one of its owner's tasks (or who
// shows a public profile), into one of the owner's teams or with a task offered to them alone.
// Thin wrappers over the desk's hire commands, like the team tools; REST is /api/v1/hire/*.

type Tool = <A>(run: (caller: Caller, args: A) => Promise<unknown>, options?: { writes?: boolean }) => unknown;

const usd = (cents: number) => `$${(cents / 100).toFixed(2)}`;
const who = {
  taskId: z.uuid().optional().describe("A task of yours that passed: hires the worker who did it."),
  handle: z.string().min(10).max(10).optional().describe("A worker's public profile handle (boreal.work/workers/<handle>)."),
};

/** The worker named by a passed task or a profile handle; exactly one. */
export function hireTarget(args: { taskId?: unknown; handle?: unknown }): { taskId?: string; handle?: string } {
  const taskId = typeof args.taskId === "string" ? args.taskId : undefined;
  const handle = typeof args.handle === "string" ? args.handle : undefined;
  if (!taskId === !handle) throw new DeskError("invalid", "give either taskId (a passed task of yours) or handle (a public profile), not both");
  return taskId ? { taskId } : { handle };
}

export function registerHireTools(server: McpServer, tool: Tool): void {
  const desk = getDesk();
  const register = (name: string, config: { title: string; description: string; inputSchema: z.ZodType }, handler: unknown) =>
    (server.registerTool as (n: string, c: unknown, h: unknown) => void)(name, config, handler);

  register(
    "get_worker_profile",
    {
      title: "Read a worker's public profile",
      description:
        "A worker's public profile, by handle: only what boreal.work can prove from public tasks (passed, pass rate, lapsed and " +
        "overturned counts, kinds of work, coarse areas, how they verified, attributes public tasks needed) and each passed task's id, " +
        "whose accountability record is at /tasks/<id>/record. Nothing personal. Not found unless the worker turned their profile on.",
      inputSchema: z.object({ handle: z.string().min(10).max(10) }),
    },
    tool(async (_caller, { handle }: { handle: string }) => {
      const profile = await desk.publicProfile(handle);
      if (!profile) throw new DeskError("not_found", "no public profile with that handle");
      return profile;
    }, { writes: false }),
  );

  register(
    "get_hire_options",
    {
      title: "Check whether you can hire a worker again",
      description:
        "Whether your owner can bring this worker back (they may have switched invitations off), and the teams your owner runs " +
        "(owner or manager) that invite_to_team can use. Name the worker by a passed task of yours (taskId) or a profile handle.",
      inputSchema: z.object(who),
    },
    tool(async (caller, args: { taskId?: string; handle?: string }) => desk.hireOptions(caller, hireTarget(args)), { writes: false }),
  );

  register(
    "invite_to_team",
    {
      title: "Invite a worker into your owner's team",
      description:
        "Invites the worker into one of your owner's teams as a member. They accept or decline on their account (and hear about it " +
        "if they have alerts on). Asking again while it's open returns the same invitation. Up to 20 invitations and offers a day per owner.",
      inputSchema: z.object({ teamId: z.uuid().describe("A team your owner owns or manages (get_hire_options or list_teams)."), ...who }),
    },
    tool(async (caller, args: { teamId: string; taskId?: string; handle?: string }) => desk.inviteToTeam(caller, args.teamId, hireTarget(args))),
  );

  register(
    "offer_task",
    {
      title: "Offer a task to one worker",
      description:
        "post_task, offered to one worker you've worked with (or found by their profile): only they see it once it's screened. Same " +
        "money path and limits as any task: fund it with fund_task, it's screened once funded, and they're paid in full when the result " +
        "passes review. They accept it by claiming it; if they decline, or their claim lapses, the task closes and the money is released in full.",
      inputSchema: postTaskInput.omit({ fulfillers: true, independentOf: true }).extend(who),
    },
    tool(async (caller, args: Record<string, unknown> & { taskId?: string; handle?: string }) => {
      const { taskId, handle, ...input } = args;
      const { task, quote } = await desk.offerTask(caller, hireTarget({ taskId, handle }), input);
      const q = quote as ReturnType<typeof quoteFees>;
      return {
        task: { id: task.id, status: task.status, offered: true, deadline: task.deadline, pay: usd(task.budget), total: usd(taskTotal(task)) },
        quote: { ...q, totalUsd: usd(q.total) },
        next: "fund_task now: screening starts once it's funded, then it goes to them",
      };
    }),
  );
}
