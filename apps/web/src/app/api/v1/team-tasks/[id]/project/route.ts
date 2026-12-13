import { asRequester, getDesk, readJson } from "@/server/desk";

// set_team_task_project: { projectId }, or { projectId: null }.
export async function POST(request: Request, ctx: RouteContext<"/api/v1/team-tasks/[id]/project">) {
  const { id } = await ctx.params;
  return asRequester(request, async (caller) => {
    const { projectId } = ((await readJson(request)) ?? {}) as { projectId?: unknown };
    return Response.json(await getDesk().setTeamTaskProject(caller, id, typeof projectId === "string" ? projectId : null));
  });
}
