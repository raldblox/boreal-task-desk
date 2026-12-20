import { describe, expect, it } from "vitest";

import { isoFromExif, readPhotoMeta } from "./exif";

/** Builds a minimal JPEG with an EXIF block: DateTimeOriginal and a GPS position, in either byte order. */
function jpegWithExif({ little, date, lat, lng }: { little: boolean; date: string; lat: [number, number, number, "N" | "S"]; lng: [number, number, number, "E" | "W"] }) {
  const tiff: number[] = [];
  const u16 = (v: number) => (little ? [v & 0xff, v >> 8] : [v >> 8, v & 0xff]);
  const u32 = (v: number) => (little ? [v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, v >>> 24] : [v >>> 24, (v >> 16) & 0xff, (v >> 8) & 0xff, v & 0xff]);
  const entry = (tag: number, type: number, count: number, value: number[]) => [...u16(tag), ...u16(type), ...u32(count), ...value];
  // Layout (offsets from the TIFF header): 8 IFD0 (2 entries), 38 EXIF IFD (1 entry), 56 GPS IFD (4 entries),
  // 110 date string (20 bytes), 130 lat rationals (24), 154 lng rationals (24).
  tiff.push(...(little ? [0x49, 0x49] : [0x4d, 0x4d]), ...u16(42), ...u32(8));
  tiff.push(...u16(2), ...entry(0x8769, 4, 1, u32(38)), ...entry(0x8825, 4, 1, u32(56)), ...u32(0));
  tiff.push(...u16(1), ...entry(0x9003, 2, 20, u32(110)), ...u32(0));
  const ref = (c: string) => [c.charCodeAt(0), 0, 0, 0];
  tiff.push(...u16(4), ...entry(1, 2, 2, ref(lat[3])), ...entry(2, 5, 3, u32(130)), ...entry(3, 2, 2, ref(lng[3])), ...entry(4, 5, 3, u32(154)), ...u32(0));
  tiff.push(...[...date].map((c) => c.charCodeAt(0)), 0);
  const rat = (n: number, d: number) => [...u32(n), ...u32(d)];
  tiff.push(...rat(lat[0], 1), ...rat(lat[1], 1), ...rat(lat[2] * 100, 100));
  tiff.push(...rat(lng[0], 1), ...rat(lng[1], 1), ...rat(lng[2] * 100, 100));
  const app1 = [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff];
  const bytes = [0xff, 0xd8, 0xff, 0xe1, (app1.length + 2) >> 8, (app1.length + 2) & 0xff, ...app1, 0xff, 0xda, 0, 2];
  return new Uint8Array(bytes).buffer;
}

describe("reading a photo's own time and place", () => {
  it("reads DateTimeOriginal and GPS from a little-endian EXIF block", () => {
    const meta = readPhotoMeta(jpegWithExif({ little: true, date: "2026:12:20 09:15:02", lat: [51, 30, 26.46, "N"], lng: [0, 7, 39.6, "W"] }));
    expect(meta.takenAt).toBe("2026-12-20T09:15:02.000Z");
    expect(meta.lat).toBeCloseTo(51.507350, 5);
    expect(meta.lng).toBeCloseTo(-0.1276667, 5);
  });

  it("reads a big-endian block and southern latitudes", () => {
    const meta = readPhotoMeta(jpegWithExif({ little: false, date: "2026:01:02 03:04:05", lat: [33, 52, 7.68, "S"], lng: [151, 12, 33.48, "E"] }));
    expect(meta.takenAt).toBe("2026-01-02T03:04:05.000Z");
    expect(meta.lat).toBeCloseTo(-33.8688, 4);
    expect(meta.lng).toBeCloseTo(151.2093, 4);
  });

  it("reads nothing from a photo without EXIF, or from junk, and never throws", () => {
    expect(readPhotoMeta(new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0, 2]).buffer)).toEqual({ takenAt: null, lat: null, lng: null });
    expect(readPhotoMeta(new Uint8Array([1, 2, 3]).buffer)).toEqual({ takenAt: null, lat: null, lng: null });
    expect(readPhotoMeta(new ArrayBuffer(0))).toEqual({ takenAt: null, lat: null, lng: null });
  });

  it("applies the camera's offset when it gives one", () => {
    expect(isoFromExif("2026:12:20 17:00:00", "+08:00")).toBe("2026-12-20T09:00:00.000Z");
    expect(isoFromExif("not a date")).toBeNull();
  });
});
