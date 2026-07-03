import { describe, expect, it } from "vitest";

import {
  defaultRedemptionRules,
  maxRedeemablePoints,
  normalizeRedeemPoints,
} from "@/lib/loyaltyCheckout";

describe("loyaltyCheckout", () => {
  it("caps redemption at configured percent of payable", () => {
    const rules = {
      ...defaultRedemptionRules,
      max_redeem_percent_of_order: "0.5",
      point_value_inr: "1",
    };
    expect(maxRedeemablePoints(400, 500, rules)).toBe(200);
  });

  it("respects configured minimum and increment", () => {
    const rules = {
      ...defaultRedemptionRules,
      min_redeem_points: 100,
      redeem_increment: 50,
    };
    expect(maxRedeemablePoints(1000, 80, rules)).toBe(0);
    expect(normalizeRedeemPoints(130, 1000, 500, rules)).toBe(100);
  });

  it("uses live point value for cap calculation", () => {
    const rules = {
      ...defaultRedemptionRules,
      point_value_inr: "2",
      max_redeem_percent_of_order: "0.5",
      min_redeem_points: 50,
      redeem_increment: 50,
    };
    expect(maxRedeemablePoints(200, 500, rules)).toBe(50);
  });
});
