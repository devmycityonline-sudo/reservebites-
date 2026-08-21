import { describe, expect, it } from "vitest";

import { getRestaurantMenuEmptyStateCopy, getRestaurantCartEmptyState } from "@/lib/restaurantMenuEmptyState";

describe("getRestaurantMenuEmptyStateCopy", () => {
  it("shows a friendly empty menu message when the branch has no items", () => {
    expect(getRestaurantMenuEmptyStateCopy(0, "all")).toEqual({
      title: "No menu items yet",
      subtitle: "This branch hasn't added dishes yet — check back soon.",
      showResetFilter: false,
    });
  });

  it("offers a reset when a diet filter hides every item", () => {
    expect(getRestaurantMenuEmptyStateCopy(12, "veg")).toEqual({
      title: "No veg items in this menu",
      subtitle: "Try switching the diet filter to see more dishes.",
      showResetFilter: true,
    });
  });

  it("does not offer reset when all items are already visible", () => {
    expect(getRestaurantMenuEmptyStateCopy(12, "all").showResetFilter).toBe(false);
  });
});

describe("getRestaurantCartEmptyState", () => {
  it("returns loading while menu items are still being fetched", () => {
    expect(getRestaurantCartEmptyState(0, true)).toEqual({ status: "loading" });
    expect(getRestaurantCartEmptyState(12, true)).toEqual({ status: "loading" });
  });

  it("matches the main menu empty message when the branch has no items", () => {
    expect(getRestaurantCartEmptyState(0, false)).toEqual({
      status: "no_menu",
      message: "This branch hasn't added dishes yet — check back soon.",
    });
  });

  it("keeps the add-items prompt when the menu has items but the cart is empty", () => {
    expect(getRestaurantCartEmptyState(8, false)).toEqual({
      status: "empty_cart",
      message: "Add items from the menu to get started.",
    });
  });
});
