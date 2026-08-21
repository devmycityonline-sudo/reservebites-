import { describe, expect, it } from "vitest";

import {
  formatRestaurantRatingSummary,
  hasRestaurantReviews,
  restaurantRatingValue,
  shouldShowRestaurantReviewsSection,
} from "@/lib/restaurantRating";

describe("restaurantRating", () => {
  it("treats zero reviews as no rating", () => {
    expect(hasRestaurantReviews(null, 0)).toBe(false);
    expect(formatRestaurantRatingSummary(null, 0)).toEqual({
      hasReviews: false,
      avgText: "",
      countText: "No reviews yet",
    });
  });

  it("formats average and count when reviews exist", () => {
    expect(formatRestaurantRatingSummary(4.2, 37)).toEqual({
      hasReviews: true,
      avgText: "4.2",
      countText: "(37 reviews)",
    });
    expect(formatRestaurantRatingSummary(5, 1)).toEqual({
      hasReviews: true,
      avgText: "5.0",
      countText: "(1 review)",
    });
  });

  it("falls back rating value to zero for filters", () => {
    expect(restaurantRatingValue(null)).toBe(0);
    expect(restaurantRatingValue(4.5)).toBe(4.5);
  });

  it("hides the reviews section while loading or when count is zero", () => {
    expect(shouldShowRestaurantReviewsSection(0, false)).toBe(false);
    expect(shouldShowRestaurantReviewsSection(null, false)).toBe(false);
    expect(shouldShowRestaurantReviewsSection(3, false)).toBe(true);
    expect(shouldShowRestaurantReviewsSection(3, true)).toBe(false);
  });
});
