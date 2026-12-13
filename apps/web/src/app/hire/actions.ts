"use server";

import { type Caller, DeskError } from "@boreal/desk";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";

import type { TeamActionState } from "@/app/teams/actions";
import { readableTaskError, taskInputFromForm } from "@/lib/task-form";
import { getDesk } from "@/server/desk";
import { kickMonitor } from "@/server/monitor";
import { posterFromSession } from "@/server/poster";
import { workerFromSession } from "@/server/session";

// Profiles and hire again on the website: the desk's hire commands, run as the signed-in person
// (to offer a task, as their own requester, so the same limits and money path apply).

/** Who is being hired: the worker on one of your passed tasks, or a public profile. */
export type HireTarget = { taskId: string } | { handle: string };

async function asPerson(action: (worker: Extract<Caller, { role: "worker" }>) => Promise<string | void>): Promise<TeamActionState> {
  const worker = await workerFromSession();
  if (!worker || worker.role !== "worker") return { error: "Your session has ended. Sign in again." };
  try {
    const ok = await action(worker);
    refresh();
    return ok ? { ok } : null;
  } catch (error) {
    if (error instanceof DeskError) return { error: error.message };
    console.error("[hire action] failed", error);
    return { error: "Something went wrong. Try again." };
  }
}

/** My account: the public profile, and whether posters may invite you back. */
export async function setProfileSetting(setting: "publicProfile" | "hireInvites", on: boolean): Promise<TeamActionState> {
  return asPerson(async (w) => {
    await getDesk().setProfileSettings(w.workerId, { [setting]: on });
  });
}

export async function inviteToTeam(target: HireTarget, _prev: TeamActionState, form: FormData): Promise<TeamActionState> {
  return asPerson(async (w) => {
    const teamId = String(form.get("teamId") ?? "");
    const invite = await getDesk().inviteToTeam(w, teamId, target);
    return invite.created ? `Invited to ${invite.team}. They'll see it on their account and can accept or decline.` : `They already have an open invitation to ${invite.team}.`;
  });
}

export async function answerInvite(inviteId: string, accept: boolean, _prev: TeamActionState, form: FormData): Promise<TeamActionState> {
  return asPerson(async (w) => {
    const answer = accept ? { accept: true as const, displayName: String(form.get("displayName") ?? "") } : { accept: false as const };
    await getDesk().answerHireInvite(w, inviteId, answer);
  });
}

export async function declineOffer(taskId: string, _prev: TeamActionState): Promise<TeamActionState> {
  const result = await asPerson(async (w) => {
    await getDesk().declineOffer(w, taskId);
  });
  after(kickMonitor); // the release goes out now, not at the next cron
  return result;
}

/** /hire/offer: a task offered to one worker, from the /post form. Paid for next, like any task. */
export async function offerTask(target: HireTarget, _prev: { error?: string } | null, form: FormData): Promise<{ error?: string } | null> {
  const poster = await posterFromSession({ create: true }).catch((error: unknown) => {
    if (error instanceof DeskError) return { error: error.message };
    throw error;
  });
  if (!poster) return { error: "Your session has ended. Sign in again." };
  if ("error" in poster) return { error: poster.error };
  const read = taskInputFromForm(form);
  if ("error" in read) return { error: read.error };
  let taskId: string;
  try {
    ({ task: { id: taskId } } = await getDesk().offerTask(poster.requester!, target, read.input));
  } catch (error) {
    if (error instanceof DeskError) return { error: readableTaskError(error.message) };
    console.error("[offer task] failed", error);
    return { error: "Something went wrong. Try again." };
  }
  after(kickMonitor);
  redirect(`/me/posted/${taskId}?posted=1`);
}
