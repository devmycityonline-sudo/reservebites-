from django.core.exceptions import ObjectDoesNotExist
from django.db import IntegrityError, transaction
from rest_framework import serializers, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from rb.order_models import Order, RestaurantReview
from rb.platform_utils import COMPLETED_STATUSES
from rb.utils import error_response, success_response, validation_error_response

RATEABLE_STATUSES = set(COMPLETED_STATUSES)


class CustomerOrderReviewSubmitSerializer(serializers.Serializer):
    rating = serializers.IntegerField(min_value=1, max_value=5)
    comment = serializers.CharField(required=False, allow_blank=True, default='')


def serialize_submitted_review(review):
    return {
        'id': review.id,
        'rating': review.rating,
        'comment': review.comment,
        'order_id': review.order_id,
        'has_review': True,
        'review_rating': review.rating,
        'created_at': review.created_at.isoformat(),
    }


class CustomerOrderReviewView(APIView):
    """POST /api/orders/my/<pk>/review/ — customer submits an order review."""

    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request, pk):
        order = (
            Order.objects.select_for_update()
            .select_related('restaurant', 'branch')
            .filter(pk=pk, user=request.user)
            .first()
        )
        if order is None:
            return error_response('Order not found.', status=status.HTTP_404_NOT_FOUND)

        if order.status not in RATEABLE_STATUSES:
            return error_response(
                'Reviews can only be submitted for delivered or completed orders.',
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            if order.review is not None:
                return error_response(
                    'A review has already been submitted for this order.',
                    status=status.HTTP_409_CONFLICT,
                )
        except ObjectDoesNotExist:
            pass

        if RestaurantReview.objects.filter(order_id=order.pk).exists():
            return error_response(
                'A review has already been submitted for this order.',
                status=status.HTTP_409_CONFLICT,
            )

        serializer = CustomerOrderReviewSubmitSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        customer_name = (request.user.full_name or request.user.username or '').strip()
        try:
            review = RestaurantReview.objects.create(
                restaurant=order.restaurant,
                branch=order.branch,
                order=order,
                customer=request.user,
                customer_name=customer_name,
                rating=serializer.validated_data['rating'],
                comment=serializer.validated_data.get('comment', ''),
            )
        except IntegrityError:
            return error_response(
                'A review has already been submitted for this order.',
                status=status.HTTP_409_CONFLICT,
            )

        return success_response(
            serialize_submitted_review(review),
            message='Review submitted successfully',
            status=status.HTTP_201_CREATED,
        )
