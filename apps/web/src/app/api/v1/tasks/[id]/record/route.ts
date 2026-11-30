import { DeskError } from "@boreal/desk";

import { getDesk, requesterFrom, STATUS } from "@/server/desk";

// get_accountability_record: the task's canonical record. Public once the task is funded (it
// holds nothing personal); before that only its requester, with its key, sees the quote's.
export async function GET(request: Request, ctx: RouteContext<"/api/v1/tasks/[id]/record">) {
  const { id } = await ctx.params;
  try {
    const caller = await requesterFrom(request);
    const record = await getDesk().accountabilityRecord(id, { agentId: caller?.role === "requester" ? caller.agentId : undefined });
    return Response.json(record, {
      headers: {
        "x-record-sha256": record.integrity.recordSha256,
        // A sealed record never changes; a live one does.
        "cache-control": record.integrity.seal?.anchorTxHash ? "public, max-age=3600" : "no-store",
      },
    });
  } catch (error) {
    if (error instanceof DeskError) return Response.json({ error: error.code, message: error.message }, { status: STATUS[error.code] });
    console.error("[api] record failed", error);
    return Response.json({ error: "internal", message: "something went wrong" }, { status: 500 });
  }
}
