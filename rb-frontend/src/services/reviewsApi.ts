import axios from '@/lib/axios';

export interface RestaurantReview {
  id: number;
  rating: number;
  comment: string;
  customer_name: string;
  owner_reply: string;
  owner_replied_at: string | null;
  created_at: string;
  branch_id: number | null;
  order_id: number | null;
}

export interface OwnerReviewsMeta {
  average_rating: number;
  total_reviews: number;
  rating_breakdown: Record<string, number>;
}

export interface OwnerReviewsResponse {
  results: RestaurantReview[];
  meta: OwnerReviewsMeta;
}

type ReviewsEnvelope = {
  success: boolean;
  data: OwnerReviewsResponse;
  message: string;
};

export const getOwnerReviews = (
  restaurantId: number,
  params?: { branch_id?: number; rating?: number },
) =>
  axios
    .get<ReviewsEnvelope>(`/api/restaurants/my/${restaurantId}/reviews/`, { params })
    .then((res) => {
      if (!res.data.success) throw new Error('Failed to load reviews');
      return res.data.data;
    });

export const replyToReview = (restaurantId: number, reviewId: number, reply: string) =>
  axios
    .post<{ success: boolean; data: RestaurantReview; message: string }>(
      `/api/restaurants/my/${restaurantId}/reviews/${reviewId}/reply/`,
      { reply },
    )
    .then((res) => {
      if (!res.data.success) throw new Error('Failed to post reply');
      return res.data.data;
    });
