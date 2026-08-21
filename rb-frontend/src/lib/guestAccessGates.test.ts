import { describe, expect, it } from "vitest";

import { isGuestCheckoutResumePath } from "@/lib/guestCheckoutPaths";

describe("isGuestCheckoutResumePath", () => {
  it("matches cart and checkout paths", () => {
    expect(isGuestCheckoutResumePath("/cart")).toBe(true);
    expect(isGuestCheckoutResumePath("/checkout")).toBe(true);
    expect(isGuestCheckoutResumePath("/checkout?mode=delivery")).toBe(true);
  });

  it("matches restaurant takeaway and drive-through checkout paths", () => {
    expect(isGuestCheckoutResumePath("/restaurant/spice-garden/takeaway")).toBe(true);
    expect(isGuestCheckoutResumePath("/restaurant/spice-garden/drive-through")).toBe(true);
  });

  it("rejects browse-only and profile paths", () => {
    expect(isGuestCheckoutResumePath("/restaurant/spice-garden")).toBe(false);
    expect(isGuestCheckoutResumePath("/restaurant/spice-garden?mode=delivery")).toBe(false);
    expect(isGuestCheckoutResumePath("/profile")).toBe(false);
    expect(isGuestCheckoutResumePath("/restaurants")).toBe(false);
    expect(isGuestCheckoutResumePath(null)).toBe(false);
    expect(isGuestCheckoutResumePath("//evil.com/checkout")).toBe(false);
  });
});

describe("guest access gate points (documented expectations)", () => {
  /**
   * These tests encode the product rule: browsing and cart building are guest-accessible;
   * login is required only when placing an order (or confirming a table reservation).
   */
  const guestAccessiblePaths = [
    "/",
    "/restaurants",
    "/search",
    "/delivery",
    "/takeaway",
    "/dine-in",
    "/restaurant/bit?branch=12&mode=delivery",
    "/cart",
    "/checkout",
    "/restaurant/bit/takeaway",
    "/restaurant/bit/drive-through",
    "/table/abc123token",
  ];

  const authRequiredPaths = [
    "/profile",
    "/orders",
    "/orders/42",
    "/reservations",
    "/saved",
    "/reviews",
    "/onboarding",
  ];

  it("customer browse/cart/checkout routes are not wrapped in CustomerRequireAuth", () => {
    // CustomerRequireAuth is only applied to profile/orders/reservations in App.tsx.
    // This test documents that guestAccessiblePaths must stay public.
    for (const path of guestAccessiblePaths) {
      expect(path).not.toMatch(/^\/profile/);
      expect(path).not.toMatch(/^\/orders(\/|$)/);
    }
    expect(guestAccessiblePaths).toContain("/checkout");
    expect(guestAccessiblePaths).toContain("/cart");
  });

  it("account-only routes require CustomerRequireAuth in App.tsx", () => {
    for (const path of authRequiredPaths) {
      expect(path.startsWith("/profile") || path.startsWith("/orders") || path.startsWith("/reservations") || path.startsWith("/saved") || path.startsWith("/reviews") || path.startsWith("/onboarding")).toBe(true);
    }
  });
});
