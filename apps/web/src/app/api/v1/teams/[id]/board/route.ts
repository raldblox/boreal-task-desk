import { BOARD_COLUMNS, type BoardColumn, DeskError } from "@boreal/desk";

import { asRequester, getDesk } from "@/server/desk";

// get_team_board: the team's tasks by column, with assignee, due date and pay (cents).
export async function GET(request: Request, ctx: RouteContext<"/api/v1/teams/[id]/board">) {
  const { id } = await ctx.params;
  return asRequester(request, async (caller) => {
    const params = new URL(request.url).searchParams;
    const column = params.get("column") ?? undefined;
    if (column && !BOARD_COLUMNS.some((c) => c.id === column)) {
      throw new DeskError("invalid", `column must be one of: ${BOARD_COLUMNS.map((c) => c.id).join(", ")}`);
    }
    return Response.json(
      await getDesk().teamBoard(caller, id, {
        projectId: params.get("projectId") ?? undefined,
        assigneeId: params.get("assigneeId") ?? undefined,
        column: column as BoardColumn | undefined,
      }),
    );
  });
}
