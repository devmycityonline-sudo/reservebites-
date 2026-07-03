import { useMemo, useState } from 'react';
import { Loader2, Star } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { ordersApi } from '@/services/ordersApi';

export type OrderReviewDialogOrder = {
  id: number;
  restaurant_name: string;
  has_review?: boolean;
  review_rating?: number | null;
};

type OrderReviewDialogProps = {
  order: OrderReviewDialogOrder | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmitted?: (rating: number) => void;
};

function StarDisplay({ rating }: { rating: number }) {
  return (
    <div className="flex items-center gap-1">
      {Array.from({ length: 5 }, (_, index) => {
        const filled = index < rating;
        return (
          <Star
            key={index}
            className={cn('h-6 w-6', filled ? 'fill-amber-400 text-amber-400' : 'text-gray-200')}
          />
        );
      })}
    </div>
  );
}

export default function OrderReviewDialog({
  order,
  open,
  onOpenChange,
  onSubmitted,
}: OrderReviewDialogProps) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const readOnly = Boolean(order?.has_review);
  const displayRating = order?.has_review ? (order.review_rating ?? 0) : rating;

  const title = useMemo(() => {
    if (!order) return 'Rate your order';
    return order.has_review ? 'Your review' : `Rate ${order.restaurant_name}`;
  }, [order]);

  const resetForm = () => {
    setRating(0);
    setComment('');
    setSubmitting(false);
  };

  const handleOpenChange = (next: boolean) => {
    if (!next) resetForm();
    onOpenChange(next);
  };

  const handleSubmit = async () => {
    if (!order || readOnly) return;
    if (rating < 1 || rating > 5) {
      toast.error('Please select a star rating');
      return;
    }

    setSubmitting(true);
    try {
      const result = await ordersApi.submitOrderReview(order.id, {
        rating,
        comment: comment.trim() || undefined,
      });
      toast.success('Thanks for your review!');
      onSubmitted?.(result.review_rating ?? result.rating);
      handleOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not submit review');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-md rounded-2xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {readOnly
              ? 'You already shared feedback for this order.'
              : 'How was your experience? Your rating helps other diners.'}
          </DialogDescription>
        </DialogHeader>

        {readOnly ? (
          <div className="space-y-3 py-2">
            <StarDisplay rating={displayRating} />
            <p className="text-sm text-muted-foreground">
              You rated this order {displayRating} out of 5.
            </p>
          </div>
        ) : (
          <div className="space-y-4 py-2">
            <div className="flex items-center gap-2">
              {Array.from({ length: 5 }, (_, index) => {
                const value = index + 1;
                const active = value <= rating;
                return (
                  <button
                    key={value}
                    type="button"
                    aria-label={`${value} star${value === 1 ? '' : 's'}`}
                    className="rounded-md p-1 transition hover:scale-105"
                    onClick={() => setRating(value)}
                  >
                    <Star
                      className={cn(
                        'h-8 w-8',
                        active ? 'fill-amber-400 text-amber-400' : 'text-gray-300',
                      )}
                    />
                  </button>
                );
              })}
            </div>

            <div>
              <label htmlFor="order-review-comment" className="mb-1.5 block text-sm font-medium">
                Comment (optional)
              </label>
              <Textarea
                id="order-review-comment"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Tell others what you liked..."
                rows={4}
                maxLength={1000}
              />
            </div>
          </div>
        )}

        <DialogFooter className="gap-2 sm:gap-0">
          <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
            {readOnly ? 'Close' : 'Cancel'}
          </Button>
          {!readOnly ? (
            <Button
              type="button"
              className="bg-[#f05a28] text-white hover:bg-[#d94f21]"
              disabled={submitting || rating < 1}
              onClick={() => void handleSubmit()}
            >
              {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Submit review
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
