import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import { CarFront, Clock3, Headset, MapPin, Package, UtensilsCrossed, X } from 'lucide-react';

import OrderReviewActions from '@/components/orders/OrderReviewActions';
import ReorderButton from '@/components/orders/ReorderButton';
import { canCustomerCancel, getOrderStatusHeadline } from '@/components/orders/orderStatusUtils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import heroFood from '@/assets/hero-food.jpg';
import { cn } from '@/lib/utils';
import { canShowOrderReviewTrigger, canShowReviewedBadge } from '@/lib/orderReview';
import type { TakeawayOrder, TakeawayOrderStatus } from '@/types/order';

import {
  formatItemsSummary,
  getExtraItemCount,
  getPrimaryOrderImage,
  getPrimaryOrderItem,
} from './orderHistoryUtils';

const TRACKABLE_STATUSES = new Set<TakeawayOrderStatus>([
  'accepted',
  'confirmed',
  'preparing',
  'ready',
  'ready_for_pickup',
  'picked_up',
  'out_for_delivery',
]);

const serviceLabel = (type?: string) => {
  if (type === 'drive_through') return 'Drive-through';
  if (type === 'takeaway') return 'Takeaway';
  if (type === 'delivery') return 'Delivery';
  if (type === 'dine_in') return 'Dine-in';
  return 'Order';
};

const serviceBadgeClass = (type?: string) => {
  if (type === 'drive_through') return 'border-violet-200 bg-violet-50 text-violet-700';
  if (type === 'takeaway') return 'border-sky-200 bg-sky-50 text-sky-700';
  if (type === 'delivery') return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  return 'border-slate-200 bg-slate-50 text-slate-700';
};

const serviceIcon = (type?: string) => {
  if (type === 'drive_through') return CarFront;
  if (type === 'delivery') return MapPin;
  if (type === 'takeaway') return Package;
  return UtensilsCrossed;
};

const formatOrderDate = (iso: string) => {
  try {
    return format(new Date(iso), 'MMM d, h:mm a');
  } catch {
    return iso;
  }
};

const readyLabel = (order: TakeawayOrder) => {
  if (order.status === 'ready' || order.status === 'ready_for_pickup') {
    return getOrderStatusHeadline(order.status, order.service_type);
  }
  const at = order.estimated_ready_at || order.estimated_ready_time;
  if (at) return `Ready by ${format(new Date(at), 'h:mm a')}`;
  if (order.status === 'pending') return 'Waiting for restaurant to confirm';
  return null;
};

const trackPathFor = (order: TakeawayOrder) =>
  order.service_type === 'delivery'
    ? `/order-tracking/${order.order_number}`
    : `/pickup-tracking/${order.order_number}`;

type OrderHistoryCardProps = {
  order: TakeawayOrder;
  onCancel: (orderId: number) => void;
  cancelPending: boolean;
  onSupport: (order: TakeawayOrder) => void;
  onReviewed: (orderId: number, rating: number) => void;
};

