from decimal import Decimal

from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils.dateparse import parse_date
from rest_framework import status
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from rb.business_timezone import filter_on_business_date_range

from inventory.branch_context import (
    assert_user_can_access_branch,
    assert_user_can_access_transfer,
    resolve_branch,
    staff_branch_ids_for_user,
)
from inventory.models import (
    BranchStock,
    GRN,
    InventoryCategory,
    InventoryItem,
    LowStockAlert,
    MenuItemIngredient,
    PurchaseOrder,
    PurchaseOrderLine,
    PurchaseRequest,
    StockAudit,
    StockAuditLine,
    StockTransaction,
    StockTransfer,
    Vendor,
    VendorItem,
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
    StockAuditLineUpdateSerializer,
    StockAuditSerializer,
    GRNWriteSerializer,
    GRNSerializer,
    PurchaseOrderSerializer,
    PurchaseOrderWriteSerializer,
    StockTransactionSerializer,
    StockTransactionWriteSerializer,
    StockTransferCreateSerializer,
    StockTransferDispatchSerializer,
    StockTransferReceiveSerializer,
    StockTransferSerializer,
    VendorItemWriteSerializer,
    VendorSerializer,
    VendorWriteSerializer,
)
from inventory.audit_services import AuditError, complete_stock_audit, start_stock_audit, update_audit_line_counts
from inventory.procurement_services import (
    ProcurementError,
    build_po_variance_report,
    cancel_purchase_order,
    create_grn,
    send_purchase_order,
)
from inventory.services import (
    InsufficientStockError,
    TransferError,
    approve_stock_transfer,
    cancel_stock_transfer,
    create_stock_transfer,
    receive_stock_transfer,
    reject_stock_transfer,
    send_stock_transfer,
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


def _restaurant_context(request, restaurant, branch=None):
    ctx = {'request': request, 'restaurant': restaurant}
    if branch is not None:
        ctx['branch'] = branch
    return ctx


def _branch_stock_map(branch, item_ids=None):
    qs = BranchStock.objects.filter(branch=branch).select_related('inventory_item')
    if item_ids is not None:
        qs = qs.filter(inventory_item_id__in=item_ids)
    return {row.inventory_item_id: row for row in qs}


def _serialize_items(items, branch):
    stocks = _branch_stock_map(branch, [i.id for i in items])
    ctx = {'branch': branch, 'branch_stocks': stocks}
    return InventoryItemSerializer(items, many=True, context=ctx).data


def _serialize_alerts(alerts):
    if not alerts:
        return []
    keys = {(a.branch_id, a.inventory_item_id) for a in alerts}
    branch_ids = {k[0] for k in keys}
    item_ids = {k[1] for k in keys}
    stocks = {
        (s.branch_id, s.inventory_item_id): s
        for s in BranchStock.objects.filter(
            branch_id__in=branch_ids,
            inventory_item_id__in=item_ids,
        )
    }
    return LowStockAlertSerializer(alerts, many=True, context={'branch_stocks': stocks}).data


def _resolve_branch_or_error(request, restaurant):
    try:
        return resolve_branch(request, restaurant), None
    except PermissionDenied as exc:
        return None, error_response(str(exc.detail), status.HTTP_403_FORBIDDEN)


class InventoryDashboardView(APIView):
    permission_classes = [IsAuthenticated, IsOwnerOrManager]

    def get(self, request):
        restaurant, err = _get_restaurant(request)
        if err:
            return err
        branch, err = _resolve_branch_or_error(request, restaurant)
        if err:
            return err

        items_qs = InventoryItem.objects.filter(restaurant=restaurant, is_active=True)
        stocks = _branch_stock_map(branch, list(items_qs.values_list('id', flat=True)))
        total_items = items_qs.count()
        low_stock_count = sum(
            1 for item in items_qs if stocks.get(item.id, None) and stocks[item.id].is_low_stock
        )
        pending_requests = PurchaseRequest.objects.filter(
            restaurant=restaurant,
            branch=branch,
            status=PurchaseRequest.Status.PENDING,
        ).count()
        pending_transfers = StockTransfer.objects.filter(
            restaurant=restaurant,
            status__in=(
                StockTransfer.Status.REQUESTED,
                StockTransfer.Status.APPROVED,
                StockTransfer.Status.IN_TRANSIT,
            ),
        ).filter(
            Q(source_branch=branch) | Q(destination_branch=branch)
        ).count()
        alerts = list(
            LowStockAlert.objects.filter(restaurant=restaurant, branch=branch, is_resolved=False)
            .select_related('inventory_item', 'branch')[:20]
        )
        recent = (
            StockTransaction.objects.filter(
                inventory_item__restaurant=restaurant,
                branch=branch,
            )
            .select_related('inventory_item', 'created_by', 'branch')[:10]
        )
        return success_response(
            {
                'branch_id': branch.id,
                'total_items': total_items,
                'low_stock_count': low_stock_count,
                'pending_purchase_requests': pending_requests,
                'pending_transfers': pending_transfers,
                'low_stock_alerts': _serialize_alerts(alerts),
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
        branch, err = _resolve_branch_or_error(request, restaurant)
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

        items = list(qs)
        stocks = _branch_stock_map(branch, [i.id for i in items])

        if request.query_params.get('low_stock') == 'true':
            items = [item for item in items if stocks.get(item.id) and stocks[item.id].is_low_stock]

        return success_list_response(_serialize_items(items, branch))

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
        branch, err = _resolve_branch_or_error(request, restaurant)
        if err:
            return err
        return success_response(
            _serialize_items([item], branch)[0],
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
        branch, err = _resolve_branch_or_error(request, restaurant)
        if err:
            return err
        item = get_object_or_404(
            InventoryItem.objects.select_related('category'),
            pk=pk,
            restaurant=restaurant,
        )
        return success_response(_serialize_items([item], branch)[0])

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
        branch, err = _resolve_branch_or_error(request, restaurant)
        if err:
            return err
        return success_response(
            _serialize_items([item], branch)[0],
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
        branch, err = _resolve_branch_or_error(request, restaurant)
        if err:
            return err

        qs = StockTransaction.objects.filter(
            inventory_item__restaurant=restaurant,
            branch=branch,
        ).select_related('inventory_item', 'created_by', 'branch')

        item_id = request.query_params.get('inventory_item_id')
        if item_id:
            qs = qs.filter(inventory_item_id=item_id)

        tx_type = request.query_params.get('transaction_type')
        if tx_type:
            qs = qs.filter(transaction_type=tx_type.upper())

        date_from = parse_date(request.query_params.get('date_from') or '')
        date_to = parse_date(request.query_params.get('date_to') or '')
        qs = filter_on_business_date_range(
            qs,
            'created_at',
            date_from=date_from,
            date_to=date_to,
        )

        return success_list_response(StockTransactionSerializer(qs, many=True).data)

    def post(self, request):
        restaurant, err = _get_restaurant(request)
        if err:
            return err
        branch, err = _resolve_branch_or_error(request, restaurant)
        if err:
            return err

        serializer = StockTransactionWriteSerializer(
            data=request.data,
            context=_restaurant_context(request, restaurant, branch),
        )
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        tx_type = serializer.validated_data['transaction_type']
        if not self._can_post_transaction(request, tx_type):
            return error_response('You do not have permission for this transaction type.', status.HTTP_403_FORBIDDEN)

        with transaction.atomic():
            transaction_obj = serializer.save(created_by=request.user, branch=branch)
            transaction_obj = StockTransaction.objects.select_related(
                'inventory_item', 'created_by', 'branch',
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
        branch, err = _resolve_branch_or_error(request, restaurant)
        if err:
            return err

        qs = PurchaseRequest.objects.filter(restaurant=restaurant, branch=branch).select_related(
            'inventory_item', 'raised_by', 'approved_by', 'branch',
        )
        status_filter = request.query_params.get('status')
        if status_filter:
            qs = qs.filter(status=status_filter)
        return success_list_response(PurchaseRequestSerializer(qs, many=True).data)

    def post(self, request):
        restaurant, err = _get_restaurant(request)
        if err:
            return err
        branch, err = _resolve_branch_or_error(request, restaurant)
        if err:
            return err

        serializer = PurchaseRequestWriteSerializer(
            data=request.data,
            context=_restaurant_context(request, restaurant, branch),
        )
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        pr = serializer.save(restaurant=restaurant, branch=branch, raised_by=request.user)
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
        branch, err = _resolve_branch_or_error(request, restaurant)
        if err:
            return err
        pr = get_object_or_404(
            PurchaseRequest.objects.select_related('inventory_item', 'raised_by', 'approved_by', 'branch'),
            pk=pk,
            restaurant=restaurant,
            branch=branch,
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

        if pr.status == PurchaseRequest.Status.APPROVED:
            from inventory.models import Vendor, VendorItem

            vendor_item = (
                VendorItem.objects.filter(
                    inventory_item=pr.inventory_item,
                    is_preferred=True,
                )
                .select_related('vendor')
                .first()
            )
            if vendor_item is None:
                vendor_item = (
                    VendorItem.objects.filter(inventory_item=pr.inventory_item)
                    .select_related('vendor')
                    .first()
                )
            vendor = vendor_item.vendor if vendor_item else Vendor.objects.filter(
                restaurant=restaurant,
            ).first()
            if vendor is not None:
                rate = vendor_item.rate if vendor_item else Decimal('0')
                with transaction.atomic():
                    po = PurchaseOrder.objects.create(
                        restaurant=restaurant,
                        branch=pr.branch,
                        vendor=vendor,
                        created_by=request.user,
                        notes=f'Created from purchase request #{pr.pk}',
                        purchase_request=pr,
                    )
                    PurchaseOrderLine.objects.create(
                        purchase_order=po,
                        inventory_item=pr.inventory_item,
                        ordered_qty=pr.requested_qty,
                        rate=rate,
                    )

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
        branch, err = _resolve_branch_or_error(request, restaurant)
        if err:
            return err

        qs = LowStockAlert.objects.filter(restaurant=restaurant, branch=branch).select_related(
            'inventory_item', 'branch',
        )
        if request.query_params.get('resolved') == 'true':
            qs = qs.filter(is_resolved=True)
        elif request.query_params.get('resolved') != 'all':
            qs = qs.filter(is_resolved=False)
        return success_list_response(_serialize_alerts(list(qs)))


class LowStockAlertResolveView(APIView):
    permission_classes = [IsAuthenticated, IsOwnerOrManager]

    def patch(self, request, pk):
        restaurant, err = _get_restaurant(request)
        if err:
            return err
        branch, err = _resolve_branch_or_error(request, restaurant)
        if err:
            return err
        alert = get_object_or_404(LowStockAlert, pk=pk, restaurant=restaurant, branch=branch)
        alert.delete()
        return success_response(None, message='Alert resolved')


class StockTransferListCreateView(APIView):
    permission_classes = [IsAuthenticated, IsOwnerOrManager]

    def get(self, request):
        restaurant, err = _get_restaurant(request)
        if err:
            return err

        qs = StockTransfer.objects.filter(restaurant=restaurant).select_related(
            'source_branch', 'destination_branch', 'requested_by', 'approved_by', 'received_by',
        ).prefetch_related('lines__inventory_item')

        direction = request.query_params.get('direction')
        branch_id = request.query_params.get('branch_id')
        if branch_id:
            try:
                bid = int(branch_id)
            except (TypeError, ValueError):
                return error_response('Invalid branch_id.', status.HTTP_400_BAD_REQUEST)
            if direction == 'incoming':
                qs = qs.filter(destination_branch_id=bid)
            elif direction == 'outgoing':
                qs = qs.filter(source_branch_id=bid)
            else:
                from django.db.models import Q
                qs = qs.filter(Q(source_branch_id=bid) | Q(destination_branch_id=bid))
        elif not user_owns_restaurant(request.user, restaurant.id):
            allowed = staff_branch_ids_for_user(request.user, restaurant.id)
            if not allowed:
                return error_response('branch_id is required.', status.HTTP_400_BAD_REQUEST)
            from django.db.models import Q
            qs = qs.filter(
                Q(source_branch_id__in=allowed) | Q(destination_branch_id__in=allowed)
            )

        status_filter = request.query_params.get('status')
        if status_filter:
            qs = qs.filter(status=status_filter)

        return success_list_response(StockTransferSerializer(qs, many=True).data)

    def post(self, request):
        restaurant, err = _get_restaurant(request)
        if err:
            return err

        serializer = StockTransferCreateSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        data = serializer.validated_data
        if data['source_branch'].restaurant_id != restaurant.id:
            return error_response('Source branch not in this restaurant.', status.HTTP_400_BAD_REQUEST)
        if data['destination_branch'].restaurant_id != restaurant.id:
            return error_response('Destination branch not in this restaurant.', status.HTTP_400_BAD_REQUEST)

        lines = [
            {
                'inventory_item': line['inventory_item'],
                'quantity_requested': line['quantity_requested'],
            }
            for line in data['lines']
        ]
        try:
            transfer = create_stock_transfer(
                restaurant=restaurant,
                source_branch=data['source_branch'],
                destination_branch=data['destination_branch'],
                lines=lines,
                requested_by=request.user,
                notes=data.get('notes', ''),
            )
        except TransferError as exc:
            return error_response(exc.message, exc.status_code)

        transfer = StockTransfer.objects.prefetch_related('lines__inventory_item').get(pk=transfer.pk)
        return success_response(
            StockTransferSerializer(transfer).data,
            message='Transfer request created',
            status=status.HTTP_201_CREATED,
        )


class StockTransferDetailView(APIView):
    permission_classes = [IsAuthenticated, IsOwnerOrManager]

    def get(self, request, pk):
        restaurant, err = _get_restaurant(request)
        if err:
            return err
        transfer = get_object_or_404(
            StockTransfer.objects.prefetch_related('lines__inventory_item').select_related(
                'source_branch', 'destination_branch', 'requested_by', 'approved_by', 'received_by',
            ),
            pk=pk,
            restaurant=restaurant,
        )
        assert_user_can_access_transfer(request.user, restaurant.id, transfer)
        return success_response(StockTransferSerializer(transfer).data)


def _get_transfer_or_404(restaurant, pk, user=None):
    transfer = get_object_or_404(
        StockTransfer.objects.prefetch_related('lines__inventory_item').select_related(
            'source_branch', 'destination_branch',
        ),
        pk=pk,
        restaurant=restaurant,
    )
    if user is not None:
        assert_user_can_access_transfer(user, restaurant.id, transfer)
    return transfer



class StockTransferApproveView(APIView):
    permission_classes = [IsAuthenticated, IsOwnerOrManager]

    def post(self, request, pk):
        restaurant, err = _get_restaurant(request)
        if err:
            return err
        transfer = _get_transfer_or_404(restaurant, pk, request.user)
        try:
            transfer = approve_stock_transfer(transfer, request.user)
        except TransferError as exc:
            return error_response(exc.message, exc.status_code)
        except InsufficientStockError as exc:
            return error_response(str(exc), status.HTTP_400_BAD_REQUEST)
        return success_response(StockTransferSerializer(transfer).data, message='Transfer approved')


class StockTransferRejectView(APIView):
    permission_classes = [IsAuthenticated, IsOwnerOrManager]

    def post(self, request, pk):
        restaurant, err = _get_restaurant(request)
        if err:
            return err
        transfer = _get_transfer_or_404(restaurant, pk, request.user)
        try:
            transfer = reject_stock_transfer(transfer, request.user)
        except TransferError as exc:
            return error_response(exc.message, exc.status_code)
        return success_response(StockTransferSerializer(transfer).data, message='Transfer rejected')


class StockTransferCancelView(APIView):
    permission_classes = [IsAuthenticated, IsOwnerOrManager]

    def post(self, request, pk):
        restaurant, err = _get_restaurant(request)
        if err:
            return err
        transfer = _get_transfer_or_404(restaurant, pk, request.user)
        try:
            transfer = cancel_stock_transfer(transfer, request.user)
        except TransferError as exc:
            return error_response(exc.message, exc.status_code)
        return success_response(StockTransferSerializer(transfer).data, message='Transfer cancelled')


class StockTransferSendView(APIView):
    permission_classes = [IsAuthenticated, IsOwnerOrManager]

    def post(self, request, pk):
        restaurant, err = _get_restaurant(request)
        if err:
            return err
        transfer = _get_transfer_or_404(restaurant, pk, request.user)
        serializer = StockTransferDispatchSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        line_map = {row['line_id']: row['quantity'] for row in serializer.validated_data['lines']}
        try:
            transfer = send_stock_transfer(transfer, request.user, line_map)
        except TransferError as exc:
            return error_response(exc.message, exc.status_code)
        except InsufficientStockError as exc:
            return error_response(str(exc), status.HTTP_400_BAD_REQUEST)

        transfer = StockTransfer.objects.prefetch_related('lines__inventory_item').get(pk=transfer.pk)
        return success_response(StockTransferSerializer(transfer).data, message='Transfer dispatched')


class StockTransferReceiveView(APIView):
    permission_classes = [IsAuthenticated, IsOwnerOrManager]

    def post(self, request, pk):
        restaurant, err = _get_restaurant(request)
        if err:
            return err
        transfer = _get_transfer_or_404(restaurant, pk, request.user)
        serializer = StockTransferReceiveSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        line_map = {row['line_id']: row['quantity'] for row in serializer.validated_data['lines']}
        try:
            transfer = receive_stock_transfer(transfer, request.user, line_map)
        except TransferError as exc:
            return error_response(exc.message, exc.status_code)

        transfer = StockTransfer.objects.prefetch_related('lines__inventory_item').get(pk=transfer.pk)
        return success_response(StockTransferSerializer(transfer).data, message='Transfer received')


def _get_audit_or_404(restaurant, pk, user=None):
    audit = get_object_or_404(
        StockAudit.objects.prefetch_related('lines__inventory_item').select_related(
            'branch', 'initiated_by'
        ),
        pk=pk,
        restaurant=restaurant,
    )
    if user is not None:
        assert_user_can_access_branch(user, restaurant.id, audit.branch_id)
    return audit


class StockAuditListCreateView(APIView):
    permission_classes = [IsAuthenticated, IsOwnerOrManager]

    def get(self, request):
        restaurant, err = _get_restaurant(request)
        if err:
            return err
        branch, err = _resolve_branch_or_error(request, restaurant)
        if err:
            return err
        audits = StockAudit.objects.filter(restaurant=restaurant, branch=branch).prefetch_related(
            'lines__inventory_item'
        ).select_related('branch', 'initiated_by')
        return success_list_response(StockAuditSerializer(audits, many=True).data)

    def post(self, request):
        restaurant, err = _get_restaurant(request)
        if err:
            return err
        branch, err = _resolve_branch_or_error(request, restaurant)
        if err:
            return err
        try:
            audit = start_stock_audit(branch=branch, initiated_by=request.user)
        except AuditError as exc:
            return error_response(str(exc), status.HTTP_400_BAD_REQUEST)
        audit = StockAudit.objects.prefetch_related('lines__inventory_item').select_related(
            'branch', 'initiated_by'
        ).get(pk=audit.pk)
        return success_response(
            StockAuditSerializer(audit).data,
            message='Stock audit started',
            status=status.HTTP_201_CREATED,
        )


class StockAuditDetailView(APIView):
    permission_classes = [IsAuthenticated, IsOwnerOrManager]

    def get(self, request, pk):
        restaurant, err = _get_restaurant(request)
        if err:
            return err
        audit = _get_audit_or_404(restaurant, pk, request.user)
        return success_response(StockAuditSerializer(audit).data)


class StockAuditLinesUpdateView(APIView):
    permission_classes = [IsAuthenticated, IsOwnerOrManager]

    def patch(self, request, pk):
        restaurant, err = _get_restaurant(request)
        if err:
            return err
        audit = _get_audit_or_404(restaurant, pk, request.user)
        serializer = StockAuditLineUpdateSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        try:
            update_audit_line_counts(audit=audit, lines_payload=serializer.validated_data['lines'])
        except AuditError as exc:
            return error_response(str(exc), status.HTTP_400_BAD_REQUEST)
        audit = _get_audit_or_404(restaurant, pk, request.user)
        return success_response(StockAuditSerializer(audit).data, message='Counts saved')


class StockAuditCompleteView(APIView):
    permission_classes = [IsAuthenticated, IsOwnerOrManager]

    def post(self, request, pk):
        restaurant, err = _get_restaurant(request)
        if err:
            return err
        audit = _get_audit_or_404(restaurant, pk, request.user)
        try:
            complete_stock_audit(audit=audit, completed_by=request.user)
        except AuditError as exc:
            return error_response(str(exc), status.HTTP_400_BAD_REQUEST)
        audit = _get_audit_or_404(restaurant, pk, request.user)
        return success_response(StockAuditSerializer(audit).data, message='Stock audit completed')


def _get_vendor_or_404(restaurant, pk):
    return get_object_or_404(
        Vendor.objects.prefetch_related('items__inventory_item'),
        pk=pk,
        restaurant=restaurant,
    )


def _get_po_or_404(restaurant, pk):
    return get_object_or_404(
        PurchaseOrder.objects.prefetch_related('lines__inventory_item').select_related(
            'vendor', 'branch', 'created_by'
        ),
        pk=pk,
        restaurant=restaurant,
    )


class VendorListCreateView(APIView):
    permission_classes = [IsAuthenticated, IsOwnerOrManager]

    def get(self, request):
        restaurant, err = _get_restaurant(request)
        if err:
            return err
        vendors = Vendor.objects.filter(restaurant=restaurant).prefetch_related('items__inventory_item')
        active_only = request.query_params.get('is_active')
        if active_only == 'true':
            vendors = vendors.filter(is_active=True)
        return success_list_response(VendorSerializer(vendors, many=True).data)

    def post(self, request):
        restaurant, err = _get_restaurant(request)
        if err:
            return err
        serializer = VendorWriteSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        vendor = Vendor.objects.create(restaurant=restaurant, **serializer.validated_data)
        return success_response(
            VendorSerializer(vendor).data,
            message='Vendor created',
            status=status.HTTP_201_CREATED,
        )


class VendorDetailView(APIView):
    permission_classes = [IsAuthenticated, IsOwnerOrManager]

    def get(self, request, pk):
        restaurant, err = _get_restaurant(request)
        if err:
            return err
        vendor = _get_vendor_or_404(restaurant, pk)
        return success_response(VendorSerializer(vendor).data)

    def put(self, request, pk):
        restaurant, err = _get_restaurant(request)
        if err:
            return err
        vendor = _get_vendor_or_404(restaurant, pk)
        serializer = VendorWriteSerializer(vendor, data=request.data, partial=True)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        vendor = serializer.save()
        vendor = _get_vendor_or_404(restaurant, pk)
        return success_response(VendorSerializer(vendor).data, message='Vendor updated')


class VendorItemListCreateView(APIView):
    permission_classes = [IsAuthenticated, IsOwnerOrManager]

    def post(self, request, pk):
        restaurant, err = _get_restaurant(request)
        if err:
            return err
        vendor = _get_vendor_or_404(restaurant, pk)
        serializer = VendorItemWriteSerializer(
            data=request.data,
            context=_restaurant_context(request, restaurant),
        )
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        item, created = VendorItem.objects.update_or_create(
            vendor=vendor,
            inventory_item=serializer.validated_data['inventory_item'],
            defaults={
                'rate': serializer.validated_data.get('rate', 0),
                'is_preferred': serializer.validated_data.get('is_preferred', False),
            },
        )
        vendor = _get_vendor_or_404(restaurant, pk)
        return success_response(
            VendorSerializer(vendor).data,
            message='Vendor item saved',
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )

    def delete(self, request, pk):
        restaurant, err = _get_restaurant(request)
        if err:
            return err
        vendor = _get_vendor_or_404(restaurant, pk)
        item_id = request.query_params.get('inventory_item_id') or request.data.get('inventory_item_id')
        if not item_id:
            return error_response('inventory_item_id is required.', status.HTTP_400_BAD_REQUEST)
        VendorItem.objects.filter(vendor=vendor, inventory_item_id=item_id).delete()
        vendor = _get_vendor_or_404(restaurant, pk)
        return success_response(VendorSerializer(vendor).data, message='Vendor item removed')


class PurchaseOrderListCreateView(APIView):
    permission_classes = [IsAuthenticated, IsOwnerOrManager]

    def get(self, request):
        restaurant, err = _get_restaurant(request)
        if err:
            return err
        branch, err = _resolve_branch_or_error(request, restaurant)
        if err:
            return err
        qs = PurchaseOrder.objects.filter(restaurant=restaurant, branch=branch).prefetch_related(
            'lines__inventory_item'
        ).select_related('vendor', 'branch', 'created_by')
        po_status = request.query_params.get('status')
        if po_status:
            qs = qs.filter(status=po_status)
        return success_list_response(PurchaseOrderSerializer(qs, many=True).data)

    def post(self, request):
        restaurant, err = _get_restaurant(request)
        if err:
            return err
        serializer = PurchaseOrderWriteSerializer(
            data=request.data,
            context=_restaurant_context(request, restaurant),
        )
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        data = serializer.validated_data
        assert_user_can_access_branch(request.user, restaurant.id, data['branch'].id)
        with transaction.atomic():
            po = PurchaseOrder.objects.create(
                restaurant=restaurant,
                branch=data['branch'],
                vendor=data['vendor'],
                created_by=request.user,
                expected_delivery_date=data.get('expected_delivery_date'),
                notes=data.get('notes', ''),
                purchase_request=data.get('purchase_request'),
            )
            for line in data['lines']:
                PurchaseOrderLine.objects.create(
                    purchase_order=po,
                    inventory_item=line['inventory_item'],
                    ordered_qty=line['ordered_qty'],
                    rate=line.get('rate', 0),
                )
        po = _get_po_or_404(restaurant, po.pk)
        return success_response(
            PurchaseOrderSerializer(po).data,
            message='Purchase order created',
            status=status.HTTP_201_CREATED,
        )


class PurchaseOrderDetailView(APIView):
    permission_classes = [IsAuthenticated, IsOwnerOrManager]

    def get(self, request, pk):
        restaurant, err = _get_restaurant(request)
        if err:
            return err
        po = _get_po_or_404(restaurant, pk)
        return success_response(PurchaseOrderSerializer(po).data)


class PurchaseOrderSendView(APIView):
    permission_classes = [IsAuthenticated, IsOwnerOrManager]

    def post(self, request, pk):
        restaurant, err = _get_restaurant(request)
        if err:
            return err
        po = _get_po_or_404(restaurant, pk)
        try:
            send_purchase_order(po=po)
        except ProcurementError as exc:
            return error_response(str(exc), status.HTTP_400_BAD_REQUEST)
        po = _get_po_or_404(restaurant, pk)
        return success_response(PurchaseOrderSerializer(po).data, message='Purchase order sent')


class PurchaseOrderCancelView(APIView):
    permission_classes = [IsAuthenticated, IsOwnerOrManager]

    def post(self, request, pk):
        restaurant, err = _get_restaurant(request)
        if err:
            return err
        po = _get_po_or_404(restaurant, pk)
        try:
            cancel_purchase_order(po=po)
        except ProcurementError as exc:
            return error_response(str(exc), status.HTTP_400_BAD_REQUEST)
        po = _get_po_or_404(restaurant, pk)
        return success_response(PurchaseOrderSerializer(po).data, message='Purchase order cancelled')


class GRNListCreateView(APIView):
    permission_classes = [IsAuthenticated, IsKitchenOrManagerOrOwner]

    def get(self, request):
        restaurant, err = _get_restaurant(request)
        if err:
            return err
        po_id = request.query_params.get('purchase_order_id')
        if not po_id:
            return error_response('purchase_order_id is required.', status.HTTP_400_BAD_REQUEST)
        po = _get_po_or_404(restaurant, po_id)
        grns = GRN.objects.filter(purchase_order=po).prefetch_related('lines__po_line__inventory_item')
        return success_list_response(GRNSerializer(grns, many=True).data)

    def post(self, request):
        restaurant, err = _get_restaurant(request)
        if err:
            return err
        po_id = request.query_params.get('purchase_order_id') or request.data.get('purchase_order_id')
        if not po_id:
            return error_response('purchase_order_id is required.', status.HTTP_400_BAD_REQUEST)
        po = _get_po_or_404(restaurant, po_id)
        serializer = GRNWriteSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        try:
            grn = create_grn(
                po=po,
                received_by=request.user,
                lines_payload=serializer.validated_data['lines'],
                notes=serializer.validated_data.get('notes', ''),
            )
        except ProcurementError as exc:
            return error_response(str(exc), status.HTTP_400_BAD_REQUEST)
        grn = GRN.objects.prefetch_related('lines__po_line__inventory_item').get(pk=grn.pk)
        po = _get_po_or_404(restaurant, po.pk)
        return success_response(
            {
                'grn': GRNSerializer(grn).data,
                'purchase_order': PurchaseOrderSerializer(po).data,
            },
            message='Goods receipt recorded',
            status=status.HTTP_201_CREATED,
        )


class PurchaseOrderVarianceReportView(APIView):
    permission_classes = [IsAuthenticated, IsOwnerOrManager]

    def get(self, request):
        restaurant, err = _get_restaurant(request)
        if err:
            return err
        branch = None
        branch_id = request.query_params.get('branch_id')
        if branch_id:
            branch, err = _resolve_branch_or_error(request, restaurant)
            if err:
                return err
        rows = build_po_variance_report(restaurant=restaurant, branch=branch)
        if request.query_params.get('format') == 'csv':
            import csv
            from io import StringIO

            from django.http import HttpResponse

            buffer = StringIO()
            writer = csv.writer(buffer)
            writer.writerow(
                [
                    'po_id',
                    'vendor',
                    'branch',
                    'status',
                    'item',
                    'ordered_qty',
                    'received_qty',
                    'rejected_qty',
                    'pending_qty',
                ]
            )
            for po in rows:
                for line in po['lines']:
                    writer.writerow(
                        [
                            po['purchase_order_id'],
                            po['vendor_name'],
                            po['branch_name'],
                            po['status'],
                            line['inventory_item_name'],
                            line['ordered_qty'],
                            line['grn_received_qty'],
                            line['grn_rejected_qty'],
                            line['pending_qty'],
                        ]
                    )
            response = HttpResponse(buffer.getvalue(), content_type='text/csv')
            response['Content-Disposition'] = 'attachment; filename="po_grn_variance.csv"'
            return response
        return success_list_response(rows)
