"use server";

import { templateById } from "@boreal/core";
import { DeskError } from "@boreal/desk";
import { redirect } from "next/navigation";
import { after } from "next/server";

import type { ActionState } from "@/app/actions";
import { parsePoint } from "@/lib/place";
import { readableTaskError } from "@/lib/task-form";
import { getDesk } from "@/server/desk";
import { kickMonitor } from "@/server/monitor";
import { posterFromSession } from "@/server/poster";

const HOUR = 3_600_000;
const DEADLINE_HOURS = 72;

/**
 * /check: a site check is an ordinary in-person task, posted by the person's own requester the
 * way /post does it, with the template's checks plus their questions. They pay on /me/posted/{id}.
 */
export async function orderSiteCheck(_prev: ActionState, form: FormData): Promise<ActionState> {
  const text = (name: string) => String(form.get(name) ?? "").trim();
  const poster = await posterFromSession({ create: true }).catch((error: unknown) => {
    if (error instanceof DeskError) return { error: error.message };
    throw error;
  });
  if (!poster) return { error: "Your session has ended. Sign in again." };
  if ("error" in poster) return { error: poster.error };

  const template = templateById(text("template"));
  if (!template?.siteCheck) return { error: "Choose what kind of check you want." };

  const address = text("address");
  if (address.length < 2) return { error: "Add the address, as someone would find it." };
  const point = parsePoint(text("point"));
  if (!point) return { error: "Add the pin: coordinates like 10.3236, 123.9447, or a link from Google Maps or OpenStreetMap." };
  const radius = Number(text("radius"));
  const radiusM = Number.isFinite(radius) && radius >= 25 ? Math.min(5_000, Math.round(radius)) : 75;

  const dollars = Number(text("price"));
  if (!Number.isFinite(dollars) || dollars <= 0) return { error: "Enter your price in dollars, like 30." };
  const budget = Math.round(dollars * 100);

  const questions = form
    .getAll("question")
    .map((q) => String(q).trim())
    .filter(Boolean)
    .slice(0, 3);
  if (questions.some((q) => q.length < 5)) return { error: "Each question needs at least 5 characters." };
  const lookFor = text("lookFor");

  const description = [
    `${template.title} at ${address}.`,
    lookFor || template.summary,
    questions.length ? `Questions to answer:\n${questions.map((q, i) => `${i + 1}. ${q}`).join("\n")}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  const input = {
    description,
    acceptanceCriteria: [...template.acceptanceCriteria, ...questions.map((q) => `Answers the question: ${q}`)],
    kind: "in_person",
    resultFormat: "photo",
    video: true,
    reviewer: "boreal",
    requiredAttributes: [],
    budget,
    deadline: new Date(Date.now() + DEADLINE_HOURS * HOUR).toISOString(),
    place: { label: address, ...point, radiusM },
  };

  let taskId: string;
  try {
    ({ task: { id: taskId } } = await getDesk().postTask(poster.requester!, input));
  } catch (error) {
    if (error instanceof DeskError) return { error: readableTaskError(error.message) };
    console.error("[site check] failed", error);
    return { error: "Something went wrong. Try again." };
  }
  after(kickMonitor);
  redirect(`/me/posted/${taskId}?posted=1`);
}

