import { describe, expect, it } from "vitest";

import { parsePoint } from "./place";

describe("parsePoint", () => {
  it("reads plain coordinates and map links", () => {
    expect(parsePoint("10.3236, 123.9447")).toEqual({ lat: 10.3236, lng: 123.9447 });
    expect(parsePoint("14.5995 120.9842")).toEqual({ lat: 14.5995, lng: 120.9842 });
    expect(parsePoint("https://www.google.com/maps/place/X/@14.5547,121.0244,17z/data=abc")).toEqual({ lat: 14.5547, lng: 121.0244 });
    expect(parsePoint("https://maps.google.com/?q=14.5547,121.0244")).toEqual({ lat: 14.5547, lng: 121.0244 });
    expect(parsePoint("https://maps.apple.com/?ll=-33.8688,151.2093")).toEqual({ lat: -33.8688, lng: 151.2093 });
    expect(parsePoint("https://www.openstreetmap.org/?mlat=10.3&mlon=123.9#map=18/10.3/123.9")).toEqual({ lat: 10.3, lng: 123.9 });
  });

  it("refuses what isn't a point", () => {
    expect(parsePoint("")).toBeNull();
    expect(parsePoint("Mandaue City")).toBeNull();
    expect(parsePoint("95, 10")).toBeNull();
    expect(parsePoint("0, 0")).toBeNull();
  });
});
