import { asRequester, getDesk } from "@/server/desk";

// get_team_task: the task, its comments and its activity from the hashed trail.
export async function GET(request: Request, ctx: RouteContext<"/api/v1/team-tasks/[id]">) {
  const { id } = await ctx.params;
  return asRequester(request, async (caller) => Response.json(await getDesk().teamTaskDetail(caller, id)));
}
