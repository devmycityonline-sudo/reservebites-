from decimal import Decimal

from rest_framework import serializers

from inventory.models import (
    BranchStock,
    GRN,
    GRNLine,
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
    StockTransferItem,
    Vendor,
    VendorItem,
)
from menu.models import MenuItem
from rb.models import Branch, Restaurant


class InventoryCategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = InventoryCategory
        fields = ('id', 'name', 'is_active', 'created_at')
        read_only_fields = ('id', 'created_at')


class InventoryCategoryWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = InventoryCategory
        fields = ('name', 'is_active')

    def validate_name(self, value):
        name = (value or '').strip()
        if not name:
            raise serializers.ValidationError('Category name is required.')
        return name


class InventoryItemSerializer(serializers.ModelSerializer):
    category_name = serializers.SerializerMethodField()
    is_low_stock = serializers.SerializerMethodField()
    current_qty = serializers.SerializerMethodField()
    branch_id = serializers.SerializerMethodField()

    class Meta:
        model = InventoryItem
        fields = (
            'id',
            'restaurant',
            'category',
            'category_name',
            'name',
            'unit',
            'branch_id',
            'current_qty',
            'reorder_qty',
            'cost_per_unit',
            'allow_negative',
            'is_active',
            'is_low_stock',
            'created_at',
        )
        read_only_fields = ('id', 'restaurant', 'current_qty', 'created_at', 'is_low_stock', 'branch_id')

    def _branch_stock(self, obj):
        branch_stocks = self.context.get('branch_stocks') or {}
        return branch_stocks.get(obj.id)

    def get_category_name(self, obj):
        return obj.category.name if obj.category_id else None

    def get_branch_id(self, obj):
        branch = self.context.get('branch')
        return branch.id if branch else None

    def get_current_qty(self, obj):
        stock = self._branch_stock(obj)
        if stock is not None:
            return stock.current_qty
        return Decimal('0')

    def get_is_low_stock(self, obj):
        stock = self._branch_stock(obj)
        if stock is not None:
            return stock.is_low_stock
        return obj.current_qty <= obj.reorder_qty


class InventoryItemWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = InventoryItem
        fields = (
            'category',
            'name',
            'unit',
            'reorder_qty',
            'cost_per_unit',
            'allow_negative',
            'is_active',
        )

    def validate_name(self, value):
        name = (value or '').strip()
        if not name:
            raise serializers.ValidationError('Item name is required.')
        return name

    def validate_category(self, value):
        if value is None:
            return value
        restaurant = self.context.get('restaurant')
        if restaurant and value.restaurant_id != restaurant.id:
            raise serializers.ValidationError('Category does not belong to this restaurant.')
        return value


class MenuItemIngredientSerializer(serializers.ModelSerializer):
    menu_item_name = serializers.CharField(source='menu_item.name', read_only=True)
    inventory_item_name = serializers.CharField(source='inventory_item.name', read_only=True)
    inventory_item_unit = serializers.CharField(source='inventory_item.unit', read_only=True)

    class Meta:
        model = MenuItemIngredient
        fields = (
            'id',
            'menu_item',
            'menu_item_name',
            'inventory_item',
            'inventory_item_name',
            'inventory_item_unit',
            'quantity_used',
        )
        read_only_fields = ('id', 'menu_item_name', 'inventory_item_name', 'inventory_item_unit')


class MenuItemIngredientWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = MenuItemIngredient
        fields = ('menu_item', 'inventory_item', 'quantity_used')

    def validate(self, attrs):
        restaurant = self.context.get('restaurant')
        menu_item = attrs['menu_item']
        inventory_item = attrs['inventory_item']
        if restaurant:
            if menu_item.branch.restaurant_id != restaurant.id:
                raise serializers.ValidationError({'menu_item': 'Menu item not in this restaurant.'})
            if inventory_item.restaurant_id != restaurant.id:
                raise serializers.ValidationError({'inventory_item': 'Inventory item not in this restaurant.'})
        qty = attrs.get('quantity_used')
        if qty is not None and qty <= 0:
            raise serializers.ValidationError({'quantity_used': 'Must be greater than zero.'})
        return attrs


