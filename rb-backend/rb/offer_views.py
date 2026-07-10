from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from menu.models import MenuItem
from menu.permissions import IsRestaurantOwner
from rb.models import Branch, Restaurant, User
from rb.offer_models import Offer
from rb.offer_display import offer_public_serializer_context
from rb.offer_serializers import OfferPublicSerializer, OfferSerializer, PublicMarketplaceOfferSerializer
from rb.offer_services import offer_applies_to_branch, validate_offer_for_checkout


def get_owner_restaurant(user, restaurant_id):
    return get_object_or_404(Restaurant, pk=restaurant_id, owner_id=user.id)


class OfferListCreateView(APIView):
    def get_permissions(self):
        if self.request.method == 'GET':
            return [AllowAny()]
        return [IsAuthenticated(), IsRestaurantOwner()]

    def get(self, request):
        restaurant_id = request.query_params.get('restaurantId')
        public_only = request.query_params.get('public') == 'true'
        service_type = request.query_params.get('serviceType')
        branch_id_raw = request.query_params.get('branchId')
        branch_id = None
        if branch_id_raw not in (None, ''):
            try:
                branch_id = int(branch_id_raw)
            except (TypeError, ValueError):
                return Response({'detail': 'branchId must be an integer.'}, status=status.HTTP_400_BAD_REQUEST)

        if public_only and service_type and not restaurant_id:
            return self._marketplace_public_offers(request)

        if not restaurant_id:
            return Response({'detail': 'restaurantId is required.'}, status=status.HTTP_400_BAD_REQUEST)

        if public_only:
            from rb.customer_serializers import normalize_service_type
            from rb.offer_services import offer_applies_to_service

            offers = Offer.objects.filter(restaurant_id=restaurant_id, is_active=True, show_on_page=True)
            now = timezone.now()
            offers = offers.filter(start_date__lte=now, end_date__gte=now)
            if service_type:
                normalized = normalize_service_type(service_type)
                offers = [o for o in offers if offer_applies_to_service(o, normalized)]
            else:
                offers = list(offers)
            if branch_id is not None:
                offers = [o for o in offers if offer_applies_to_branch(o, branch_id)]
            serializer = OfferPublicSerializer(
                offers,
                many=True,
                context=offer_public_serializer_context(offers),
            )
            return Response(serializer.data)

        if not request.user.is_authenticated or request.user.role != User.Role.RESTAURANT_OWNER:
            return Response({'detail': 'Authentication required.'}, status=status.HTTP_401_UNAUTHORIZED)
        get_owner_restaurant(request.user, restaurant_id)
        offers = Offer.objects.filter(restaurant_id=restaurant_id).order_by('-created_at')
        serializer = OfferSerializer(offers, many=True)
        return Response(serializer.data)

    def _marketplace_public_offers(self, request):
        from rb.customer_serializers import filter_branches_by_service_type, normalize_service_type
        from rb.offer_services import offer_applies_to_service

        normalized_service = normalize_service_type(request.query_params.get('serviceType', ''))
        if not normalized_service:
            return Response({'detail': 'serviceType is required.'}, status=status.HTTP_400_BAD_REQUEST)

        city = (request.query_params.get('city') or '').strip()

        from rb.branch_querysets import exclude_warehouse_branches

        branch_qs = exclude_warehouse_branches(
            Branch.objects.filter(
                is_active=True,
                restaurant__is_active=True,
                restaurant__approval_status=Restaurant.ApprovalStatus.APPROVED,
            )
        ).select_related('restaurant')
        if city:
            branch_qs = branch_qs.filter(city__icontains=city)
        branch_qs = filter_branches_by_service_type(branch_qs, normalized_service)

        branch_map = {}
        for branch in branch_qs.order_by('-is_primary', 'id'):
            if branch.restaurant_id not in branch_map:
                branch_map[branch.restaurant_id] = branch

        restaurant_ids = list(branch_map.keys())
        if not restaurant_ids:
            return Response([])

        now = timezone.now()
        offers_qs = Offer.objects.filter(
            restaurant_id__in=restaurant_ids,
            is_active=True,
            show_on_page=True,
            start_date__lte=now,
            end_date__gte=now,
        ).select_related('restaurant').order_by('end_date')

        offers = [o for o in offers_qs if offer_applies_to_service(o, normalized_service)]
        serializer = PublicMarketplaceOfferSerializer(
            offers,
            many=True,
            context={
                'request': request,
                'branch_map': branch_map,
                **offer_public_serializer_context(offers),
            },
        )
        return Response(serializer.data)

    def post(self, request):
        restaurant_id = request.data.get('restaurantId')
        if not restaurant_id:
            return Response({'detail': 'restaurantId is required.'}, status=status.HTTP_400_BAD_REQUEST)
        get_owner_restaurant(request.user, restaurant_id)
        serializer = OfferSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        offer = serializer.save()
        return Response(OfferSerializer(offer).data, status=status.HTTP_201_CREATED)


