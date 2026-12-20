import { parsePoint } from "@/lib/place";

// Reads the /post form (PostForm) into post_task's input. Shared by posting a task and offering
// one to a worker you hire again, so both read the same fields the same way.

const HOUR = 3_600_000;

export function taskInputFromForm(form: FormData): { input: Record<string, unknown> } | { error: string } {
  const text = (name: string) => String(form.get(name) ?? "").trim();
  const dollars = Number(text("budget"));
  const hours = Number(text("deadlineHours"));
  const country = text("country").toUpperCase();
  // Optional: where the task is. A label alone isn't enough to check photos against, so the
  // point is required once a label is given, and the other way round.
  const kind = text("kind") === "remote" ? "remote" : "in_person";
  const placeLabel = kind === "remote" ? "" : text("placeLabel");
  const placePoint = kind === "remote" ? "" : text("placePoint");
  let place: { label: string; lat: number; lng: number; radiusM: number } | undefined;
  if (placeLabel || placePoint) {
    const point = parsePoint(placePoint);
    if (!placeLabel) return { error: "Add the place's address or name, as a worker would find it." };
    if (!point) return { error: "Paste the place's coordinates (latitude, longitude) or a Google Maps or OpenStreetMap link to it." };
    const radius = Number(text("placeRadius"));
    place = { label: placeLabel, ...point, radiusM: Number.isFinite(radius) && radius >= 25 ? Math.min(5_000, Math.round(radius)) : 150 };
  }
  return {
    input: {
      description: text("description"),
      ...(text("purpose") ? { purpose: text("purpose") } : {}),
      acceptanceCriteria: text("criteria")
        .split("\n")
        .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim())
        .filter(Boolean),
      kind,
      resultFormat: text("resultFormat"),
      requiredAttributes: [
        ...(form.get("adult") === "on" ? [{ attribute: "age_over_18" }] : []),
        ...(country ? [{ attribute: "residency", value: country }] : []),
      ],
      budget: Number.isFinite(dollars) ? Math.round(dollars * 100) : NaN,
      deadline: new Date(Date.now() + (Number.isFinite(hours) && hours > 0 ? hours : 72) * HOUR).toISOString(),
      reviewer: text("reviewer") === "boreal" ? "boreal" : "requester",
      // A short video, only for in-person photo tasks (the desk refuses it elsewhere).
      video: form.get("video") === "on" && kind === "in_person" && text("resultFormat") === "photo",
      ...(place ? { place } : {}),
    },
  };
}

/** The schema's field paths, in the words the form uses. */
export function readableTaskError(message: string): string {
  return message
    .replace(/\bdescription: Too small: expected string to have >=20 characters/g, "Describe the task in at least 20 characters")
    .replace(/\bpurpose: Too small: expected string to have >=10 characters/g, "Say what it's for in at least 10 characters, or leave it empty")
    .replace(/\bpurpose: Too big: expected string to have <=280 characters/g, "Keep what it's for to one sentence (280 characters)")
    .replace(/\bacceptanceCriteria: Too small: expected array to have >=1 items/g, "Add at least one check")
    .replace(/\bacceptanceCriteria: Too big: expected array to have <=10 items/g, "Use at most 10 checks")
    .replace(/\bacceptanceCriteria\.\d+: Too small: expected string to have >=5 characters/g, "Each check needs at least 5 characters")
    .replace(/\bbudget: [^;]*/g, "Enter the price in dollars, like 5.00")
    .replace(/\bresultFormat: [^;]*/g, "Choose what the worker sends back")
    .replace(/ (\d+) cents/g, (_m, cents: string) => ` $${(Number(cents) / 100).toFixed(2)}`);
}
