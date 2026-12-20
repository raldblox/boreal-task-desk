import { describe, expect, it } from "vitest";

import { firstSignInLanding } from "./landing";

describe("where a sign-in lands", () => {
  const at = Date.parse("2026-12-20T10:00:00Z");
  it("sends a brand-new worker to the welcome screen", () => {
    expect(firstSignInLanding({ createdAt: new Date(at - 5_000) }, "/tasks", at)).toBe("/welcome");
  });
  it("keeps a new worker's own destination, such as a shared task", () => {
    expect(firstSignInLanding({ createdAt: new Date(at - 5_000) }, "/tasks/abc", at)).toBe("/tasks/abc");
  });
  it("sends a returning worker where they were headed", () => {
    expect(firstSignInLanding({ createdAt: new Date(at - 86_400_000) }, "/tasks", at)).toBe("/tasks");
  });
});
