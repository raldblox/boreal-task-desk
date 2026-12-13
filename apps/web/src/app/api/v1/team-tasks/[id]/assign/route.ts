import { asRequester, getDesk, readJson } from "@/server/desk";

// assign_team_task: { workerId } (a member's), or { workerId: null } to unassign.
export async function POST(request: Request, ctx: RouteContext<"/api/v1/team-tasks/[id]/assign">) {
  const { id } = await ctx.params;
  return asRequester(request, async (caller) => {
    const { workerId } = ((await readJson(request)) ?? {}) as { workerId?: unknown };
    return Response.json(await getDesk().assignTeamTask(caller, id, typeof workerId === "string" ? workerId : null));
  });
}
