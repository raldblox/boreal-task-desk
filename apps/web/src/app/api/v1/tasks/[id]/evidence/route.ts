import { createHash } from "node:crypto";

import { type Caller, canonicalJson, DeskError } from "@boreal/desk";

import { SITE } from "@/content/agent-guide";
import { getDesk, requesterFrom, STATUS } from "@/server/desk";
import { posterFromSession } from "@/server/poster";

// get_evidence_pack: one file a buyer can keep with a decision. The brief as funded, each result
// file's SHA-256 and the time boreal.work received it, the capture checks (distance from the place,
// never the worker's coordinates), and the task's accountability record with its on-chain anchors.
// Its requester only: an agent with its key, or the person who posted it, signed in.

export async function GET(request: Request, ctx: RouteContext<"/api/v1/tasks/[id]/evidence">) {
  const { id } = await ctx.params;
  try {
    const caller: Caller | null = (await requesterFrom(request)) ?? (await posterFromSession())?.requester ?? null;
    if (!caller) return Response.json({ error: "unauthorized", message: "send your agent key, or sign in as the task's poster" }, { status: 401 });
    const desk = getDesk();
    const task = await desk.getTask(caller, id);
    const [submission, record] = await Promise.all([desk.getSubmission(caller, id), desk.accountabilityRecord(id, { agentId: caller.role === "requester" ? caller.agentId : undefined })]);
    const capture = submission?.capture ?? null;

    const pack = {
      schema: "boreal.work/evidence-pack/v1",
      generatedAt: new Date().toISOString(),
      task: {
        id: task.id,
        url: `${SITE}/tasks/${task.id}`,
        status: task.status,
        description: task.description,
        acceptanceCriteria: task.acceptanceCriteria,
        resultFormat: task.resultFormat,
        place: task.place,
        requiredAttributes: task.requiredAttributes,
        payCents: task.budget,
        deadline: task.deadline.toISOString(),
        rulebookVersion: task.rulebookVersion,
      },
      result: submission
        ? {
            submittedAt: submission.createdAt.toISOString(),
            text: submission.text,
            filesDeleted: Boolean(submission.filesDeletedAt),
            files: (capture?.records ?? submission.fileUrls.map((path) => ({ path, sha256: null, bytes: null, contentType: null, receivedAt: null }))).map((r) => ({
              url: submission.filesDeletedAt ? null : `${SITE}/api/files/${r.path}`,
              sha256: r.sha256,
              bytes: r.bytes,
              contentType: r.contentType,
              receivedAt: r.receivedAt,
              minutesAfterClaim:
                r.receivedAt && task.claimedAt ? Math.round((new Date(r.receivedAt).getTime() - task.claimedAt.getTime()) / 60_000) : null,
              phoneLocationAccuracyM: "device" in r && r.device ? Math.round(r.device.accuracyM) : null,
            })),
            capture: capture
              ? {
                  challengeWord: capture.finding.challengeWord,
                  distanceFromPlaceM: capture.finding.distanceM,
                  insidePlaceRadius: capture.finding.inArea,
                  concerns: capture.finding.concerns,
                }
              : null,
          }
        : null,
      accountabilityRecord: record,
      howToCheck: [
        "Hash each photo you download with SHA-256 and compare it with files[].sha256.",
        `Check the accountability record at ${SITE}/verify: its hash, and its anchor transaction on Concordium when sealed.`,
        "packSha256 is the SHA-256 of this object's canonical JSON without the packSha256 field.",
      ],
    };
    const packSha256 = createHash("sha256").update(canonicalJson(pack)).digest("hex");
    return new Response(JSON.stringify({ ...pack, packSha256 }, null, 2), {
      headers: {
        "content-type": "application/json; charset=utf-8",
        "content-disposition": `attachment; filename="boreal-evidence-${task.id}.json"`,
        "cache-control": "no-store",
      },
    });
  } catch (error) {
    if (error instanceof DeskError) return Response.json({ error: error.code, message: error.message }, { status: STATUS[error.code] });
    console.error("[api] evidence pack failed", error);
    return Response.json({ error: "internal", message: "something went wrong" }, { status: 500 });
  }
}
