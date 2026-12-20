import { describe, expect, it } from "vitest";

import { budgetWithin, disputeDeposit, minimumPrice, priceOf, quoteFees } from "./fees";

describe("quoteFees", () => {
  it("gives the worker 80% of the price, boreal.work 20%, and adds the $0.50 processing fee", () => {
    expect(quoteFees(500)).toEqual({ price: 500, budget: 400, platformFee: 75, reviewFee: 25, serviceFee: 100, processingFee: 50, total: 550 });
    expect(quoteFees(1_000)).toEqual({ price: 1_000, budget: 800, platformFee: 150, reviewFee: 50, serviceFee: 200, processingFee: 50, total: 1_050 });
    expect(quoteFees(3_000)).toEqual({ price: 3_000, budget: 2_400, platformFee: 450, reviewFee: 150, serviceFee: 600, processingFee: 50, total: 3_050 });
  });

  it("keeps boreal.work's whole 20% as the platform part when the requester reviews", () => {
    expect(quoteFees(1_000, { reviewer: "requester" })).toEqual({ price: 1_000, budget: 800, platformFee: 200, reviewFee: 0, serviceFee: 200, processingFee: 50, total: 1_050 });
  });

  it("rounds in the worker's favour and always adds up to the price", () => {
    for (let price = 1; price <= 5_000; price += 7) {
      const q = quoteFees(price);
      expect(q.budget + q.platformFee + q.reviewFee).toBe(price);
      expect(q.budget).toBeGreaterThanOrEqual(price * 0.8);
      expect(q.platformFee).toBeGreaterThanOrEqual(0);
      expect(priceOf(q)).toBe(price);
    }
    expect(quoteFees(333).budget).toBe(267);
  });

  it("rejects fractional or non-positive prices", () => {
    expect(() => quoteFees(10.5)).toThrow(RangeError);
    expect(() => quoteFees(0)).toThrow(RangeError);
  });
});

describe("minimumPrice", () => {
  it("is $3 for remote tasks and $5 in person", () => {
    expect(minimumPrice("remote")).toBe(300);
    expect(minimumPrice("in_person")).toBe(500);
  });
});

describe("disputeDeposit", () => {
  it("caps the worker deposit at $1", () => {
    expect(disputeDeposit(5_000, "worker")).toBe(100);
  });

  it("applies the requester minimum", () => {
    expect(disputeDeposit(200, "requester")).toBe(50);
  });
});

describe("budgetWithin", () => {
  it("gives the task the most that fits with the processing fee", () => {
    expect(budgetWithin(760)).toBe(710);
    expect(quoteFees(710).total).toBe(760);
  });

  it("is null when even the processing fee doesn't fit", () => {
    expect(budgetWithin(50)).toBeNull();
    expect(budgetWithin(51)).toBe(1);
    expect(budgetWithin(0)).toBeNull();
    expect(budgetWithin(28)).toBeNull();
  });
});
