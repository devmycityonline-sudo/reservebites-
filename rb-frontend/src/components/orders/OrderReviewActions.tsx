import { useState } from 'react';
import { Star } from 'lucide-react';

import OrderReviewDialog, { type OrderReviewDialogOrder } from '@/components/orders/OrderReviewDialog';
import { Button } from '@/components/ui/button';
import { canShowOrderReviewTrigger, canShowReviewedBadge } from '@/lib/orderReview';
import { cn } from '@/lib/utils';
import type { TakeawayOrder } from '@/types/order';

type OrderReviewActionsProps = {
  order: TakeawayOrder;
  onReviewed: (orderId: number, rating: number) => void;
  buttonSize?: 'sm' | 'default';
  /** Extra classes on the rate / reviewed trigger button (e.g. sticky bar layout). */
  buttonClassName?: string;
};

export default function OrderReviewActions({
  order,
  onReviewed,
  buttonSize = 'sm',
  buttonClassName,
}: OrderReviewActionsProps) {
  const [open, setOpen] = useState(false);
  const [dialogOrder, setDialogOrder] = useState<OrderReviewDialogOrder | null>(null);

  const showRate = canShowOrderReviewTrigger(order);
  const showReviewed = canShowReviewedBadge(order);

  if (!showRate && !showReviewed) return null;

  const openDialog = (readOnly: boolean) => {
    setDialogOrder({
      id: order.id,
      restaurant_name: order.restaurant_name,
      has_review: readOnly,
      review_rating: order.review_rating ?? null,
    });
    setOpen(true);
  };

  return (
    <div className={cn(buttonClassName ? 'min-w-0 w-full' : undefined)}>
      {showRate ? (
        <Button
          type="button"
          size={buttonSize}
          variant="outline"
          className={cn(
            'h-9 rounded-xl border-amber-200 px-4 text-amber-700 hover:bg-amber-50',
            buttonClassName,
          )}
          onClick={() => openDialog(false)}
        >
          <Star className="mr-1.5 h-3.5 w-3.5" />
          Rate order
        </Button>
      ) : null}
      {showReviewed ? (
        <Button
          type="button"
          size={buttonSize}
          variant="outline"
          className={cn(
            'h-9 rounded-xl border-gray-200 px-4 text-gray-600',
            buttonClassName,
          )}
          onClick={() => openDialog(true)}
        >
          <Star className="mr-1.5 h-3.5 w-3.5 fill-amber-400 text-amber-400" />
          Reviewed
          {order.review_rating ? ` · ${order.review_rating}★` : ''}
        </Button>
      ) : null}

      <OrderReviewDialog
        order={dialogOrder}
        open={open}
        onOpenChange={setOpen}
        onSubmitted={(rating) => onReviewed(order.id, rating)}
      />
    </div>
  );
}