export default function OrderHistoryCard({
  order,
  onCancel,
  cancelPending,
  onSupport,
  onReviewed,
}: OrderHistoryCardProps) {
  const canCancel = canCustomerCancel(order.status);
  const trackable = TRACKABLE_STATUSES.has(order.status);
  const showReviewActions = canShowOrderReviewTrigger(order) || canShowReviewedBadge(order);
  const trackPath = trackPathFor(order);
  const ServiceIcon = serviceIcon(order.service_type);
  const ready = readyLabel(order);
  const primaryImage = getPrimaryOrderImage(order);
  const primaryItem = getPrimaryOrderItem(order);
  const extraCount = getExtraItemCount(order);
  const statusHeadline = getOrderStatusHeadline(order.status, order.service_type);

  return (
    <article className="group overflow-hidden rounded-2xl border border-gray-100/80 bg-white shadow-[0_8px_30px_rgba(15,23,42,0.06)] transition-all duration-200 hover:-translate-y-0.5 hover:border-orange-100 hover:shadow-[0_14px_40px_rgba(240,90,40,0.12)]">
      <Link
        to={`/orders/${order.id}`}
        className="block p-4 sm:p-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f05a28] focus-visible:ring-offset-2"
        aria-label={`View order from ${order.restaurant_name}`}
      >
        <div className="flex gap-4">
          <div className="relative shrink-0">
            <img
              src={primaryImage ?? heroFood}
              alt={primaryItem?.menu_item_name ?? order.restaurant_name}
              className="h-20 w-20 rounded-2xl object-cover ring-1 ring-black/5 sm:h-24 sm:w-24"
              loading="lazy"
            />
            {extraCount > 0 ? (
              <span className="absolute -bottom-1.5 -right-1.5 rounded-full border border-white bg-gray-900 px-2 py-0.5 text-[10px] font-bold text-white shadow-sm">
                +{extraCount} more
              </span>
            ) : null}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-heading text-lg font-bold leading-tight text-gray-900 sm:text-xl">
                  {order.restaurant_name}
                </h3>
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-gray-500">
                  <Badge
                    variant="outline"
                    className={cn(
                      'gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold',
                      serviceBadgeClass(order.service_type),
                    )}
                  >
                    <ServiceIcon className="h-3 w-3" aria-hidden />
                    {serviceLabel(order.service_type)}
                  </Badge>
                  <span>#{order.order_number}</span>
                  <span aria-hidden>·</span>
                  <span>{formatOrderDate(order.created_at)}</span>
                </div>
              </div>
              <p className="shrink-0 text-right text-sm font-bold text-gray-900 sm:text-base">
                ₹{parseFloat(order.total_amount).toFixed(0)}
              </p>
            </div>

            <p className="mt-2.5 text-sm font-medium leading-snug text-[#f05a28]">{statusHeadline}</p>

            <p className="mt-2 line-clamp-2 text-sm font-normal text-gray-500">
              {formatItemsSummary(order)}
            </p>

            {ready ? (
              <div
                className={cn(
                  'mt-2 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium',
                  order.status === 'pending'
                    ? 'bg-amber-50 text-amber-700'
                    : 'bg-emerald-50 text-emerald-700',
                )}
              >
                <Clock3 className="h-3.5 w-3.5 shrink-0" aria-hidden />
                {ready}
              </div>
            ) : null}
          </div>
        </div>
      </Link>

      {(canCancel || trackable || showReviewActions || order.items.length > 0) && (
        <div className="flex flex-wrap items-center gap-2 border-t border-gray-100 bg-gray-50/60 px-4 py-3 sm:px-5">
          {order.items.length > 0 ? <ReorderButton order={order} /> : null}
          {canCancel ? (
            <Button
              variant="outline"
              size="sm"
              className="h-9 rounded-xl border-red-200 px-4 text-red-500 hover:bg-red-50 focus-visible:ring-red-300"
              disabled={cancelPending}
              onClick={() => onCancel(order.id)}
            >
              <X className="mr-1.5 h-3.5 w-3.5" aria-hidden />
              Cancel
            </Button>
          ) : null}
          {trackable ? (
            <Button
              size="sm"
              className="h-9 rounded-xl bg-[#f05a28] px-5 text-white hover:bg-[#d94f21] focus-visible:ring-[#f05a28]"
              asChild
            >
              <Link to={trackPath}>Track order</Link>
            </Button>
          ) : null}
          {showReviewActions ? (
            <OrderReviewActions order={order} onReviewed={onReviewed} />
          ) : null}
          <Button
            size="sm"
            variant="outline"
            className="h-9 rounded-xl px-4 focus-visible:ring-[#f05a28]"
            onClick={() => onSupport(order)}
          >
            <Headset className="mr-1.5 h-3.5 w-3.5" aria-hidden />
            Help
          </Button>
        </div>
      )}
    </article>
  );
}
