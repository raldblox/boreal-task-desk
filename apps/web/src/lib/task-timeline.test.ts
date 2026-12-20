import { describe, expect, it } from "vitest";

import { timelineEnd, timelineSteps, whoActsNext } from "./task-timeline";

describe("who acts next", () => {
  it("names the buyer when they review", () => {
    expect(whoActsNext("submitted", "buyer", "requester")).toBe("you review it within 24 hours");
    expect(whoActsNext("submitted", "worker", "requester")).toBe("the buyer reviews it within 24 hours");
  });
  it("names boreal.work's reviewer by default", () => {
    expect(whoActsNext("submitted", "buyer")).toBe("boreal.work's reviewer");
    expect(whoActsNext("submitted", "worker", "boreal")).toBe("boreal.work's reviewer");
  });
  it("says a worker claims an open task", () => {
    expect(whoActsNext("open", "buyer")).toBe("a worker claims it");
  });
  it("speaks to each viewpoint", () => {
    expect(whoActsNext("claimed", "worker")).toContain("you send");
    expect(whoActsNext("claimed", "buyer")).toContain("the worker sends");
  });
  it("has nothing next once a task has ended", () => {
    for (const s of ["refused", "cancelled", "expired", "final_pass", "final_fail"] as const) {
      expect(whoActsNext(s, "buyer")).toBeNull();
      expect(timelineEnd(s, "worker")).not.toBeNull();
    }
  });
});

describe("timeline steps", () => {
  it("marks earlier steps done and later ones upcoming", () => {
    const steps = timelineSteps("claimed");
    expect(steps.map((s) => s.state)).toEqual(["done", "done", "done", "current", "upcoming", "upcoming", "upcoming"]);
  });
  it("has exactly one current step while a task is moving", () => {
    expect(timelineSteps("submitted").filter((s) => s.state === "current")).toHaveLength(1);
  });
  it("finishes every step when paid", () => {
    expect(timelineSteps("final_pass").every((s) => s.state === "done")).toBe(true);
  });
  it("stops a refused task at its check", () => {
    const steps = timelineSteps("refused");
    expect(steps[1]).toMatchObject({ state: "stopped", label: "Refused" });
    expect(steps[2]!.state).toBe("upcoming");
  });
});
