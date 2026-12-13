"use server";

import { type Caller, DeskError } from "@boreal/desk";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";

import { SITE } from "@/content/agent-guide";
import { getDesk } from "@/server/desk";
import { kickMonitor } from "@/server/monitor";
import { posterFromSession } from "@/server/poster";
import { workerFromSession } from "@/server/session";

// What people do with their teams on the website: the desk's team commands, run as the signed-in
// person (or, to post, as their own requester, so the same limits and money path apply).

export type TeamActionState = { error?: string; ok?: string; link?: string } | null;

const HOUR = 3_600_000;

async function asMember(action: (worker: Caller) => Promise<string | void>): Promise<TeamActionState> {
  const worker = await workerFromSession();
  if (!worker) return { error: "Your session has ended. Sign in again." };
  try {
    const ok = await action(worker);
    refresh();
    return ok ? { ok } : null;
  } catch (error) {
    if (error instanceof DeskError) return { error: error.message };
    console.error("[team action] failed", error);
    return { error: "Something went wrong. Try again." };
  }
}

const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

export async function createTeam(_prev: TeamActionState, form: FormData): Promise<TeamActionState> {
  const worker = await workerFromSession();
  if (!worker) return { error: "Your session has ended. Sign in again." };
  let id: string;
  try {
    ({ id } = await getDesk().createTeam(worker, { name: text(form, "name"), displayName: text(form, "displayName") }));
  } catch (error) {
    if (error instanceof DeskError) return { error: error.message };
    console.error("[create team] failed", error);
    return { error: "Something went wrong. Try again." };
  }
  redirect(`/teams/${id}`);
}

/** A new invite link. The link is shown once: only its hash is kept. */
export async function createInvite(teamId: string, _prev: TeamActionState, form: FormData): Promise<TeamActionState> {
  const worker = await workerFromSession();
  if (!worker) return { error: "Your session has ended. Sign in again." };
  try {
    const role = text(form, "role") === "manager" ? "manager" : "member";
    const invite = await getDesk().createTeamInvite(worker, teamId, role);
    refresh();
    return { link: `${SITE}/join/${invite.token}`, ok: `Anyone with this link can join as a ${role} for ${14} days (up to ${invite.maxUses} people).` };
  } catch (error) {
    if (error instanceof DeskError) return { error: error.message };
    console.error("[team invite] failed", error);
    return { error: "Something went wrong. Try again." };
  }
}

export async function revokeInvite(teamId: string, inviteId: string, _prev: TeamActionState): Promise<TeamActionState> {
  return asMember((w) => getDesk().revokeTeamInvite(w, teamId, inviteId));
}

export async function joinTeam(token: string, _prev: TeamActionState, form: FormData): Promise<TeamActionState> {
  const worker = await workerFromSession();
  if (!worker) return { error: "Sign in first, then join." };
  let teamId: string;
  try {
    ({ teamId } = await getDesk().joinTeam(worker, token, text(form, "displayName")));
  } catch (error) {
    if (error instanceof DeskError) return { error: error.message };
    console.error("[join team] failed", error);
    return { error: "Something went wrong. Try again." };
  }
  redirect(`/teams/${teamId}`);
}

export async function leaveTeam(teamId: string, _prev: TeamActionState): Promise<TeamActionState> {
  const result = await asMember((w) => getDesk().leaveTeam(w, teamId));
  if (result?.error) return result;
  redirect("/me?tab=team");
}

export async function removeMember(teamId: string, workerId: string, _prev: TeamActionState): Promise<TeamActionState> {
  return asMember((w) => getDesk().removeTeamMember(w, teamId, workerId));
}

export async function setRole(teamId: string, workerId: string, role: "manager" | "member", _prev: TeamActionState): Promise<TeamActionState> {
  return asMember((w) => getDesk().setTeamRole(w, teamId, workerId, role));
}

export async function createProject(teamId: string, _prev: TeamActionState, form: FormData): Promise<TeamActionState> {
  return asMember(async (w) => {
    await getDesk().createTeamProject(w, teamId, text(form, "name"));
  });
}

export async function archiveProject(teamId: string, projectId: string, archived: boolean, _prev: TeamActionState): Promise<TeamActionState> {
  return asMember((w) => getDesk().archiveTeamProject(w, teamId, projectId, archived));
}

export async function assignTask(taskId: string, _prev: TeamActionState, form: FormData): Promise<TeamActionState> {
  return asMember(async (w) => {
    const workerId = text(form, "workerId");
    await getDesk().assignTeamTask(w, taskId, workerId || null);
    after(kickMonitor);
  });
}

export async function setTaskProject(taskId: string, _prev: TeamActionState, form: FormData): Promise<TeamActionState> {
  return asMember(async (w) => {
    await getDesk().setTeamTaskProject(w, taskId, text(form, "projectId") || null);
  });
}

export async function addComment(taskId: string, _prev: TeamActionState, form: FormData): Promise<TeamActionState> {
  return asMember(async (w) => {
    await getDesk().addTaskComment(w, taskId, text(form, "body"));
  });
}

/**
 * A private task for the team, posted as the person's own requester (their limits, their PayPal),
 * then paid on the usual page: /me/posted/<id>.
 */
export async function postTeamTask(teamId: string, _prev: TeamActionState, form: FormData): Promise<TeamActionState> {
  const poster = await posterFromSession({ create: true }).catch((error: unknown) => {
    if (error instanceof DeskError) return { error: error.message };
    throw error;
  });
  if (!poster) return { error: "Your session has ended. Sign in again." };
  if ("error" in poster) return { error: poster.error };
  const dollars = Number(text(form, "budget"));
  const hours = Number(text(form, "deadlineHours"));
  const input = {
    description: text(form, "description"),
    acceptanceCriteria: text(form, "criteria")
      .split("\n")
      .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim())
      .filter(Boolean),
    resultFormat: text(form, "resultFormat") || "photo",
    requiredAttributes: [],
    budget: Number.isFinite(dollars) ? Math.round(dollars * 100) : NaN,
    deadline: new Date(Date.now() + (Number.isFinite(hours) && hours > 0 ? hours : 48) * HOUR).toISOString(),
    reviewer: text(form, "reviewer") === "boreal" ? "boreal" : "requester",
    ...(text(form, "kind") === "remote" ? { kind: "remote" } : {}),
  };
  let taskId: string;
  try {
    ({ task: { id: taskId } } = await getDesk().postTeamTask(poster.requester!, teamId, input, {
      projectId: text(form, "projectId") || null,
      assigneeId: text(form, "assigneeId") || null,
    }));
  } catch (error) {
    if (error instanceof DeskError) return { error: readable(error.message) };
    console.error("[post team task] failed", error);
    return { error: "Something went wrong. Try again." };
  }
  after(kickMonitor);
  redirect(`/me/posted/${taskId}?posted=1`);
}

function readable(message: string): string {
  return message
    .replace(/\bdescription: Too small: expected string to have >=20 characters/g, "Describe the task in at least 20 characters")
    .replace(/\bacceptanceCriteria: Too small: expected array to have >=1 items/g, "Add at least one check")
    .replace(/\bacceptanceCriteria\.\d+: Too small: expected string to have >=5 characters/g, "Each check needs at least 5 characters")
    .replace(/\bbudget: [^;]*/g, "Enter the pay in dollars, like 5.00")
    .replace(/ (\d+) cents/g, (_m, cents: string) => ` $${(Number(cents) / 100).toFixed(2)}`);
}
