import { asRequester, getDesk } from "@/server/desk";

// get_team_member_summary: each member's tasks by column and earnings (cents).
export async function GET(request: Request, ctx: RouteContext<"/api/v1/teams/[id]/members">) {
  const { id } = await ctx.params;
  return asRequester(request, async (caller) => Response.json(await getDesk().teamMemberSummary(caller, id)));
}
