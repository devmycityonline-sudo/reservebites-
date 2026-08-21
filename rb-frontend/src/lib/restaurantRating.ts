export function hasRestaurantReviews(
  avgRating: number | null | undefined,
  reviewCount: number | null | undefined,
): boolean {
  return (reviewCount ?? 0) > 0 && avgRating != null;
}

export function formatRestaurantRatingSummary(
  avgRating: number | null | undefined,
  reviewCount: number | null | undefined,
): { hasReviews: boolean; avgText: string; countText: string } {
  if (!hasRestaurantReviews(avgRating, reviewCount)) {
    return { hasReviews: false, avgText: "", countText: "No reviews yet" };
  }
  const count = reviewCount ?? 0;
  return {
    hasReviews: true,
    avgText: avgRating!.toFixed(1),
    countText: `(${count} review${count === 1 ? "" : "s"})`,
  };
}

export function restaurantRatingValue(avgRating: number | null | undefined): number {
  return avgRating ?? 0;
}

/** Gate the restaurant detail reviews block until count is known and non-zero. */
export function shouldShowRestaurantReviewsSection(
  reviewCount: number | null | undefined,
  pageLoading: boolean,
): boolean {
  if (pageLoading) return false;
  return (reviewCount ?? 0) > 0;
}
