from decimal import Decimal

from rest_framework import serializers

from inventory.models import (
    InventoryCategory,
    InventoryItem,
    LowStockAlert,
    MenuItemIngredient,
    PurchaseRequest,
    StockTransaction,
)
from menu.models import MenuItem
from rb.models import Restaurant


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

    class Meta:
        model = InventoryItem
        fields = (
            'id',
            'restaurant',
            'category',
            'category_name',
            'name',
            'unit',
            'current_qty',
            'reorder_qty',
            'cost_per_unit',
            'is_active',
            'is_low_stock',
            'created_at',
        )
        read_only_fields = ('id', 'restaurant', 'current_qty', 'created_at', 'is_low_stock')

    def get_category_name(self, obj):
        return obj.category.name if obj.category_id else None

    def get_is_low_stock(self, obj):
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
    created_by_name = serializers.SerializerMethodField()

    class Meta:
        model = StockTransaction
        fields = (
            'id',
            'inventory_item',
            'inventory_item_name',
            'inventory_item_unit',
            'transaction_type',
            'quantity',
            'reference_order',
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
        if tx_type in (StockTransaction.Type.IN, StockTransaction.Type.WASTE) and qty < 0:
            raise serializers.ValidationError({'quantity': 'Quantity must be positive for this type.'})
        return attrs


class PurchaseRequestSerializer(serializers.ModelSerializer):
    inventory_item_name = serializers.CharField(source='inventory_item.name', read_only=True)
    raised_by_name = serializers.SerializerMethodField()
    approved_by_name = serializers.SerializerMethodField()

    class Meta:
        model = PurchaseRequest
        fields = (
            'id',
            'inventory_item',
            'inventory_item_name',
            'restaurant',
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
    current_qty = serializers.DecimalField(
        source='inventory_item.current_qty',
        max_digits=10,
        decimal_places=3,
        read_only=True,
    )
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
            'current_qty',
            'reorder_qty',
            'unit',
            'is_resolved',
            'created_at',
        )
        read_only_fields = fields


class InventoryDashboardSerializer(serializers.Serializer):
    total_items = serializers.IntegerField()
    low_stock_count = serializers.IntegerField()
    pending_purchase_requests = serializers.IntegerField()
    recent_transactions = StockTransactionSerializer(many=True)
    low_stock_alerts = LowStockAlertSerializer(many=True)