class StockTransactionSerializer(serializers.ModelSerializer):
    inventory_item_name = serializers.CharField(source='inventory_item.name', read_only=True)
    inventory_item_unit = serializers.CharField(source='inventory_item.unit', read_only=True)
    branch_name = serializers.CharField(source='branch.name', read_only=True)
    created_by_name = serializers.SerializerMethodField()

    class Meta:
        model = StockTransaction
        fields = (
            'id',
            'inventory_item',
            'inventory_item_name',
            'inventory_item_unit',
            'branch',
            'branch_name',
            'transaction_type',
            'quantity',
            'reference_order',
            'reference_transfer',
            'reference_audit',
            'reference_grn',
            'supplier_name',
            'notes',
            'created_by',
            'created_by_name',
            'created_at',
        )
        read_only_fields = fields

    def get_created_by_name(self, obj):
        if obj.created_by_id:
            return obj.created_by.full_name or obj.created_by.username
        return None


class StockTransactionWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = StockTransaction
        fields = (
            'inventory_item',
            'transaction_type',
            'quantity',
            'supplier_name',
            'notes',
        )

    def validate_inventory_item(self, value):
        restaurant = self.context.get('restaurant')
        if restaurant and value.restaurant_id != restaurant.id:
            raise serializers.ValidationError('Item does not belong to this restaurant.')
        return value

    def validate_quantity(self, value):
        if value == 0:
            raise serializers.ValidationError('Quantity cannot be zero.')
        return value

    def validate(self, attrs):
        tx_type = attrs.get('transaction_type')
        qty = attrs.get('quantity')
        notes = (attrs.get('notes') or '').strip()
        if tx_type in (StockTransaction.Type.IN, StockTransaction.Type.WASTE) and qty is not None and qty < 0:
            raise serializers.ValidationError({'quantity': 'Quantity must be positive for this type.'})

        if tx_type in (StockTransaction.Type.WASTE, StockTransaction.Type.ADJUST) and not notes:
            raise serializers.ValidationError(
                {'notes': 'A reason is required for wastage and adjustment entries.'}
            )

        branch = self.context.get('branch')
        inventory_item = attrs.get('inventory_item')
        if branch and inventory_item and tx_type in (
            StockTransaction.Type.WASTE,
            StockTransaction.Type.ADJUST,
        ):
            from inventory.services import get_or_create_branch_stock

            branch_stock = get_or_create_branch_stock(branch.id, inventory_item.id)
            available = branch_stock.current_qty
            if tx_type == StockTransaction.Type.WASTE:
                decrease = abs(qty) if qty is not None else Decimal('0')
            else:
                # ADJUST: negative quantity decreases stock
                decrease = abs(qty) if qty is not None and qty < 0 else Decimal('0')
            if (
                decrease > 0
                and not inventory_item.allow_negative
                and available < decrease
            ):
                raise serializers.ValidationError(
                    {
                        'quantity': (
                            f'Insufficient stock for {inventory_item.name} '
                            f'(available {available}).'
                        )
                    }
                )
        return attrs


class PurchaseRequestSerializer(serializers.ModelSerializer):
    inventory_item_name = serializers.CharField(source='inventory_item.name', read_only=True)
    branch_name = serializers.CharField(source='branch.name', read_only=True)
    raised_by_name = serializers.SerializerMethodField()
    approved_by_name = serializers.SerializerMethodField()

    class Meta:
        model = PurchaseRequest
        fields = (
            'id',
            'inventory_item',
            'inventory_item_name',
            'restaurant',
            'branch',
            'branch_name',
            'requested_qty',
            'urgency',
            'status',
            'raised_by',
            'raised_by_name',
            'approved_by',
            'approved_by_name',
            'notes',
            'created_at',
            'updated_at',
        )
        read_only_fields = (
            'id',
            'restaurant',
            'status',
            'raised_by',
            'raised_by_name',
            'approved_by',
            'approved_by_name',
            'created_at',
            'updated_at',
        )

    def get_raised_by_name(self, obj):
        if obj.raised_by_id:
            return obj.raised_by.full_name or obj.raised_by.username
        return None

    def get_approved_by_name(self, obj):
        if obj.approved_by_id:
            return obj.approved_by.full_name or obj.approved_by.username
        return None


class PurchaseRequestWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = PurchaseRequest
        fields = ('inventory_item', 'requested_qty', 'urgency', 'notes')

    def validate_inventory_item(self, value):
        restaurant = self.context.get('restaurant')
        if restaurant and value.restaurant_id != restaurant.id:
            raise serializers.ValidationError('Item does not belong to this restaurant.')
        return value

    def validate_requested_qty(self, value):
        if value <= 0:
            raise serializers.ValidationError('Requested quantity must be greater than zero.')
        return value


class PurchaseRequestStatusSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=PurchaseRequest.Status.choices)

    def validate_status(self, value):
        if value not in (PurchaseRequest.Status.APPROVED, PurchaseRequest.Status.REJECTED):
            raise serializers.ValidationError('Status must be approved or rejected.')
        return value


