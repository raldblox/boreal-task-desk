import { describe, expect, it } from "vitest";

import { captureFinding, type CaptureRecord } from "./capture";
import { minimumPrice } from "./fees";
import { kindProblem } from "./kind";
import { POLICY } from "./policy";
import { postTaskInput } from "./schemas";
import { TASK_TEMPLATES } from "./templates";

// Launch plan, Dec 19, 2026: site checks at 75 m, photo metadata kept, and the 8 templates.

const PLACE = { label: "Site", lat: 10, lng: 120, radiusM: POLICY.siteCheckRadiusM };
/** A point `metres` north of the place (1° of latitude is about 111,195 m). */
const north = (metres: number) => ({ lat: PLACE.lat + metres / 111_195, lng: PLACE.lng });

function record(at: { lat: number; lng: number }, accuracyM: number, extra: Partial<CaptureRecord> = {}): CaptureRecord {
  return {
    path: "submissions/t/a.jpg",
    sha256: "x",
    bytes: 1,
    contentType: "image/jpeg",
    receivedAt: "2026-12-20T10:00:00Z",
    device: { ...at, accuracyM, at: "2026-12-20T10:00:00Z" },
    takenAt: null,
    exifLocation: null,
    ...extra,
  };
}

const task = { resultFormat: "photo", place: PLACE, challengeWord: "heron-42", claimedAt: new Date("2026-12-20T09:00:00Z") };

describe("site checks at 75 m", () => {
  it("passes a photo 170 m away with a ±100 m reading and flags one 180 m away", () => {
    expect(POLICY.siteCheckRadiusM).toBe(75);
    expect(captureFinding(task, [record(north(170), 100)])).toMatchObject({ inArea: true, concerns: [] });
    const far = captureFinding(task, [record(north(180), 100)]);
    expect(far.inArea).toBe(false);
    expect(far.concerns[0]).toMatch(/outside its 75 m radius/);
  });
});

describe("photo metadata", () => {
  it("flags a photo whose own time is before the claim", () => {
    const old = record(north(10), 10, { takenAt: "2026-12-19T18:00:00Z" });
    expect(captureFinding(task, [old]).concerns).toEqual(["a photo was taken before the task was claimed, by the photo's own metadata"]);
    const fresh = record(north(10), 10, { takenAt: "2026-12-20T09:30:00Z" });
    expect(captureFinding(task, [fresh]).concerns).toEqual([]);
  });

  it("uses the photo's own location when the phone sent none", () => {
    const noFix = { ...record(north(0), 10), device: null, exifLocation: north(40) };
    expect(captureFinding(task, [noFix])).toMatchObject({ inArea: true, distanceM: 40 });
  });
});

describe("video", () => {
  it("can be asked for only on in-person photo tasks", () => {
    expect(kindProblem({ kind: "in_person", resultFormat: "photo", video: true })).toBeNull();
    expect(kindProblem({ kind: "remote", resultFormat: "text", video: true })).toMatch(/video/);
    expect(kindProblem({ kind: "in_person", resultFormat: "text", video: true })).toMatch(/video/);
  });
});

describe("the 8 launch templates", () => {
  it("has 8, each postable as written, with a suggested range at or above the minimum", () => {
    expect(TASK_TEMPLATES).toHaveLength(8);
    for (const t of TASK_TEMPLATES) {
      expect(t.suggested.min).toBeGreaterThanOrEqual(minimumPrice(t.kind));
      expect(t.suggested.max).toBeGreaterThanOrEqual(t.suggested.min);
      const parsed = postTaskInput.safeParse({
        description: t.brief,
        acceptanceCriteria: t.acceptanceCriteria,
        kind: t.kind,
        resultFormat: t.resultFormat,
        budget: t.suggested.min,
        deadline: "2026-12-22T00:00:00Z",
        video: t.video === "required",
      });
      expect(parsed.success, t.id).toBe(true);
      expect(kindProblem({ kind: t.kind, resultFormat: t.resultFormat, video: t.video === "required" })).toBeNull();
      if (t.siteCheck) expect(t.video).toBe("required");
    }
  });

  it("names no country, city, person or platform", () => {
    const text = JSON.stringify(TASK_TEMPLATES);
    expect(text).not.toMatch(/Philippines|Manila|Mandaue|Cebu|peso|₱|Mechanical Turk|Prolific|Rald/i);
  });
});
