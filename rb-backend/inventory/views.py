from django.shortcuts import get_object_or_404
from django.utils.dateparse import parse_date
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from inventory.models import (
    InventoryCategory,
    InventoryItem,
    LowStockAlert,
    MenuItemIngredient,
    PurchaseRequest,
    StockTransaction,
)
from inventory.permissions import (
    IsKitchenOrManagerOrOwner,
    IsManagerOfRestaurant,
    IsOwnerOfRestaurant,
    IsOwnerOrManager,
    parse_restaurant_id,
    user_owns_restaurant,
)
from inventory.serializers import (
    InventoryCategorySerializer,
    InventoryCategoryWriteSerializer,
    InventoryItemSerializer,
    InventoryItemWriteSerializer,
    LowStockAlertSerializer,
    MenuItemIngredientSerializer,
    MenuItemIngredientWriteSerializer,
    PurchaseRequestSerializer,
    PurchaseRequestStatusSerializer,
    PurchaseRequestWriteSerializer,
    StockTransactionSerializer,
    StockTransactionWriteSerializer,
)
from rb.models import Restaurant
from rb.restaurant_permissions import get_owner_restaurant_or_404
from rb.utils import error_response, success_list_response, success_response, validation_error_response


def _get_restaurant(request):
    restaurant_id = parse_restaurant_id(request)
    if restaurant_id is None:
        return None, error_response('restaurant_id is required.', status.HTTP_400_BAD_REQUEST)
    restaurant = Restaurant.objects.filter(id=restaurant_id).first()
    if restaurant is None:
        return None, error_response('Restaurant not found.', status.HTTP_404_NOT_FOUND)
    return restaurant, None


def _restaurant_context(request, restaurant):
    return {'request': request, 'restaurant': restaurant}


class InventoryDashboardView(APIView):
    permission_classes = [IsAuthenticated, IsOwnerOrManager]

    def get(self, request):
        restaurant, err = _get_restaurant(request)
        if err:
            return err

        items_qs = InventoryItem.objects.filter(restaurant=restaurant, is_active=True)
        total_items = items_qs.count()
        low_stock_count = sum(1 for item in items_qs if item.is_low_stock)
        pending_requests = PurchaseRequest.objects.filter(
            restaurant=restaurant,
            status=PurchaseRequest.Status.PENDING,
        ).count()
        alerts = (
            LowStockAlert.objects.filter(restaurant=restaurant, is_resolved=False)
            .select_related('inventory_item')[:20]
        )
        recent = (
            StockTransaction.objects.filter(inventory_item__restaurant=restaurant)
            .select_related('inventory_item', 'created_by')[:10]
        )
        return success_response(
            {
                'total_items': total_items,
                'low_stock_count': low_stock_count,
                'pending_purchase_requests': pending_requests,
                'low_stock_alerts': LowStockAlertSerializer(alerts, many=True).data,
                'recent_transactions': StockTransactionSerializer(recent, many=True).data,
            }
        )


class InventoryCategoryListCreateView(APIView):
    def get_permissions(self):
        if self.request.method == 'GET':
            return [IsAuthenticated(), IsOwnerOrManager()]
        return [IsAuthenticated(), IsOwnerOrManager()]

    def get(self, request):
        restaurant, err = _get_restaurant(request)
        if err:
            return err
        categories = InventoryCategory.objects.filter(restaurant=restaurant).order_by('name')
        return success_list_response(InventoryCategorySerializer(categories, many=True).data)

    def post(self, request):
        restaurant, err = _get_restaurant(request)
        if err:
            return err
        serializer = InventoryCategoryWriteSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        category = serializer.save(restaurant=restaurant)
        return success_response(
            InventoryCategorySerializer(category).data,
            message='Category created successfully',
            status=status.HTTP_201_CREATED,
        )


class InventoryCategoryDetailView(APIView):
    permission_classes = [IsAuthenticated, IsOwnerOfRestaurant]

    def put(self, request, pk):
        restaurant, err = _get_restaurant(request)
        if err:
            return err
        category = get_object_or_404(InventoryCategory, pk=pk, restaurant=restaurant)
        serializer = InventoryCategoryWriteSerializer(category, data=request.data, partial=True)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        category = serializer.save()
        return success_response(
            InventoryCategorySerializer(category).data,
            message='Category updated successfully',
        )

    def delete(self, request, pk):
        restaurant, err = _get_restaurant(request)
        if err:
            return err
        category = get_object_or_404(InventoryCategory, pk=pk, restaurant=restaurant)
        category.is_active = False
        category.save(update_fields=['is_active'])
        return success_response(None, message='Category deactivated')


