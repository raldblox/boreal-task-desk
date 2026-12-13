import { asRequester, getDesk, readJson } from "@/server/desk";

// create_team_project: { name }. Owner or manager.
export async function POST(request: Request, ctx: RouteContext<"/api/v1/teams/[id]/projects">) {
  const { id } = await ctx.params;
  return asRequester(request, async (caller) => {
    const { name } = ((await readJson(request)) ?? {}) as { name?: unknown };
    return Response.json(await getDesk().createTeamProject(caller, id, String(name ?? "")), { status: 201 });
  });
}
