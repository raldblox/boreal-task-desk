import { describe, expect, it } from "vitest";

import { serviceFeeCovers, serviceFeeParts } from "./fees";

describe("what the service fee covers", () => {
  it("names PayPal's processing only where PayPal is on", () => {
    expect(serviceFeeCovers(true)).toMatch(/PayPal/);
    expect(serviceFeeCovers(false)).not.toMatch(/PayPal/);
    expect(serviceFeeCovers(false)).toMatch(/Concordium/);
    expect(serviceFeeParts(false).join(" ")).not.toMatch(/PayPal/);
  });
});
