import { describe, expect, it } from "vitest";
import { calculatePriceSats, PricingPolicy } from "../src/index.ts";

describe("calculatePriceSats", () => {
  it("handles per_play", () => {
    const policy: PricingPolicy = { kind: "per_play", priceSats: 50 };
    expect(calculatePriceSats(policy, 3)).toBe(150);
  });

  it("handles per_second with minimum", () => {
    const policy: PricingPolicy = {
      kind: "per_second",
      pricePerSecond: 2,
      minSeconds: 30,
    };
    expect(calculatePriceSats(policy, 10)).toBe(60); // minSeconds applied
  });

  it("handles flat", () => {
    const policy: PricingPolicy = { kind: "flat", priceSats: 200 };
    expect(calculatePriceSats(policy, 10)).toBe(200);
  });
});
