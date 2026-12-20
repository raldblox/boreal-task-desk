import { z } from "zod";

// What backs a photo result: where the task is, the word that proves a photo is fresh, and the
// record boreal.work's server makes of every file it receives. Nothing here is personal: a
// place is the task's, never the worker's home, and a capture record holds no identity.

/** Where a task is done. Workers' photos are checked against it. */
export const taskPlace = z.object({
  label: z.string().min(2).max(160).describe("The place as a worker would find it: an address or a landmark."),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  radiusM: z
    .number()
    .int()
    .min(25)
    .max(5_000)
    .default(150)
    .describe("How far from the point a photo may be taken, in metres. 150 by default; site checks start at 75 (POLICY.siteCheckRadiusM)."),
});
export type TaskPlace = z.infer<typeof taskPlace>;

/** A device's own reading of where it was, as the browser gave it. */
export interface DeviceFix {
  lat: number;
  lng: number;
  accuracyM: number;
  at: string;
}

/** What boreal.work's server recorded about one received file. */
export interface CaptureRecord {
  path: string;
  sha256: string;
  bytes: number;
  contentType: string;
  /** When the server received it: the time a worker can't set. */
  receivedAt: string;
  /** The phone's location when the photo was sent, if the worker allowed it. */
  device: DeviceFix | null;
  /** From the photo's own metadata, when it kept any. */
  takenAt: string | null;
  exifLocation: { lat: number; lng: number } | null;
}

/** The capture checks for a submission, worked out when it is handed in. */
export interface CaptureFinding {
  challengeWord: string | null;
  place: TaskPlace | null;
  /** Metres from the task's place, from the best location evidence; null without a place or a location. */
  distanceM: number | null;
  /** True inside the place's radius (allowing for the reading's accuracy), false outside, null when it can't be told. */
  inArea: boolean | null;
  /** Reasons a person should look before any verdict. Empty when the capture checks out. */
  concerns: string[];
}

/** Great-circle distance in metres. */
export function distanceM(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6_371_000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.min(1, Math.sqrt(h))));
}

/** A reading worse than this can't place anyone on a street. */
export const MAX_USEFUL_ACCURACY_M = 500;

const WORDS = [
  "amber", "anchor", "arrow", "birch", "canyon", "cedar", "comet", "coral", "delta", "ember", "falcon", "fern",
  "fjord", "glacier", "harbor", "heron", "island", "juniper", "kestrel", "lantern", "maple", "meadow", "mesa",
  "nimbus", "orbit", "otter", "pebble", "pine", "prairie", "quartz", "raven", "reef", "ridge", "river", "sable",
  "spruce", "summit", "tide", "timber", "tundra", "valley", "willow", "zephyr", "aurora", "boreal", "lumen",
];

/** A word and a number the worker writes on paper or shows on a screen in a photo (R4.3). */
export function challengeWord(random: (n: number) => number): string {
  return `${WORDS[random(WORDS.length)]}-${10 + random(90)}`;
}

/**
 * Checks a submission's capture records against the task: was the photo taken after the claim, and
 * where the task is. Never decides a verdict: a concern sends the result to a person (R5.5).
 */
export function captureFinding(
  task: { resultFormat: string; place: TaskPlace | null; challengeWord: string | null; claimedAt: Date | null },
  records: CaptureRecord[],
): CaptureFinding {
  const concerns: string[] = [];
  const photos = records.filter((r) => r.contentType.startsWith("image/"));
  let distance: number | null = null;
  let inArea: boolean | null = null;

  if (task.place && task.resultFormat === "photo") {
    const fixes = photos.flatMap((r) => (r.device && r.device.accuracyM <= MAX_USEFUL_ACCURACY_M ? [r.device] : []));
    const exif = photos.flatMap((r) => (r.exifLocation ? [r.exifLocation] : []));
    if (fixes.length > 0) {
      // The best reading: the one whose distance, less its accuracy, is smallest.
      const best = fixes.map((f) => ({ d: distanceM(task.place!, f), slack: f.accuracyM })).sort((x, y) => x.d - x.slack - (y.d - y.slack))[0]!;
      distance = best.d;
      inArea = best.d - Math.min(best.slack, 100) <= task.place.radiusM;
    } else if (exif.length > 0) {
      distance = Math.min(...exif.map((e) => distanceM(task.place!, e)));
      inArea = distance <= task.place.radiusM;
    }
    if (inArea === null) concerns.push("no usable location came with the photos, so where they were taken can't be checked");
    else if (!inArea) concerns.push(`the photos were sent ${distance} m from the task's place, outside its ${task.place.radiusM} m radius`);
  }

  if (task.claimedAt) {
    const before = photos.filter((r) => r.takenAt && new Date(r.takenAt).getTime() < task.claimedAt!.getTime() - 5 * 60_000);
    if (before.length > 0) concerns.push(`${before.length === 1 ? "a photo was" : `${before.length} photos were`} taken before the task was claimed, by the photo's own metadata`);
  }

  return { challengeWord: task.challengeWord, place: task.place, distanceM: distance, inArea, concerns };
}

/** The capture record in plain words, for the reviewer and the evidence pack. */
export function describeCapture(finding: CaptureFinding, records: CaptureRecord[], claimedAt: Date | null): string {
  const lines: string[] = [];
  if (finding.challengeWord) lines.push(`Challenge word issued at claim: ${finding.challengeWord}`);
  if (finding.place) lines.push(`Task's place: ${finding.place.label} (${finding.place.lat.toFixed(5)}, ${finding.place.lng.toFixed(5)}), radius ${finding.place.radiusM} m`);
  records.forEach((r, i) => {
    const parts = [`File ${i + 1}: ${r.contentType}, sha256 ${r.sha256.slice(0, 16)}…, received ${r.receivedAt}`];
    if (claimedAt) parts.push(`${Math.round((new Date(r.receivedAt).getTime() - claimedAt.getTime()) / 60_000)} min after the claim`);
    if (r.takenAt) parts.push(`photo metadata says taken ${r.takenAt}`);
    if (r.device) parts.push(`phone location ${r.device.lat.toFixed(5)}, ${r.device.lng.toFixed(5)} (±${Math.round(r.device.accuracyM)} m)`);
    else parts.push("no phone location");
    lines.push(parts.join("; "));
  });
  if (finding.distanceM !== null) lines.push(`Distance from the task's place: ${finding.distanceM} m (${finding.inArea ? "inside" : "outside"} the radius)`);
  if (finding.concerns.length) lines.push(`Concerns: ${finding.concerns.join("; ")}`);
  return lines.join("\n");
}
