import { distanceM, MAX_USEFUL_ACCURACY_M } from "@boreal/core";

// The capture flow's small rules, apart from the page so they can be tested: how far the worker
// is from the place, and the photos they've picked (kept in memory, so a failed upload loses nothing).

/** Metres between two points: the same measure the desk checks photos with. */
export { distanceM };

/** "You're 40 m away", "You're 1.2 km away", rounded the way a person reads it. */
export function distanceLabel(m: number): string {
  if (m < 1_000) return `${Math.max(5, Math.round(m / 5) * 5)} m`;
  return `${(m / 1_000).toFixed(m < 10_000 ? 1 : 0)} km`;
}

/**
 * Whether a fix puts the worker inside the place's radius, allowing for the fix's own accuracy, as
 * the desk judges it; null when the fix is too rough to tell.
 */
export function withinPlace(distance: number, radiusM: number, accuracyM: number): boolean | null {
  if (accuracyM > MAX_USEFUL_ACCURACY_M) return null;
  return distance - Math.max(accuracyM, 0) <= radiusM;
}

/** Adds newly picked photos after the ones already kept, up to `max`; the extras are dropped. */
export function addPicks<T>(kept: readonly T[], picked: readonly T[], max: number): { kept: T[]; dropped: number } {
  const next = [...kept, ...picked];
  return { kept: next.slice(0, max), dropped: Math.max(0, next.length - max) };
}

/** Removes the photo at `index`. */
export function removePick<T>(kept: readonly T[], index: number): T[] {
  return kept.filter((_, i) => i !== index);
}
