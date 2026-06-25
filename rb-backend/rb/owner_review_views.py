from django.utils import timezone
from django.db.models import Avg
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from rb.order_models import RestaurantReview
from rb.restaurant_permissions import IsRestaurantOwner, get_owner_restaurant_or_404
from rb.utils import error_response, success_response, validation_error_response


def serialize_review(review):
    return {
        'id': review.id,
        'rating': review.rating,
        'comment': review.comment,
        'customer_name': review.customer_name or review.customer.full_name or review.customer.username,
        'owner_reply': review.owner_reply,
        'owner_replied_at': review.owner_replied_at.isoformat() if review.owner_replied_at else None,
        'created_at': review.created_at.isoformat(),
        'branch_id': review.branch_id,
        'order_id': review.order_id,
    }


class OwnerReviewListView(APIView):
    permission_classes = [IsAuthenticated, IsRestaurantOwner]

    def get(self, request, restaurant_id):
        restaurant = get_owner_restaurant_or_404(request.user, restaurant_id)
        base_qs = RestaurantReview.objects.filter(restaurant=restaurant).select_related('customer')

        branch_id = request.query_params.get('branch_id')
        if branch_id:
            try:
                base_qs = base_qs.filter(branch_id=int(branch_id))
            except (TypeError, ValueError):
                return error_response('branch_id must be an integer', status=400)

        qs = base_qs
        rating = request.query_params.get('rating')
        if rating:
            try:
                qs = qs.filter(rating=int(rating))
            except (TypeError, ValueError):
                return error_response('rating must be an integer between 1 and 5', status=400)

        reviews = qs.order_by('-created_at')[:100]
        rows = [serialize_review(review) for review in reviews]

        rating_breakdown = {
            str(star): base_qs.filter(rating=star).count()
            for star in range(5, 0, -1)
        }
        avg_rating = base_qs.aggregate(avg=Avg('rating'))['avg'] or 0.0

        return success_response(
            {
                'results': rows,
                'meta': {
                    'average_rating': round(float(avg_rating), 1),
                    'total_reviews': base_qs.count(),
                    'rating_breakdown': rating_breakdown,
                },
            },
            message='Reviews fetched successfully',
        )


class OwnerReviewReplyView(APIView):
    permission_classes = [IsAuthenticated, IsRestaurantOwner]

    def post(self, request, restaurant_id, review_id):
        restaurant = get_owner_restaurant_or_404(request.user, restaurant_id)
        review = RestaurantReview.objects.filter(
            restaurant=restaurant,
            pk=review_id,
        ).first()
        if not review:
            return error_response('Review not found', status=status.HTTP_404_NOT_FOUND)

        reply = str(request.data.get('reply', '')).strip()
        if not reply:
            return validation_error_response({'reply': ['Reply text is required.']})

        review.owner_reply = reply
        review.owner_replied_at = timezone.now()
        review.save(update_fields=['owner_reply', 'owner_replied_at'])

        return success_response(
            serialize_review(review),
            message='Reply posted successfully',
        )
