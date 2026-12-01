import { DeskError } from "@boreal/desk";

import { asRequester, getDesk } from "@/server/desk";

// get_submission: the worker's latest submission; files are fetched from /api/files with the same key.
// With it: the capture checks (distance from the task's place, never the worker's coordinates) and
// the worker's track record, in counts only.
export async function GET(request: Request, ctx: RouteContext<"/api/v1/tasks/[id]/submission">) {
  const { id } = await ctx.params;
  return asRequester(request, async (caller) => {
    const desk = getDesk();
    const submission = await desk.getSubmission(caller, id);
    if (!submission) throw new DeskError("not_found", "nothing has been submitted yet");
    const capture = submission.capture;
    return Response.json({
      submittedAt: submission.createdAt,
      text: submission.text,
      files: submission.fileUrls.map((path) => `/api/files/${path}`),
      fileHashes: capture?.records.map((r) => ({ file: `/api/files/${r.path}`, sha256: r.sha256, receivedAt: r.receivedAt })) ?? [],
      capture: capture
        ? { challengeWord: capture.finding.challengeWord, distanceFromPlaceM: capture.finding.distanceM, insidePlaceRadius: capture.finding.inArea, concerns: capture.finding.concerns }
        : null,
      workerTrackRecord: await desk.workerTrackRecord(submission.workerId),
    });
  });
}