class OfferDetailView(APIView):
    permission_classes = [IsAuthenticated, IsRestaurantOwner]

    def get_object(self, request, pk):
        offer = get_object_or_404(Offer, pk=pk)
        get_owner_restaurant(request.user, offer.restaurant_id)
        return offer

    def put(self, request, pk):
        offer = self.get_object(request, pk)
        serializer = OfferSerializer(offer, data=request.data, partial=False)
        serializer.is_valid(raise_exception=True)
        offer = serializer.save()
        return Response(OfferSerializer(offer).data)

    def patch(self, request, pk):
        offer = self.get_object(request, pk)
        serializer = OfferSerializer(offer, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        offer = serializer.save()
        return Response(OfferSerializer(offer).data)

    def delete(self, request, pk):
        offer = self.get_object(request, pk)
        offer.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class OfferDuplicateView(APIView):
    permission_classes = [IsAuthenticated, IsRestaurantOwner]

    def post(self, request, pk):
        offer = get_object_or_404(Offer, pk=pk)
        get_owner_restaurant(request.user, offer.restaurant_id)
        base_code = f'{offer.code}-COPY'
        code = base_code
        counter = 1
        while Offer.objects.filter(restaurant=offer.restaurant, code__iexact=code).exists():
            code = f'{base_code}{counter}'
            counter += 1
        duplicate = Offer.objects.create(
            restaurant=offer.restaurant,
            title=f'{offer.title} (Copy)',
            code=code,
            description=offer.description,
            type=offer.type,
            discount_type=offer.discount_type,
            discount_value=offer.discount_value,
            min_order_value=offer.min_order_value,
            max_discount_cap=offer.max_discount_cap,
            applicable_to=list(offer.applicable_to or []),
            buy_quantity=offer.buy_quantity,
            get_quantity=offer.get_quantity,
            start_date=offer.start_date,
            end_date=offer.end_date,
            all_day=offer.all_day,
            max_total_uses=offer.max_total_uses,
            max_uses_per_user=offer.max_uses_per_user,
            is_active=False,
            show_on_page=offer.show_on_page,
            service_types=list(offer.service_types or []),
        )
        return Response(OfferSerializer(duplicate).data, status=status.HTTP_201_CREATED)


class OfferToggleActiveView(APIView):
    permission_classes = [IsAuthenticated, IsRestaurantOwner]

    def post(self, request, pk):
        offer = get_object_or_404(Offer, pk=pk)
        get_owner_restaurant(request.user, offer.restaurant_id)
        offer.is_active = not offer.is_active
        offer.save(update_fields=['is_active', 'updated_at'])
        return Response(OfferSerializer(offer).data)


class OfferValidateView(APIView):
    permission_classes = [AllowAny]

    def get(self, request, code):
        restaurant_id = request.query_params.get('restaurantId')
        order_amount = request.query_params.get('orderAmount', '0')
        delivery_fee = request.query_params.get('deliveryFee', '0')
        menu_item_ids = request.query_params.get('menuItemIds', '')
        category_ids = request.query_params.get('categoryIds', '')
        service_type = request.query_params.get('serviceType')
        branch_id_raw = request.query_params.get('branchId')
        branch_id = None
        if branch_id_raw not in (None, ''):
            try:
                branch_id = int(branch_id_raw)
            except (TypeError, ValueError):
                return Response({'detail': 'branchId must be an integer.'}, status=status.HTTP_400_BAD_REQUEST)

        if not restaurant_id:
            return Response({'detail': 'restaurantId is required.'}, status=status.HTTP_400_BAD_REQUEST)

        offer = Offer.objects.filter(
            restaurant_id=restaurant_id,
            code__iexact=code.strip(),
        ).first()
        if not offer:
            return Response(
                {'valid': False, 'errors': ['Invalid offer code.'], 'discount_amount': '0', 'free_delivery': False},
                status=status.HTTP_404_NOT_FOUND,
            )
        if branch_id is not None and not offer_applies_to_branch(offer, branch_id):
            return Response(
                {
                    'valid': False,
                    'errors': ['This offer is not valid for the selected branch.'],
                    'discount_amount': '0',
                    'free_delivery': False,
                },
                status=status.HTTP_200_OK,
            )

        cart_menu_item_ids = [int(x) for x in menu_item_ids.split(',') if x.strip().isdigit()]
        cart_category_ids = [int(x) for x in category_ids.split(',') if x.strip().isdigit()]

        user = request.user if request.user.is_authenticated else None
        current_offer_code = request.query_params.get('currentOfferCode', '')
        customer_phone = request.query_params.get('customerPhone')
        result = validate_offer_for_checkout(
            offer,
            user=user,
            subtotal=order_amount,
            delivery_fee=delivery_fee,
            cart_menu_item_ids=cart_menu_item_ids,
            cart_category_ids=cart_category_ids,
            service_type=service_type,
            customer_phone=customer_phone,
            existing_offer_code=current_offer_code,
            offer_code=code.strip(),
        )

        payload = {
            'valid': result['valid'],
            'errors': result['errors'],
            'discount_amount': result['discount_amount'],
            'free_delivery': result['free_delivery'],
        }
        if result['valid']:
            payload['offer'] = OfferPublicSerializer(
                offer,
                context=offer_public_serializer_context(offer),
            ).data

        return Response(payload)


class RestaurantMenuItemsListView(APIView):
    permission_classes = [IsAuthenticated, IsRestaurantOwner]

    def get(self, request):
        restaurant_id = request.query_params.get('restaurantId')
        if not restaurant_id:
            return Response({'detail': 'restaurantId is required.'}, status=status.HTTP_400_BAD_REQUEST)
        get_owner_restaurant(request.user, restaurant_id)

        items = (
            MenuItem.objects.filter(
                branch__restaurant_id=restaurant_id,
                is_active=True,
            )
            .select_related('category', 'branch')
            .order_by('name')
        )
        data = [
            {
                'id': item.id,
                'name': item.name,
                'price': str(item.discounted_price),
                'itemType': item.item_type,
                'categoryId': item.category_id,
                'categoryName': item.category.name,
                'branchId': item.branch_id,
                'branchName': item.branch.name,
            }
            for item in items
        ]
        return Response(data)