class InventoryItemListCreateView(APIView):
    def get_permissions(self):
        if self.request.method == 'GET':
            return [IsAuthenticated(), IsKitchenOrManagerOrOwner()]
        return [IsAuthenticated(), IsOwnerOrManager()]

    def get(self, request):
        restaurant, err = _get_restaurant(request)
        if err:
            return err
        qs = InventoryItem.objects.filter(restaurant=restaurant).select_related('category')

        if request.query_params.get('is_active') == 'true':
            qs = qs.filter(is_active=True)
        elif request.query_params.get('is_active') == 'false':
            qs = qs.filter(is_active=False)

        category_id = request.query_params.get('category_id')
        if category_id:
            qs = qs.filter(category_id=category_id)

        search = (request.query_params.get('search') or '').strip()
        if search:
            qs = qs.filter(name__icontains=search)

        if request.query_params.get('low_stock') == 'true':
            qs = [item for item in qs if item.is_low_stock]
            return success_list_response(InventoryItemSerializer(qs, many=True).data)

        return success_list_response(InventoryItemSerializer(qs, many=True).data)

    def post(self, request):
        restaurant, err = _get_restaurant(request)
        if err:
            return err
        serializer = InventoryItemWriteSerializer(
            data=request.data,
            context=_restaurant_context(request, restaurant),
        )
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        item = serializer.save(restaurant=restaurant)
        return success_response(
            InventoryItemSerializer(item).data,
            message='Item created successfully',
            status=status.HTTP_201_CREATED,
        )


class InventoryItemDetailView(APIView):
    def get_permissions(self):
        if self.request.method == 'GET':
            return [IsAuthenticated(), IsKitchenOrManagerOrOwner()]
        return [IsAuthenticated(), IsOwnerOrManager()]

    def get(self, request, pk):
        restaurant, err = _get_restaurant(request)
        if err:
            return err
        item = get_object_or_404(
            InventoryItem.objects.select_related('category'),
            pk=pk,
            restaurant=restaurant,
        )
        return success_response(InventoryItemSerializer(item).data)

    def put(self, request, pk):
        restaurant, err = _get_restaurant(request)
        if err:
            return err
        item = get_object_or_404(InventoryItem, pk=pk, restaurant=restaurant)
        serializer = InventoryItemWriteSerializer(
            item,
            data=request.data,
            partial=True,
            context=_restaurant_context(request, restaurant),
        )
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        item = serializer.save()
        return success_response(
            InventoryItemSerializer(item).data,
            message='Item updated successfully',
        )

    def delete(self, request, pk):
        restaurant, err = _get_restaurant(request)
        if err:
            return err
        item = get_object_or_404(InventoryItem, pk=pk, restaurant=restaurant)
        item.is_active = False
        item.save(update_fields=['is_active'])
        return success_response(None, message='Item deactivated')


class MenuItemIngredientView(APIView):
    permission_classes = [IsAuthenticated, IsOwnerOrManager]

    def get(self, request):
        restaurant, err = _get_restaurant(request)
        if err:
            return err
        qs = MenuItemIngredient.objects.filter(
            menu_item__branch__restaurant=restaurant,
        ).select_related('menu_item', 'inventory_item')

        menu_item_id = request.query_params.get('menu_item_id')
        if menu_item_id:
            qs = qs.filter(menu_item_id=menu_item_id)

        return success_list_response(MenuItemIngredientSerializer(qs, many=True).data)

    def post(self, request):
        restaurant, err = _get_restaurant(request)
        if err:
            return err
        serializer = MenuItemIngredientWriteSerializer(
            data=request.data,
            context=_restaurant_context(request, restaurant),
        )
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        link = serializer.save()
        return success_response(
            MenuItemIngredientSerializer(link).data,
            message='Ingredient linked successfully',
            status=status.HTTP_201_CREATED,
        )

    def delete(self, request):
        restaurant, err = _get_restaurant(request)
        if err:
            return err
        link_id = request.query_params.get('id') or request.data.get('id')
        if not link_id:
            return error_response('id is required.', status.HTTP_400_BAD_REQUEST)
        link = get_object_or_404(
            MenuItemIngredient,
            pk=link_id,
            menu_item__branch__restaurant=restaurant,
        )
        link.delete()
        return success_response(None, message='Ingredient link removed')


class StockTransactionListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get_permissions(self):
        if self.request.method == 'GET':
            return [IsAuthenticated(), IsKitchenOrManagerOrOwner()]
        return [IsAuthenticated()]

    def _can_post_transaction(self, request, tx_type):
        restaurant_id = parse_restaurant_id(request)
        if restaurant_id is None:
            return False
        if tx_type in (StockTransaction.Type.IN, StockTransaction.Type.ADJUST):
            return (
                user_owns_restaurant(request.user, restaurant_id)
                or IsManagerOfRestaurant().has_permission(request, self)
            )
        if tx_type == StockTransaction.Type.WASTE:
            return IsKitchenOrManagerOrOwner().has_permission(request, self)
        if tx_type == StockTransaction.Type.OUT:
            return False
        return False

    def get(self, request):
        restaurant, err = _get_restaurant(request)
        if err:
            return err
        qs = StockTransaction.objects.filter(
            inventory_item__restaurant=restaurant,
        ).select_related('inventory_item', 'created_by')

        item_id = request.query_params.get('inventory_item_id')
        if item_id:
            qs = qs.filter(inventory_item_id=item_id)

        tx_type = request.query_params.get('transaction_type')
        if tx_type:
            qs = qs.filter(transaction_type=tx_type.upper())

        date_from = parse_date(request.query_params.get('date_from') or '')
        date_to = parse_date(request.query_params.get('date_to') or '')
        if date_from:
            qs = qs.filter(created_at__date__gte=date_from)
        if date_to:
            qs = qs.filter(created_at__date__lte=date_to)

        return success_list_response(StockTransactionSerializer(qs, many=True).data)

    def post(self, request):
        restaurant, err = _get_restaurant(request)
        if err:
            return err
        serializer = StockTransactionWriteSerializer(
            data=request.data,
            context=_restaurant_context(request, restaurant),
        )
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        tx_type = serializer.validated_data['transaction_type']
        if not self._can_post_transaction(request, tx_type):
            return error_response('You do not have permission for this transaction type.', status.HTTP_403_FORBIDDEN)

        transaction_obj = serializer.save(created_by=request.user)
        transaction_obj = StockTransaction.objects.select_related(
            'inventory_item', 'created_by',
        ).get(pk=transaction_obj.pk)
        return success_response(
            StockTransactionSerializer(transaction_obj).data,
            message='Transaction recorded successfully',
            status=status.HTTP_201_CREATED,
        )


class PurchaseRequestListCreateView(APIView):
    permission_classes = [IsAuthenticated, IsOwnerOrManager]

    def get(self, request):
        restaurant, err = _get_restaurant(request)
        if err:
            return err
        qs = PurchaseRequest.objects.filter(restaurant=restaurant).select_related(
            'inventory_item', 'raised_by', 'approved_by',
        )
        status_filter = request.query_params.get('status')
        if status_filter:
            qs = qs.filter(status=status_filter)
        return success_list_response(PurchaseRequestSerializer(qs, many=True).data)

    def post(self, request):
        restaurant, err = _get_restaurant(request)
        if err:
            return err
        serializer = PurchaseRequestWriteSerializer(
            data=request.data,
            context=_restaurant_context(request, restaurant),
        )
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        pr = serializer.save(restaurant=restaurant, raised_by=request.user)
        return success_response(
            PurchaseRequestSerializer(pr).data,
            message='Purchase request raised successfully',
            status=status.HTTP_201_CREATED,
        )


class PurchaseRequestDetailView(APIView):
    def get_permissions(self):
        if self.request.method == 'GET':
            return [IsAuthenticated(), IsOwnerOrManager()]
        return [IsAuthenticated(), IsOwnerOfRestaurant()]

    def get(self, request, pk):
        restaurant, err = _get_restaurant(request)
        if err:
            return err
        pr = get_object_or_404(
            PurchaseRequest.objects.select_related('inventory_item', 'raised_by', 'approved_by'),
            pk=pk,
            restaurant=restaurant,
        )
        return success_response(PurchaseRequestSerializer(pr).data)

    def patch(self, request, pk):
        restaurant, err = _get_restaurant(request)
        if err:
            return err
        get_owner_restaurant_or_404(request.user, restaurant.id)
        pr = get_object_or_404(PurchaseRequest, pk=pk, restaurant=restaurant)
        if pr.status != PurchaseRequest.Status.PENDING:
            return error_response('Only pending requests can be updated.', status.HTTP_400_BAD_REQUEST)
        serializer = PurchaseRequestStatusSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        pr.status = serializer.validated_data['status']
        pr.approved_by = request.user
        pr.save(update_fields=['status', 'approved_by', 'updated_at'])
        return success_response(
            PurchaseRequestSerializer(pr).data,
            message=f'Purchase request {pr.status}',
        )


class LowStockAlertListView(APIView):
    permission_classes = [IsAuthenticated, IsKitchenOrManagerOrOwner]

    def get(self, request):
        restaurant, err = _get_restaurant(request)
        if err:
            return err
        qs = LowStockAlert.objects.filter(restaurant=restaurant).select_related('inventory_item')
        if request.query_params.get('resolved') == 'true':
            qs = qs.filter(is_resolved=True)
        elif request.query_params.get('resolved') != 'all':
            qs = qs.filter(is_resolved=False)
        return success_list_response(LowStockAlertSerializer(qs, many=True).data)


class LowStockAlertResolveView(APIView):
    permission_classes = [IsAuthenticated, IsOwnerOrManager]

    def patch(self, request, pk):
        restaurant, err = _get_restaurant(request)
        if err:
            return err
        alert = get_object_or_404(LowStockAlert, pk=pk, restaurant=restaurant)
        alert.delete()
        return success_response(None, message='Alert resolved')
