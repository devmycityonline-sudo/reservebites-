import { useEffect, useState } from "react";
import { format } from "date-fns";
import { Loader2, Star } from "lucide-react";

import { Button } from "@/components/ui/button";
import { formatRestaurantRatingSummary } from "@/lib/restaurantRating";
import { publicApi } from "@/services/customerApi";
import type { PublicRestaurantReview } from "@/types/customer";

type RestaurantReviewsSectionProps = {
  restaurantId: number;
  restaurantName?: string;
  branchId?: number | null;
  avgRating?: number | null;
  reviewCount?: number | null;
  /** Omit the entire section while loading or when no reviews exist (restaurant detail page). */
  hideWhenEmpty?: boolean;
};

const RestaurantReviewsSection = ({
  restaurantId,
  restaurantName,
  branchId,
  avgRating,
  reviewCount,
  hideWhenEmpty = false,
}: RestaurantReviewsSectionProps) => {
  const [reviews, setReviews] = useState<PublicRestaurantReview[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const summary = formatRestaurantRatingSummary(avgRating, reviewCount);

  useEffect(() => {
    setReviews([]);
    setPage(1);
    setTotalPages(1);
    setError(null);
    setLoading(true);

    publicApi
      .getPublicRestaurantReviews(restaurantId, {
        branch_id: branchId ?? undefined,
        page: 1,
        page_size: 5,
      })
      .then((response) => {
        setReviews(response.results);
        setTotalPages(response.total_pages);
      })
      .catch(() => setError("Could not load reviews right now."))
      .finally(() => setLoading(false));
  }, [restaurantId, branchId]);

  const loadMore = async () => {
    const nextPage = page + 1;
    setLoadingMore(true);
    try {
      const response = await publicApi.getPublicRestaurantReviews(restaurantId, {
        branch_id: branchId ?? undefined,
        page: nextPage,
        page_size: 5,
      });
      setReviews((current) => [...current, ...response.results]);
      setPage(nextPage);
      setTotalPages(response.total_pages);
    } catch {
      setError("Could not load more reviews.");
    } finally {
      setLoadingMore(false);
    }
  };

  if (hideWhenEmpty && loading) {
    return null;
  }

  if (hideWhenEmpty && !loading && !error && reviews.length === 0) {
    return null;
  }

  return (
    <section className="rounded-2xl border bg-white p-4 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold text-gray-900">Customer reviews</h2>
        {summary.hasReviews ? (
          <div className="flex items-center gap-1.5 text-sm font-semibold text-gray-900">
            <Star className="h-4 w-4 fill-[#f05a28] text-[#f05a28]" />
            {summary.avgText}
            <span className="text-xs font-medium text-gray-500">{summary.countText}</span>
          </div>
        ) : (
          <span className="text-sm text-gray-500">{summary.countText}</span>
        )}
      </div>

      {loading ? (
        <div className="flex min-h-[120px] items-center justify-center text-gray-500">
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
      ) : error ? (
        <p className="text-sm text-red-600">{error}</p>
      ) : reviews.length === 0 ? (
        <p className="text-sm text-gray-500">No reviews yet. Be the first to order and share feedback.</p>
      ) : (
        <div className="space-y-4">
          {reviews.map((review) => (
            <article key={review.id} className="border-b border-gray-100 pb-4 last:border-b-0 last:pb-0">
              <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-gray-900">{review.customer_name}</p>
                <time className="text-xs text-gray-500">
                  {format(new Date(review.created_at), "d MMM yyyy")}
                </time>
              </div>
              <div className="mb-2 flex items-center gap-0.5">
                {Array.from({ length: 5 }).map((_, index) => (
                  <Star
                    key={index}
                    className={`h-3.5 w-3.5 ${
                      index < review.rating
                        ? "fill-[#f05a28] text-[#f05a28]"
                        : "text-gray-300"
                    }`}
                  />
                ))}
              </div>
              {review.comment ? (
                <p className="text-sm leading-relaxed text-gray-700">{review.comment}</p>
              ) : (
                <p className="text-sm italic text-gray-400">No written comment.</p>
              )}
              {review.owner_reply ? (
                <div className="mt-3 rounded-xl border border-orange-100 bg-orange-50/80 px-3 py-2.5">
                  <p className="text-xs font-semibold text-orange-900">
                    Response from {restaurantName?.trim() || "the restaurant"}
                  </p>
                  <p className="mt-1 text-sm leading-relaxed text-orange-950">{review.owner_reply}</p>
                  {review.owner_replied_at ? (
                    <time className="mt-1.5 block text-xs text-orange-800/70">
                      {format(new Date(review.owner_replied_at), "d MMM yyyy")}
                    </time>
                  ) : null}
                </div>
              ) : null}
            </article>
          ))}
          {page < totalPages ? (
            <Button variant="outline" className="w-full" onClick={() => void loadMore()} disabled={loadingMore}>
              {loadingMore ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Show more reviews
            </Button>
          ) : null}
        </div>
      )}
    </section>
  );
};

export default RestaurantReviewsSection;
