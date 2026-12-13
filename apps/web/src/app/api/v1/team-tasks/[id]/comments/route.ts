import { asRequester, getDesk, readJson } from "@/server/desk";

// Comments on a team task: GET lists them, POST { body } adds one.
export async function GET(request: Request, ctx: RouteContext<"/api/v1/team-tasks/[id]/comments">) {
  const { id } = await ctx.params;
  return asRequester(request, async (caller) => Response.json(await getDesk().listTaskComments(caller, id)));
}

export async function POST(request: Request, ctx: RouteContext<"/api/v1/team-tasks/[id]/comments">) {
  const { id } = await ctx.params;
  return asRequester(request, async (caller) => {
    const { body } = ((await readJson(request)) ?? {}) as { body?: unknown };
    return Response.json(await getDesk().addTaskComment(caller, id, String(body ?? "")), { status: 201 });
  });
}
