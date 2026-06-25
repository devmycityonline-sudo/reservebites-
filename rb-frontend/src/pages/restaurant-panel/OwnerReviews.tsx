import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import OwnerPanelLayout from "@/components/panel/OwnerPanelLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useBranchContext } from "@/hooks/useBranchContext";
import { getOwnerReviews, replyToReview } from "@/services/reviewsApi";

const OwnerReviews = () => {
  const { restaurantId, branchId } = useBranchContext();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<number | "all">("all");
  const [replyById, setReplyById] = useState<Record<number, string>>({});
  const [replyingId, setReplyingId] = useState<number | null>(null);

  const reviewsQuery = useQuery({
    queryKey: ["owner-reviews", restaurantId, branchId],
    queryFn: () =>
      getOwnerReviews(restaurantId!, {
        branch_id: branchId ?? undefined,
      }),
    enabled: Boolean(restaurantId),
  });

  const replyMutation = useMutation({
    mutationFn: ({ reviewId, reply }: { reviewId: number; reply: string }) =>
      replyToReview(restaurantId!, reviewId, reply),
    onSuccess: () => {
      toast.success("Reply posted");
      setReplyingId(null);
      void queryClient.invalidateQueries({ queryKey: ["owner-reviews", restaurantId] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const meta = reviewsQuery.data?.meta;
  const reviews = reviewsQuery.data?.results ?? [];

  const filtered = useMemo(
    () => (filter === "all" ? reviews : reviews.filter((review) => review.rating === filter)),
    [reviews, filter],
  );

  const ratingBreakdown = useMemo(
    () =>
      [5, 4, 3, 2, 1].map((rating) => ({
        rating: `${rating}★`,
        count: meta?.rating_breakdown[String(rating)] ?? 0,
      })),
    [meta],
  );

  if (!restaurantId) {
    return (
      <OwnerPanelLayout>
        <div className="rounded-2xl border border-amber-100 bg-amber-50 p-6 text-sm text-amber-800">
          Select a restaurant to view reviews.
        </div>
      </OwnerPanelLayout>
    );
  }

  return (
    <OwnerPanelLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">Reviews</h1>
            {meta ? (
              <p className="text-sm text-muted-foreground">
                {meta.average_rating}★ average · {meta.total_reviews} review
                {meta.total_reviews === 1 ? "" : "s"}
              </p>
            ) : null}
          </div>
          <div className="flex gap-2">
            {(["all", 5, 4, 3, 2, 1] as const).map((item) => (
              <button
                key={String(item)}
                type="button"
                onClick={() => setFilter(item)}
                className={
                  "rounded-xl px-3 py-1.5 text-xs font-semibold " +
                  (filter === item ? "bg-orange-500 text-white" : "bg-white text-gray-600 shadow-sm")
                }
              >
                {item === "all" ? "All" : `${item}★`}
              </button>
            ))}
          </div>
        </div>

        {reviewsQuery.isLoading ? (
          <div className="flex min-h-[30vh] items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed bg-white p-10 text-center text-sm text-muted-foreground">
            No reviews yet for this restaurant.
          </div>
        ) : (
          <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
            <div className="space-y-3">
              {filtered.map((review) => (
                <div key={review.id} className="rounded-2xl bg-white p-4 shadow-sm">
                  <div className="mb-1 flex items-center justify-between">
                    <p className="font-semibold">{review.customer_name}</p>
                    <p className="text-sm font-semibold text-amber-600">{review.rating}★</p>
                  </div>
                  <p className="text-xs text-gray-500">
                    {format(new Date(review.created_at), "PPp")}
                  </p>
                  <p className="mt-2 text-sm text-gray-700">{review.comment}</p>
                  {review.owner_reply ? (
                    <div className="mt-3 rounded-xl bg-orange-50 p-3 text-sm text-orange-900">
                      <p className="font-semibold">Your reply</p>
                      <p className="mt-1">{review.owner_reply}</p>
                    </div>
                  ) : (
                    <div className="mt-3 flex gap-2">
                      <Input
                        placeholder="Reply to review..."
                        value={replyById[review.id] ?? ""}
                        onChange={(event) =>
                          setReplyById((prev) => ({ ...prev, [review.id]: event.target.value }))
                        }
                      />
                      <Button
                        className="rounded-xl bg-orange-500 text-white hover:bg-orange-600"
                        disabled={replyingId === review.id || !replyById[review.id]?.trim()}
                        onClick={() => {
                          const reply = replyById[review.id]?.trim();
                          if (!reply) return;
                          setReplyingId(review.id);
                          void replyMutation.mutateAsync({ reviewId: review.id, reply });
                        }}
                      >
                        {replyingId === review.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          "Reply"
                        )}
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="rounded-2xl bg-white p-4 shadow-sm">
              <h2 className="mb-3 text-lg font-bold">Rating Breakdown</h2>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={ratingBreakdown} layout="vertical">
                  <XAxis type="number" tickLine={false} axisLine={false} allowDecimals={false} />
                  <YAxis dataKey="rating" type="category" tickLine={false} axisLine={false} width={40} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#f59e0b" radius={[0, 8, 8, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>
    </OwnerPanelLayout>
  );
};

export default OwnerReviews;
