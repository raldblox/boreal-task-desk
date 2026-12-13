import { DeskError } from "@boreal/desk";

import { asRequester, getDesk, readJson } from "@/server/desk";
import { hireTarget } from "@/server/mcp-hire";

// offer_task: post_task's body plus taskId (a passed task of yours) or handle. Fund it next with
// POST /api/v1/tasks/{id}/fund, like any task.
export async function POST(request: Request) {
  return asRequester(request, async (caller) => {
    const body = await readJson(request);
    if (!body || typeof body !== "object") throw new DeskError("invalid", "request body must be a JSON object");
    const { taskId, handle, ...input } = body as Record<string, unknown>;
    return Response.json(await getDesk().offerTask(caller, hireTarget({ taskId, handle }), input), { status: 201 });
  });
}
