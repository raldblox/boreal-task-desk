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

describe("the price split", () => {
  it("reads 80/20 with the processing fee on top", async () => {
    const { PRICE_SPLIT, MINIMUM_PRICES } = await import("./fees");
    expect(PRICE_SPLIT).toBe("80% to the worker, 20% to boreal.work, plus a $0.50 processing fee per task");
    expect(MINIMUM_PRICES).toBe("$3.00 remote, $5.00 in person");
  });
});
