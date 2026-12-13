import { inviteForAgent } from "@/server/mcp-teams";
import { asRequester, getDesk } from "@/server/desk";

// list_team_invites and create_team_invite. Needs the owner's "may invite people" switch on this
// agent; links are for members only. The link comes back once, with a message ready to send.
export async function GET(request: Request, ctx: RouteContext<"/api/v1/teams/[id]/invites">) {
  const { id } = await ctx.params;
  return asRequester(request, async (caller) => Response.json(await getDesk().listTeamInvites(caller, id)));
}

export async function POST(request: Request, ctx: RouteContext<"/api/v1/teams/[id]/invites">) {
  const { id } = await ctx.params;
  return asRequester(request, async (caller) => Response.json(inviteForAgent(await getDesk().createTeamInvite(caller, id, "member")), { status: 201 }));
}
