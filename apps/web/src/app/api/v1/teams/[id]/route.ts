import { asRequester, getDesk } from "@/server/desk";

// get_team: members (with whether each can be given work yet) and projects.
export async function GET(request: Request, ctx: RouteContext<"/api/v1/teams/[id]">) {
  const { id } = await ctx.params;
  return asRequester(request, async (caller) => Response.json(await getDesk().getTeam(caller, id)));
}
