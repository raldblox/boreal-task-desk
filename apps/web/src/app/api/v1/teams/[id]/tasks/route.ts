import { DeskError } from "@boreal/desk";

import { asRequester, getDesk, readJson } from "@/server/desk";

// post_team_task: post_task's body plus optional projectId and assigneeId. Fund it next with
// POST /api/v1/tasks/{id}/fund, like any task.
export async function POST(request: Request, ctx: RouteContext<"/api/v1/teams/[id]/tasks">) {
  const { id } = await ctx.params;
  return asRequester(request, async (caller) => {
    const body = await readJson(request);
    if (!body || typeof body !== "object") throw new DeskError("invalid", "request body must be a JSON object");
    const { projectId, assigneeId, ...input } = body as Record<string, unknown>;
    const result = await getDesk().postTeamTask(caller, id, input, {
      projectId: typeof projectId === "string" ? projectId : null,
      assigneeId: typeof assigneeId === "string" ? assigneeId : null,
    });
    return Response.json(result, { status: 201 });
  });
}
