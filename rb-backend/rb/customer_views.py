from rest_framework import generics, status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from rb.customer_serializers import (
    AddToCartSerializer,
    CartReadSerializer,
    OrderSerializer,
    PlaceOrderSerializer,
    PublicMenuCategorySerializer,
    PublicRestaurantBranchCardSerializer,
    PublicRestaurantDetailSerializer,
)


class PublicRestaurantDetailView(generics.RetrieveAPIView):
    """GET /api/restaurants/<slug>/ — No auth."""
    permission_classes = [AllowAny]
    serializer_class = PublicRestaurantDetailSerializer
    lookup_field = 'slug'

    def get_queryset(self):
        from rb.models import Restaurant
        from rb.review_display import annotate_restaurant_review_stats

        return annotate_restaurant_review_stats(
            Restaurant.objects.filter(
                is_active=True, approval_status='approved'
            ).prefetch_related('branches')
        )


class PublicBranchMenuView(APIView):
    """
    GET /api/restaurants/<slug>/branches/<branch_id>/menu/
    No auth. Returns full menu grouped by categories.
    """
    permission_classes = [AllowAny]

    def get(self, request, slug, branch_id):
        from rb.models import Branch
        from menu.models import MenuCategory

        try:
            branch = Branch.objects.get(
                id=branch_id,
                restaurant__slug=slug,
                restaurant__is_active=True,
                restaurant__approval_status='approved',
                is_active=True,
            )
        except Branch.DoesNotExist:
            return Response({'detail': 'Branch not found.'}, status=404)

        from rb.customer_serializers import get_public_menu_categories_for_branch

        categories = get_public_menu_categories_for_branch(branch)

        return Response(PublicMenuCategorySerializer(categories, many=True).data)


class CartView(APIView):
    """GET /api/cart/ — get current cart."""
    permission_classes = [IsAuthenticated]

    def get(self, request):
        from rb.order_models import Cart
        cart, _ = Cart.objects.prefetch_related(
            'items__menu_item', 'items__variant', 'branch__restaurant'
        ).get_or_create(user=request.user)
        return Response(CartReadSerializer(cart, context={'request': request}).data)


class CartAddView(APIView):
    """POST /api/cart/add/ — add item."""
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = AddToCartSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        cart = serializer.save(user=request.user)
        return Response(CartReadSerializer(cart, context={'request': request}).data)


class CartItemUpdateView(APIView):
    """
    PATCH /api/cart/items/<item_id>/ — update quantity (0 = remove)
    DELETE /api/cart/items/<item_id>/ — remove item
    """
    permission_classes = [IsAuthenticated]

    def _get_item(self, request, item_id):
        from rb.order_models import CartItem
        try:
            return CartItem.objects.get(id=item_id, cart__user=request.user)
        except CartItem.DoesNotExist:
            return None

    def patch(self, request, item_id):
        from django.conf import settings

        item = self._get_item(request, item_id)
        if not item:
            return Response({'detail': 'Item not found.'}, status=404)

        update_fields = []
        qty = request.data.get('quantity')
        if qty is not None:
            qty = int(qty)
            max_qty = getattr(settings, 'CART_MAX_ITEM_QUANTITY', 20)
            if qty <= 0:
                item.delete()
                from rb.order_models import Cart
                cart = Cart.objects.get(user=request.user)
                return Response(CartReadSerializer(cart, context={'request': request}).data)
            if qty > max_qty:
                return Response(
                    {'quantity': [f'Maximum {max_qty} of this item per order.']},
                    status=400,
                )
            item.quantity = qty
            update_fields.append('quantity')

        if 'special_instructions' in request.data:
            note = request.data.get('special_instructions')
            item.special_instructions = ('' if note is None else str(note))[:500]
            update_fields.append('special_instructions')

        if update_fields:
            item.save(update_fields=update_fields)

        from rb.order_models import Cart
        cart = Cart.objects.get(user=request.user)
        return Response(CartReadSerializer(cart, context={'request': request}).data)

    def delete(self, request, item_id):
        item = self._get_item(request, item_id)
        if not item:
            return Response({'detail': 'Item not found.'}, status=404)
        item.delete()

        from rb.order_models import Cart
        cart = Cart.objects.get(user=request.user)
        return Response(CartReadSerializer(cart, context={'request': request}).data)