class LowStockAlertSerializer(serializers.ModelSerializer):
    item_name = serializers.CharField(source='inventory_item.name', read_only=True)
    branch_name = serializers.CharField(source='branch.name', read_only=True)
    current_qty = serializers.SerializerMethodField()
    reorder_qty = serializers.DecimalField(
        source='inventory_item.reorder_qty',
        max_digits=10,
        decimal_places=3,
        read_only=True,
    )
    unit = serializers.CharField(source='inventory_item.unit', read_only=True)

    class Meta:
        model = LowStockAlert
        fields = (
            'id',
            'inventory_item',
            'item_name',
            'branch',
            'branch_name',
            'current_qty',
            'reorder_qty',
            'unit',
            'is_resolved',
            'created_at',
        )
        read_only_fields = fields

    def get_current_qty(self, obj):
        stocks = self.context.get('branch_stocks') or {}
        stock = stocks.get((obj.branch_id, obj.inventory_item_id))
        if stock is not None:
            return stock.current_qty
        return obj.inventory_item.current_qty


class StockTransferItemSerializer(serializers.ModelSerializer):
    inventory_item_name = serializers.CharField(source='inventory_item.name', read_only=True)
    inventory_item_unit = serializers.CharField(source='inventory_item.unit', read_only=True)

    class Meta:
        model = StockTransferItem
        fields = (
            'id',
            'inventory_item',
            'inventory_item_name',
            'inventory_item_unit',
            'quantity_requested',
            'quantity_sent',
            'quantity_received',
        )
        read_only_fields = fields


class StockTransferItemWriteSerializer(serializers.Serializer):
    inventory_item = serializers.PrimaryKeyRelatedField(queryset=InventoryItem.objects.all())
    quantity_requested = serializers.DecimalField(max_digits=10, decimal_places=3)

    def validate_quantity_requested(self, value):
        if value <= 0:
            raise serializers.ValidationError('Quantity must be greater than zero.')
        return value


class StockTransferSerializer(serializers.ModelSerializer):
    source_branch_name = serializers.CharField(source='source_branch.name', read_only=True)
    destination_branch_name = serializers.CharField(source='destination_branch.name', read_only=True)
    requested_by_name = serializers.SerializerMethodField()
    approved_by_name = serializers.SerializerMethodField()
    received_by_name = serializers.SerializerMethodField()
    lines = StockTransferItemSerializer(many=True, read_only=True)

    class Meta:
        model = StockTransfer
        fields = (
            'id',
            'restaurant',
            'source_branch',
            'source_branch_name',
            'destination_branch',
            'destination_branch_name',
            'status',
            'notes',
            'requested_by',
            'requested_by_name',
            'approved_by',
            'approved_by_name',
            'received_by',
            'received_by_name',
            'requested_at',
            'approved_at',
            'sent_at',
            'received_at',
            'lines',
        )
        read_only_fields = fields

    def get_requested_by_name(self, obj):
        return obj.requested_by.full_name or obj.requested_by.username

    def get_approved_by_name(self, obj):
        if obj.approved_by_id:
            return obj.approved_by.full_name or obj.approved_by.username
        return None

    def get_received_by_name(self, obj):
        if obj.received_by_id:
            return obj.received_by.full_name or obj.received_by.username
        return None


class StockTransferCreateSerializer(serializers.Serializer):
    source_branch = serializers.PrimaryKeyRelatedField(queryset=Branch.objects.all())
    destination_branch = serializers.PrimaryKeyRelatedField(queryset=Branch.objects.all())
    notes = serializers.CharField(required=False, allow_blank=True, default='')
    lines = StockTransferItemWriteSerializer(many=True)

    def validate_lines(self, value):
        if not value:
            raise serializers.ValidationError('At least one line item is required.')
        return value


class StockTransferLineQuantitySerializer(serializers.Serializer):
    line_id = serializers.IntegerField()
    quantity = serializers.DecimalField(max_digits=10, decimal_places=3)

    def validate_quantity(self, value):
        if value < 0:
            raise serializers.ValidationError('Quantity cannot be negative.')
        return value


class StockTransferDispatchSerializer(serializers.Serializer):
    lines = StockTransferLineQuantitySerializer(many=True)

    def validate_lines(self, value):
        if not value:
            raise serializers.ValidationError('At least one line is required.')
        return value


class StockTransferReceiveSerializer(serializers.Serializer):
    lines = StockTransferLineQuantitySerializer(many=True)

    def validate_lines(self, value):
        if not value:
            raise serializers.ValidationError('At least one line is required.')
        return value


