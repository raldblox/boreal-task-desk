import { asRequester, getDesk } from "@/server/desk";

// revoke_team_invite: the link stops working at once; people who joined stay.
export async function DELETE(request: Request, ctx: RouteContext<"/api/v1/teams/[id]/invites/[inviteId]">) {
  const { id, inviteId } = await ctx.params;
  return asRequester(request, async (caller) => {
    await getDesk().revokeTeamInvite(caller, id, inviteId);
    return Response.json({ revoked: true });
  });
}
