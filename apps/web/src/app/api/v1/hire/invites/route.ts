import { DeskError } from "@boreal/desk";

import { asRequester, getDesk, readJson } from "@/server/desk";
import { hireTarget } from "@/server/mcp-hire";

// invite_to_team: { teamId, taskId | handle }. The worker accepts or declines on their account.
export async function POST(request: Request) {
  return asRequester(request, async (caller) => {
    const body = await readJson(request);
    if (!body || typeof body !== "object") throw new DeskError("invalid", "request body must be a JSON object");
    const { teamId, ...who } = body as Record<string, unknown>;
    if (typeof teamId !== "string") throw new DeskError("invalid", "teamId: required");
    return Response.json(await getDesk().inviteToTeam(caller, teamId, hireTarget(who)), { status: 201 });
  });
}
