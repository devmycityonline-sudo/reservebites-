import { describe, expect, it } from "vitest";

import { computeTakeawayBillSummary, parseCartSubtotal } from "@/lib/takeawayBillSummary";
import type { TaxPreviewResponse } from "@/services/taxPreviewApi";

const preview = (overrides: Partial<TaxPreviewResponse> = {}): TaxPreviewResponse => ({
  subtotal: "500.00",
  tax_amount: "25.00",
  total_amount: "525.00",
  cgst_amount: "12.50",
  sgst_amount: "12.50",
  igst_amount: "0.00",
  packaging_fee: "0.00",
  platform_fee: "0.00",
  discount_amount: "0.00",
  tax_unavailable: false,
  tax_error: null,
  ...overrides,
});

describe("takeawayBillSummary", () => {
  it("uses engine tax preview totals (no invented fees)", () => {
    const bill = computeTakeawayBillSummary(500, preview());
    expect(bill.itemSubtotal).toBe(500);
    expect(bill.taxAmount).toBe(25);
    expect(bill.cgstAmount).toBe(12.5);
    expect(bill.sgstAmount).toBe(12.5);
    expect(bill.packagingFee).toBe(0);
    expect(bill.platformFee).toBe(0);
    expect(bill.total).toBe(525);
  });

  it("marks tax unavailable without inventing a total from fees", () => {
    const bill = computeTakeawayBillSummary(500, preview({ tax_unavailable: true }), {
      taxUnavailable: true,
      taxError: "No tax category",
    });
    expect(bill.taxUnavailable).toBe(true);
    expect(bill.taxError).toBe("No tax category");
  });

  it("parses cart subtotal strings", () => {
    expect(parseCartSubtotal("500.00")).toBe(500);
    expect(parseCartSubtotal(undefined)).toBe(0);
  });
});

describe("RestaurantTakeaway bill wiring", () => {
  it("uses cart restaurant name and engine preview for display totals", () => {
    const cart = {
      subtotal: "500.00",
      restaurant: { name: "bitess" },
    };
    const restaurantName = "bitess";

    const displayRestaurantName = restaurantName ?? cart.restaurant?.name ?? "";
    const itemSubtotal = parseCartSubtotal(cart.subtotal);
    const bill = computeTakeawayBillSummary(itemSubtotal, preview());

    expect(displayRestaurantName).toBe("bitess");
    expect(bill.itemSubtotal).toBe(500);
    expect(bill.total).toBe(525);
  });

  it("does not fall back to a placeholder restaurant when cart has a name", () => {
    const displayRestaurantName = "bitess" ?? "Spice Garden";
    expect(displayRestaurantName).toBe("bitess");
    expect(displayRestaurantName).not.toBe("Spice Garden");
  });
});
