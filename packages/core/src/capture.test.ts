import { describe, expect, it } from "vitest";

import { type CaptureRecord, captureFinding, challengeWord, distanceM } from "./capture";

const place = { label: "Warehouse, Mandaue", lat: 10.3236, lng: 123.9447, radiusM: 150 };
const claimedAt = new Date("2026-12-01T02:00:00Z");
const photo = (device: CaptureRecord["device"], extra: Partial<CaptureRecord> = {}): CaptureRecord => ({
  path: "submissions/t/1.jpg",
  sha256: "a".repeat(64),
  bytes: 1000,
  contentType: "image/jpeg",
  receivedAt: "2026-12-01T02:30:00Z",
  device,
  takenAt: null,
  exifLocation: null,
  ...extra,
});
const fix = (lat: number, lng: number, accuracyM = 10) => ({ lat, lng, accuracyM, at: "2026-12-01T02:29:00Z" });

describe("capture checks", () => {
  it("measures distance on the globe", () => {
    expect(distanceM(place, place)).toBe(0);
    // About 111 m per 0.001 degree of latitude.
    expect(distanceM(place, { lat: place.lat + 0.001, lng: place.lng })).toBeGreaterThan(105);
    expect(distanceM(place, { lat: place.lat + 0.001, lng: place.lng })).toBeLessThan(117);
  });

  it("passes a photo sent from inside the radius", () => {
    const f = captureFinding({ resultFormat: "photo", place, challengeWord: "river-42", claimedAt }, [photo(fix(place.lat + 0.0005, place.lng))]);
    expect(f.inArea).toBe(true);
    expect(f.concerns).toEqual([]);
  });

  it("raises a concern for a photo sent from far away, or with no location", () => {
    const far = captureFinding({ resultFormat: "photo", place, challengeWord: null, claimedAt }, [photo(fix(place.lat + 0.05, place.lng))]);
    expect(far.inArea).toBe(false);
    expect(far.concerns[0]).toMatch(/outside its 150 m radius/);
    const none = captureFinding({ resultFormat: "photo", place, challengeWord: null, claimedAt }, [photo(null)]);
    expect(none.inArea).toBeNull();
    expect(none.concerns[0]).toMatch(/no usable location/);
    // A reading too vague to place anyone counts as none.
    const vague = captureFinding({ resultFormat: "photo", place, challengeWord: null, claimedAt }, [photo(fix(place.lat, place.lng, 2_000))]);
    expect(vague.inArea).toBeNull();
  });

  it("allows for a reading's accuracy, up to 100 m", () => {
    const edge = captureFinding({ resultFormat: "photo", place, challengeWord: null, claimedAt }, [photo(fix(place.lat + 0.0018, place.lng, 60))]);
    expect(edge.inArea).toBe(true);
  });

  it("flags a photo whose own metadata dates it before the claim", () => {
    const f = captureFinding({ resultFormat: "photo", place: null, challengeWord: null, claimedAt }, [photo(null, { takenAt: "2026-11-30T09:00:00Z" })]);
    expect(f.concerns[0]).toMatch(/before the task was claimed/);
  });

  it("checks nothing about place for a task with none", () => {
    expect(captureFinding({ resultFormat: "photo", place: null, challengeWord: null, claimedAt }, [photo(null)]).concerns).toEqual([]);
  });

  it("issues words like river-42", () => {
    expect(challengeWord((n) => n - 1)).toMatch(/^[a-z]+-\d{2}$/);
  });
});
