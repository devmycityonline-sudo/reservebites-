from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.views import APIView

from menu.permissions import IsRestaurantOwner
from rb.models import Restaurant
from rb.offer_models import RestaurantDeal
from rb.deal_serializers import PublicRestaurantDealSerializer, RestaurantDealSerializer
from rb.utils import error_response, success_response, validation_error_response


def get_owner_restaurant(user, restaurant_id):
    return get_object_or_404(Restaurant, pk=restaurant_id, owner_id=user.id)


class OwnerDealListCreateView(APIView):
    permission_classes = [IsAuthenticated, IsRestaurantOwner]

    def get(self, request, restaurant_id):
        get_owner_restaurant(request.user, restaurant_id)
        deals = RestaurantDeal.objects.filter(restaurant_id=restaurant_id).order_by('-created_at')
        serializer = RestaurantDealSerializer(deals, many=True)
        return success_response(serializer.data)

    def post(self, request, restaurant_id):
        restaurant = get_owner_restaurant(request.user, restaurant_id)
        serializer = RestaurantDealSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        deal = serializer.save(restaurant=restaurant)
        return success_response(RestaurantDealSerializer(deal).data, status=status.HTTP_201_CREATED)


class OwnerDealDetailView(APIView):
    permission_classes = [IsAuthenticated, IsRestaurantOwner]

    def get_object(self, request, restaurant_id, pk):
        get_owner_restaurant(request.user, restaurant_id)
        return get_object_or_404(RestaurantDeal, pk=pk, restaurant_id=restaurant_id)

    def get(self, request, restaurant_id, pk):
        deal = self.get_object(request, restaurant_id, pk)
        return success_response(RestaurantDealSerializer(deal).data)

    def patch(self, request, restaurant_id, pk):
        deal = self.get_object(request, restaurant_id, pk)
        serializer = RestaurantDealSerializer(deal, data=request.data, partial=True)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        deal = serializer.save()
        return success_response(RestaurantDealSerializer(deal).data)

    def delete(self, request, restaurant_id, pk):
        deal = self.get_object(request, restaurant_id, pk)
        deal.delete()
        return success_response(None, message='Deal deleted', status=status.HTTP_200_OK)


class PublicRestaurantDealListView(APIView):
    permission_classes = [AllowAny]

    def get(self, request, slug):
        restaurant = get_object_or_404(
            Restaurant,
            slug=slug,
            is_active=True,
            approval_status=Restaurant.ApprovalStatus.APPROVED,
        )
        today = timezone.localdate()
        deals = RestaurantDeal.objects.filter(
            restaurant=restaurant,
            is_active=True,
            valid_from__lte=today,
            valid_till__gte=today,
        ).order_by('-is_featured', 'valid_till')
        serializer = PublicRestaurantDealSerializer(deals, many=True)
        return success_response(serializer.data)
