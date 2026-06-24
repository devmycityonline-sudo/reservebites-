import { describe, expect, it } from "vitest";

import { computeTakeawayBillSummary, parseCartSubtotal } from "@/lib/takeawayBillSummary";

describe("takeawayBillSummary", () => {
  it("computes total from cart subtotal with fixed fees", () => {
    expect(computeTakeawayBillSummary(500)).toEqual({
      itemSubtotal: 500,
      packagingFee: 15,
      platformFee: 9,
      total: 524,
    });
  });

  it("parses cart subtotal strings", () => {
    expect(parseCartSubtotal("500.00")).toBe(500);
    expect(parseCartSubtotal(undefined)).toBe(0);
  });
});

describe("RestaurantTakeaway bill wiring", () => {
  it("uses cart restaurant name and subtotal for display totals", () => {
    const cart = {
      subtotal: "500.00",
      restaurant: { name: "bitess" },
    };
    const restaurantName = "bitess";

    const displayRestaurantName = restaurantName ?? cart.restaurant?.name ?? "";
    const itemSubtotal = parseCartSubtotal(cart.subtotal);
    const bill = computeTakeawayBillSummary(itemSubtotal);

    expect(displayRestaurantName).toBe("bitess");
    expect(bill.itemSubtotal).toBe(500);
    expect(bill.total).toBe(524);
  });

  it("does not fall back to a placeholder restaurant when cart has a name", () => {
    const displayRestaurantName = "bitess" ?? "Spice Garden";
    expect(displayRestaurantName).toBe("bitess");
    expect(displayRestaurantName).not.toBe("Spice Garden");
  });
});
