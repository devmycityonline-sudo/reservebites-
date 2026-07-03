import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('@/services/ordersApi', () => ({
  ordersApi: {
    submitOrderReview: vi.fn(),
  },
}));

import OrderReviewDialog from '@/components/orders/OrderReviewDialog';
import { ordersApi } from '@/services/ordersApi';

describe('OrderReviewDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders star picker and submits a review', async () => {
    vi.mocked(ordersApi.submitOrderReview).mockResolvedValue({
      id: 1,
      rating: 4,
      comment: 'Tasty',
      order_id: 10,
      has_review: true,
      review_rating: 4,
      created_at: '2026-01-01T00:00:00Z',
    });

    const onSubmitted = vi.fn();
    render(
      <OrderReviewDialog
        open
        onOpenChange={vi.fn()}
        order={{ id: 10, restaurant_name: 'Spice Hub', has_review: false }}
        onSubmitted={onSubmitted}
      />,
    );

    fireEvent.click(screen.getByLabelText('4 stars'));
    fireEvent.change(screen.getByLabelText(/comment/i), { target: { value: 'Tasty' } });
    fireEvent.click(screen.getByRole('button', { name: /submit review/i }));

    await waitFor(() => {
      expect(ordersApi.submitOrderReview).toHaveBeenCalledWith(10, {
        rating: 4,
        comment: 'Tasty',
      });
    });
    expect(onSubmitted).toHaveBeenCalledWith(4);
  });

  it('shows read-only state when order already reviewed', () => {
    render(
      <OrderReviewDialog
        open
        onOpenChange={vi.fn()}
        order={{
          id: 10,
          restaurant_name: 'Spice Hub',
          has_review: true,
          review_rating: 5,
        }}
      />,
    );

    expect(screen.getByText(/you already shared feedback/i)).toBeInTheDocument();
    expect(screen.getByText(/you rated this order 5 out of 5/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /submit review/i })).not.toBeInTheDocument();
  });
});
