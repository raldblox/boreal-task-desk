import { describe, expect, it } from "vitest";

import { addPicks, distanceLabel, distanceM, removePick, withinPlace } from "./capture";

describe("the capture flow", () => {
  it("measures distance the way the desk does, in metres", () => {
    const place = { lat: 51.5, lng: -0.12 };
    const d = distanceM(place, { lat: 51.5 + 40 / 111_195, lng: -0.12 });
    expect(d).toBeGreaterThan(39);
    expect(d).toBeLessThan(41);
    expect(distanceLabel(d)).toBe("40 m");
    expect(distanceLabel(1_234)).toBe("1.2 km");
    expect(distanceLabel(2)).toBe("5 m");
  });

  it("counts a ±100 m fix inside a 75 m radius at 170 m, outside at 180 m, as the desk does", () => {
    expect(withinPlace(170, 75, 100)).toBe(true);
    expect(withinPlace(180, 75, 100)).toBe(false);
    expect(withinPlace(180, 75, 5_000)).toBeNull();
  });

  it("keeps picked photos across picks, up to four, and removes one", () => {
    const first = addPicks([], ["a", "b", "c"], 4);
    expect(first).toEqual({ kept: ["a", "b", "c"], dropped: 0 });
    const second = addPicks(first.kept, ["d", "e"], 4);
    expect(second).toEqual({ kept: ["a", "b", "c", "d"], dropped: 1 });
    expect(removePick(second.kept, 1)).toEqual(["a", "c", "d"]);
  });
});
