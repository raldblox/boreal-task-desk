import { DeskError } from "@boreal/desk";

import { asRequester, getDesk } from "@/server/desk";

// get_worker_profile: a worker's public profile, only if they turned it on.
export async function GET(request: Request, ctx: RouteContext<"/api/v1/workers/[handle]">) {
  const { handle } = await ctx.params;
  return asRequester(request, async () => {
    const profile = await getDesk().publicProfile(handle);
    if (!profile) throw new DeskError("not_found", "no public profile with that handle");
    return Response.json(profile);
  });
}
