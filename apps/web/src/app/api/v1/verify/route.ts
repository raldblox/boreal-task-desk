import { DeskError } from "@boreal/desk";

import { parseVerifyInput, verifyRecord } from "@/server/accountability";
import { readJson, STATUS } from "@/server/desk";

// verify_accountability_record, without a key: anyone posts { taskId } or { record } and gets
// the record's hash recomputed and its anchor read from Concordium, live.
export async function POST(request: Request) {
  try {
    const body = (await readJson(request)) as { taskId?: unknown; record?: unknown } | null;
    const input =
      body?.record && typeof body.record === "object"
        ? parseVerifyInput(JSON.stringify(body.record))
        : typeof body?.taskId === "string"
          ? parseVerifyInput(body.taskId)
          : null;
    if (!input) return Response.json({ error: "invalid", message: "send { taskId } or { record }" }, { status: 400 });
    return Response.json(await verifyRecord(input));
  } catch (error) {
    if (error instanceof DeskError) return Response.json({ error: error.code, message: error.message }, { status: STATUS[error.code] });
    console.error("[api] verify failed", error);
    return Response.json({ error: "internal", message: "something went wrong" }, { status: 500 });
  }
}