class InventoryDashboardSerializer(serializers.Serializer):
    total_items = serializers.IntegerField()
    low_stock_count = serializers.IntegerField()
    pending_purchase_requests = serializers.IntegerField()
    pending_transfers = serializers.IntegerField(required=False, default=0)
    recent_transactions = StockTransactionSerializer(many=True)
    low_stock_alerts = LowStockAlertSerializer(many=True)


class StockAuditLineSerializer(serializers.ModelSerializer):
    inventory_item_name = serializers.CharField(source='inventory_item.name', read_only=True)
    inventory_item_unit = serializers.CharField(source='inventory_item.unit', read_only=True)
    variance = serializers.SerializerMethodField()

    class Meta:
        model = StockAuditLine
        fields = (
            'id',
            'inventory_item',
            'inventory_item_name',
            'inventory_item_unit',
            'system_qty',
            'counted_qty',
            'variance',
            'notes',
        )
        read_only_fields = (
            'id',
            'inventory_item',
            'inventory_item_name',
            'inventory_item_unit',
            'system_qty',
            'variance',
        )

    def get_variance(self, obj):
        return obj.variance


class StockAuditSerializer(serializers.ModelSerializer):
    branch_name = serializers.CharField(source='branch.name', read_only=True)
    initiated_by_name = serializers.SerializerMethodField()
    lines = StockAuditLineSerializer(many=True, read_only=True)
    variance_line_count = serializers.SerializerMethodField()

    class Meta:
        model = StockAudit
        fields = (
            'id',
            'restaurant',
            'branch',
            'branch_name',
            'initiated_by',
            'initiated_by_name',
            'status',
            'started_at',
            'completed_at',
            'lines',
            'variance_line_count',
        )
        read_only_fields = fields

    def get_initiated_by_name(self, obj):
        return obj.initiated_by.full_name or obj.initiated_by.username

    def get_variance_line_count(self, obj):
        return sum(1 for line in obj.lines.all() if line.variance not in (None, 0))


class StockAuditLineUpdateRowSerializer(serializers.Serializer):
    inventory_item_id = serializers.IntegerField()
    counted_qty = serializers.DecimalField(max_digits=10, decimal_places=3)
    notes = serializers.CharField(required=False, allow_blank=True, default='')


class StockAuditLineUpdateSerializer(serializers.Serializer):
    lines = StockAuditLineUpdateRowSerializer(many=True)

    def validate_lines(self, value):
        if not value:
            raise serializers.ValidationError('At least one line is required.')
        return value


class VendorItemSerializer(serializers.ModelSerializer):
    inventory_item_name = serializers.CharField(source='inventory_item.name', read_only=True)
    inventory_item_unit = serializers.CharField(source='inventory_item.unit', read_only=True)

    class Meta:
        model = VendorItem
        fields = (
            'id',
            'inventory_item',
            'inventory_item_name',
            'inventory_item_unit',
            'rate',
            'is_preferred',
        )
        read_only_fields = ('id', 'inventory_item_name', 'inventory_item_unit')


class VendorSerializer(serializers.ModelSerializer):
    items = VendorItemSerializer(many=True, read_only=True)

    class Meta:
        model = Vendor
        fields = (
            'id',
            'restaurant',
            'name',
            'contact_person',
            'phone',
            'email',
            'address',
            'is_active',
            'created_at',
            'items',
        )
        read_only_fields = ('id', 'restaurant', 'created_at', 'items')


class VendorWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = Vendor
        fields = ('name', 'contact_person', 'phone', 'email', 'address', 'is_active')


class VendorItemWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = VendorItem
        fields = ('inventory_item', 'rate', 'is_preferred')

    def validate_inventory_item(self, value):
        restaurant = self.context.get('restaurant')
        if restaurant and value.restaurant_id != restaurant.id:
            raise serializers.ValidationError('Item does not belong to this restaurant.')
        return value


class PurchaseOrderLineSerializer(serializers.ModelSerializer):
    inventory_item_name = serializers.CharField(source='inventory_item.name', read_only=True)
    inventory_item_unit = serializers.CharField(source='inventory_item.unit', read_only=True)
    pending_qty = serializers.SerializerMethodField()

    class Meta:
        model = PurchaseOrderLine
        fields = (
            'id',
            'inventory_item',
            'inventory_item_name',
            'inventory_item_unit',
            'ordered_qty',
            'rate',
            'received_qty',
            'pending_qty',
        )
        read_only_fields = fields

    def get_pending_qty(self, obj):
        return max(obj.ordered_qty - obj.received_qty, Decimal('0'))