class CartClearView(APIView):
    """DELETE /api/cart/clear/"""
    permission_classes = [IsAuthenticated]

    def delete(self, request):
        from rb.order_models import Cart
        try:
            cart = Cart.objects.get(user=request.user)
            cart.items.all().delete()
            cart.branch = None
            cart.save(update_fields=['branch', 'updated_at'])
        except Cart.DoesNotExist:
            pass
        return Response({'detail': 'Cart cleared.'})


class RestaurantFavoriteListCreateView(APIView):
    """
    GET /api/favorites/ — list favorited restaurants as branch listing cards.
    GET /api/favorites/?restaurant_id=<id> — { is_favorited: bool } for one restaurant.
    POST /api/favorites/ — add favorite (idempotent 200 on duplicate).
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        from rb.customer_serializers import get_primary_branch_for_restaurant
        from rb.order_models import RestaurantFavorite

        restaurant_id = request.query_params.get('restaurant_id')
        if restaurant_id is not None:
            is_favorited = RestaurantFavorite.objects.filter(
                user=request.user,
                restaurant_id=restaurant_id,
            ).exists()
            return Response({'is_favorited': is_favorited})

        favorites = (
            RestaurantFavorite.objects.filter(user=request.user)
            .select_related('restaurant')
            .prefetch_related('restaurant__branches')
        )
        cards = []
        for favorite in favorites:
            branch = get_primary_branch_for_restaurant(favorite.restaurant)
            if branch:
                cards.append(
                    PublicRestaurantBranchCardSerializer(branch, context={'request': request}).data
                )
        return Response(cards)

    def post(self, request):
        from rb.customer_serializers import (
            RestaurantFavoriteAddSerializer,
            get_primary_branch_for_restaurant,
        )
        from rb.order_models import RestaurantFavorite

        serializer = RestaurantFavoriteAddSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        restaurant = serializer.validated_data['restaurant_id']
        _favorite, created = RestaurantFavorite.objects.get_or_create(
            user=request.user,
            restaurant=restaurant,
        )
        branch = get_primary_branch_for_restaurant(restaurant)
        if not branch:
            return Response({'detail': 'Restaurant has no active branches.'}, status=404)
        card = PublicRestaurantBranchCardSerializer(branch, context={'request': request}).data
        status_code = status.HTTP_201_CREATED if created else status.HTTP_200_OK
        return Response(card, status=status_code)


class RestaurantFavoriteDetailView(APIView):
    """DELETE /api/favorites/<restaurant_id>/ — remove a favorite."""
    permission_classes = [IsAuthenticated]

    def delete(self, request, restaurant_id):
        from rb.order_models import RestaurantFavorite

        favorite = RestaurantFavorite.objects.filter(
            user=request.user,
            restaurant_id=restaurant_id,
        ).first()
        if not favorite:
            return Response({'detail': 'Favorite not found.'}, status=404)
        favorite.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class PlaceOrderView(APIView):
    """POST /api/orders/place/"""
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = PlaceOrderSerializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)
        order = serializer.save()
        return Response(OrderSerializer(order).data, status=status.HTTP_201_CREATED)


class OrderListView(APIView):
    """
    GET /api/orders/ — legacy customer order list (filters: service_type, status).

    Prefer GET /api/orders/my/ (richer payload, same pagination). Kept for older
    clients; paginated so unbounded history + prefetch cannot blow up payloads.
    """

    permission_classes = [IsAuthenticated]

    def get(self, request):
        from rb.order_models import Order
        from rb.utils import success_response

        qs = (
            Order.objects.filter(user=request.user)
            .select_related(
                'restaurant',
                'branch',
                'delivery_address',
                'delivery_agent',
            )
            .prefetch_related('items', 'status_logs')
            .order_by('-created_at')
        )

        if service := request.query_params.get('service_type'):
            qs = qs.filter(service_type=service)
        if s := request.query_params.get('status'):
            qs = qs.filter(status=s)

        # Same page/page_size convention as CustomerMyOrdersView (/api/orders/my/).
        page = max(int(request.query_params.get('page', 1)), 1)
        page_size = min(max(int(request.query_params.get('page_size', 20)), 1), 100)
        total = qs.count()
        start = (page - 1) * page_size
        page_qs = qs[start : start + page_size]

        response = success_response(
            {
                'results': OrderSerializer(page_qs, many=True).data,
                'count': total,
                'page': page,
                'page_size': page_size,
                'total_pages': (total + page_size - 1) // page_size if total else 1,
            },
            message='Prefer GET /api/orders/my/ for new clients.',
        )
        response['Deprecation'] = 'true'
        response['Link'] = '</api/orders/my/>; rel="successor-version"'
        return response


class OrderDetailView(generics.RetrieveAPIView):
    """GET /api/orders/<order_number>/"""
    permission_classes = [IsAuthenticated]
    serializer_class = OrderSerializer
    lookup_field = 'order_number'

    def get_queryset(self):
        from rb.order_models import Order
        return Order.objects.filter(user=self.request.user).prefetch_related(
            'items', 'status_logs'
        ).select_related(
            'restaurant', 'branch', 'delivery_address', 'delivery_agent'
        )


class CancelOrderView(APIView):
    """POST /api/orders/<order_number>/cancel/"""
    permission_classes = [IsAuthenticated]

    def post(self, request, order_number):
        from rb.order_models import Order
        try:
            order = Order.objects.get(order_number=order_number, user=request.user)
        except Order.DoesNotExist:
            return Response({'detail': 'Order not found.'}, status=404)

        if order.status not in (Order.Status.PENDING, Order.Status.CONFIRMED):
            return Response(
                {'detail': f'Cannot cancel order with status: {order.status}.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        from django.utils import timezone

        from rb.takeaway_services import log_order_status_change
        from rb.tax_refund_services import record_tax_refund_after_cancel

        old_status = order.status
        order.status = Order.Status.CANCELLED
        order.cancelled_at = timezone.now()
        order.cancelled_reason = 'Cancelled by customer'
        order.save(update_fields=['status', 'cancelled_at', 'cancelled_reason', 'updated_at'])
        log_order_status_change(order, old_status, order.status, changed_by=request.user)
        record_tax_refund_after_cancel(order, reason=order.cancelled_reason)
        return Response(OrderSerializer(order).data)


class ActiveOrderView(APIView):
    """GET /api/orders/active/ — most recent in-progress order for the customer."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        from django.utils import timezone

        from rb.order_models import Order

        active_statuses = [
            Order.Status.PENDING,
            Order.Status.ACCEPTED,
            Order.Status.CONFIRMED,
            Order.Status.PREPARING,
            Order.Status.READY,
            Order.Status.READY_FOR_PICKUP,
            Order.Status.OUT_FOR_DELIVERY,
            Order.Status.PICKED_UP,
        ]
        order = (
            Order.objects.filter(user=request.user, status__in=active_statuses)
            .select_related('restaurant')
            .order_by('-created_at')
            .first()
        )

        if not order:
            return Response({})

        estimated_minutes = None
        if order.estimated_ready_at:
            delta = order.estimated_ready_at - timezone.now()
            estimated_minutes = max(0, int(delta.total_seconds() / 60))
        elif order.estimated_delivery_minutes is not None:
            estimated_minutes = order.estimated_delivery_minutes

        return Response({
            'id': order.id,
            'order_number': order.order_number,
            'status': order.status,
            'restaurant_name': order.restaurant.name if order.restaurant else '',
            'service_type': order.service_type,
            'estimated_minutes': estimated_minutes,
        })
