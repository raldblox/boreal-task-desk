import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

import { BOREAL_REVIEWER, type Caller, DeskError } from "@boreal/desk";

import { sessionSecret } from "@/lib/worker-cookie";

import { getDesk } from "./desk";
import { posterFromSession } from "./poster";

// A site check's report can be shared by link: /check/report/{id}?k={token}. The token is an
// HMAC-SHA256 of the task id under the server's session secret, so it can't be guessed from the
// id, needs no table, and a link only opens that one report.

function key(): string | null {
  return sessionSecret(process.env.SESSION_SECRET);
}

/** The share token for a report, or null when the server has no secret to make one with. */
export function shareToken(taskId: string): string | null {
  const secret = key();
  if (!secret) return null;
  return createHmac("sha256", secret).update(`site-check-report:${taskId}`).digest("base64url");
}

/** Whether `token` is the share token for this report. Constant-time. */
export function validShareToken(taskId: string, token: string | null | undefined): boolean {
  if (!token) return false;
  const expected = shareToken(taskId);
  if (!expected) return false;
  const a = Buffer.from(token);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

// Loading a report. The owner (the person who ordered it) reads it as their own requester; a
// holder of the share token reads it through boreal.work's reviewer caller, which the desk
// allows to read any task. Nobody else gets anything, and a task that isn't a site check is
// never shown here.

export type Report = {
  task: Awaited<ReturnType<ReturnType<typeof getDesk>["getTask"]>>;
  submission: Awaited<ReturnType<ReturnType<typeof getDesk>["getSubmission"]>>;
  verdict: Awaited<ReturnType<ReturnType<typeof getDesk>["getVerdict"]>>;
  owner: boolean;
};

export async function loadReport(taskId: string, token: string | null | undefined): Promise<Report | null> {
  const desk = getDesk();
  const poster = await posterFromSession();
  const callers: { caller: Caller; owner: boolean }[] = [];
  if (poster?.requester) callers.push({ caller: poster.requester, owner: true });
  if (validShareToken(taskId, token)) callers.push({ caller: BOREAL_REVIEWER, owner: false });
  for (const { caller, owner } of callers) {
    try {
      const task = await desk.getTask(caller, taskId);
      if (!task.videoRequired) return null; // only site checks have a report
      const [submission, verdict] = await Promise.all([desk.getSubmission(caller, taskId), desk.getVerdict(caller, taskId)]);
      return { task, submission, verdict, owner };
    } catch (error) {
      if (!(error instanceof DeskError)) throw error;
    }
  }
  return null;
}