class PurchaseOrderLineWriteSerializer(serializers.Serializer):
    inventory_item = serializers.PrimaryKeyRelatedField(queryset=InventoryItem.objects.all())
    ordered_qty = serializers.DecimalField(max_digits=10, decimal_places=3)
    rate = serializers.DecimalField(max_digits=10, decimal_places=2, required=False, default=Decimal('0'))

    def validate_ordered_qty(self, value):
        if value <= 0:
            raise serializers.ValidationError('Ordered quantity must be greater than zero.')
        return value


class PurchaseOrderSerializer(serializers.ModelSerializer):
    vendor_name = serializers.CharField(source='vendor.name', read_only=True)
    branch_name = serializers.CharField(source='branch.name', read_only=True)
    created_by_name = serializers.SerializerMethodField()
    lines = PurchaseOrderLineSerializer(many=True, read_only=True)

    class Meta:
        model = PurchaseOrder
        fields = (
            'id',
            'restaurant',
            'branch',
            'branch_name',
            'vendor',
            'vendor_name',
            'status',
            'created_by',
            'created_by_name',
            'expected_delivery_date',
            'notes',
            'created_at',
            'updated_at',
            'lines',
        )
        read_only_fields = fields

    def get_created_by_name(self, obj):
        if obj.created_by_id:
            return obj.created_by.full_name or obj.created_by.username
        return None


class PurchaseOrderWriteSerializer(serializers.Serializer):
    branch = serializers.PrimaryKeyRelatedField(queryset=Branch.objects.all())
    vendor = serializers.PrimaryKeyRelatedField(queryset=Vendor.objects.all())
    expected_delivery_date = serializers.DateField(required=False, allow_null=True)
    notes = serializers.CharField(required=False, allow_blank=True, default='')
    lines = PurchaseOrderLineWriteSerializer(many=True)

    def validate(self, attrs):
        restaurant = self.context.get('restaurant')
        branch = attrs['branch']
        vendor = attrs['vendor']
        if restaurant:
            if branch.restaurant_id != restaurant.id:
                raise serializers.ValidationError({'branch': 'Branch does not belong to this restaurant.'})
            if vendor.restaurant_id != restaurant.id:
                raise serializers.ValidationError({'vendor': 'Vendor does not belong to this restaurant.'})
        lines = attrs.get('lines', [])
        if not lines:
            raise serializers.ValidationError({'lines': 'At least one line is required.'})
        item_ids = [row['inventory_item'].id for row in lines]
        if len(item_ids) != len(set(item_ids)):
            raise serializers.ValidationError({'lines': 'Duplicate items are not allowed.'})
        for row in lines:
            if row['inventory_item'].restaurant_id != restaurant.id:
                raise serializers.ValidationError({'lines': 'All items must belong to this restaurant.'})
        return attrs


class GRNLineSerializer(serializers.ModelSerializer):
    inventory_item_name = serializers.CharField(source='po_line.inventory_item.name', read_only=True)
    po_line_id = serializers.IntegerField(source='po_line.id', read_only=True)

    class Meta:
        model = GRNLine
        fields = (
            'id',
            'po_line_id',
            'inventory_item_name',
            'received_qty',
            'rejected_qty',
            'rejection_reason',
        )
        read_only_fields = fields


class GRNSerializer(serializers.ModelSerializer):
    received_by_name = serializers.SerializerMethodField()
    lines = GRNLineSerializer(many=True, read_only=True)

    class Meta:
        model = GRN
        fields = (
            'id',
            'purchase_order',
            'received_by',
            'received_by_name',
            'received_at',
            'notes',
            'lines',
        )
        read_only_fields = fields

    def get_received_by_name(self, obj):
        if obj.received_by_id:
            return obj.received_by.full_name or obj.received_by.username
        return None


class GRNLineWriteSerializer(serializers.Serializer):
    po_line_id = serializers.IntegerField()
    received_qty = serializers.DecimalField(max_digits=10, decimal_places=3)
    rejected_qty = serializers.DecimalField(max_digits=10, decimal_places=3, required=False, default=Decimal('0'))
    rejection_reason = serializers.CharField(required=False, allow_blank=True, default='')


class GRNWriteSerializer(serializers.Serializer):
    notes = serializers.CharField(required=False, allow_blank=True, default='')
    lines = GRNLineWriteSerializer(many=True)

    def validate_lines(self, value):
        if not value:
            raise serializers.ValidationError('At least one line is required.')
        return value
