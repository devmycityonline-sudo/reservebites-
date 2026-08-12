import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { Loader2, Star } from "lucide-react";

import AppLayout from "@/components/layout/AppLayout";
import PageContainer from "@/components/layout/PageContainer";
import { Badge } from "@/components/ui/badge";
import { ordersApi } from "@/services/ordersApi";

const formatReviewDate = (iso: string) => {
  try {
    return format(new Date(iso), "MMM d, yyyy");
  } catch {
    return iso;
  }
};

const MyReviews = ({ embedded = false }: { embedded?: boolean }) => {
  const { data, isLoading } = useQuery({
    queryKey: ["customer-orders", "reviews"],
    queryFn: () => ordersApi.myOrders({ page_size: 100 }),
  });

  const reviewedOrders = useMemo(
    () => (data?.results ?? []).filter((order) => order.has_review),
    [data?.results],
  );

  const body = (
    <PageContainer className={embedded ? "px-0 py-0" : "py-4"}>
      <h1 className="mb-6 flex items-center gap-2 text-2xl font-heading font-bold">
        <Star className="h-6 w-6 text-primary" /> My Reviews
      </h1>

      {isLoading ? (
        <div className="flex items-center justify-center py-20 text-muted-foreground">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
          Loading your reviews…
        </div>
      ) : reviewedOrders.length === 0 ? (
        <div className="rounded-xl border bg-card p-8 text-center">
          <p className="text-5xl mb-4">⭐</p>
          <h2 className="font-heading font-semibold text-xl mb-2">No reviews yet</h2>
          <p className="text-muted-foreground mb-4">
            Rate restaurants after your orders are delivered or picked up.
          </p>
          <Link
            to={embedded ? "/profile?tab=orders" : "/orders"}
            className="text-primary font-medium hover:underline"
          >
            View your orders
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {reviewedOrders.map((order) => (
            <div key={order.id} className="rounded-2xl border bg-card p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-heading font-semibold">{order.restaurant_name}</p>
                  <p className="text-sm text-muted-foreground">
                    Order #{order.order_number} · {formatReviewDate(order.created_at)}
                  </p>
                </div>
                <Badge className="border-0 bg-amber-100 text-amber-800">
                  {order.review_rating ?? "—"} ★
                </Badge>
              </div>
              <Link
                to={`/orders/${order.id}`}
                className="mt-3 inline-block text-sm font-medium text-primary hover:underline"
              >
                View order details
              </Link>
            </div>
          ))}
        </div>
      )}
    </PageContainer>
  );

  if (embedded) return body;
  return <AppLayout>{body}</AppLayout>;
};

export default MyReviews;
