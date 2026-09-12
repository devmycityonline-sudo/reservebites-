from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.views import APIView

from rb.premium_listing_services import (
    get_premium_listing_duration_days,
    premium_listing_status_payload,
    request_premium_listing,
)
from rb.restaurant_permissions import IsRestaurantOwner, get_owner_restaurant_or_404
from rb.utils import success_response


class PublicPremiumListingConfigView(APIView):
    """GET /api/public/premium-listing-config/ — marketing copy for partner registration."""

    permission_classes = [AllowAny]

    def get(self, request):
        return success_response(
            {
                'duration_days': get_premium_listing_duration_days(),
                'badge_label': 'Premium',
                'enabled': True,
            }
        )


class OwnerPremiumListingStatusView(APIView):
    permission_classes = [IsAuthenticated, IsRestaurantOwner]

    def get(self, request, restaurant_id):
        restaurant = get_owner_restaurant_or_404(request.user, restaurant_id)
        return success_response(premium_listing_status_payload(restaurant))


class OwnerPremiumListingRequestView(APIView):
    permission_classes = [IsAuthenticated, IsRestaurantOwner]

    def post(self, request, restaurant_id):
        restaurant = get_owner_restaurant_or_404(request.user, restaurant_id)
        request_premium_listing(restaurant)
        restaurant.refresh_from_db()
        return success_response(premium_listing_status_payload(restaurant))
