from django.contrib import admin

from inventory.models import (
    BranchStock,
    InventoryCategory,
    InventoryItem,
    LowStockAlert,
    MenuItemIngredient,
    PurchaseRequest,
    StockTransaction,
)


@admin.register(InventoryCategory)
class InventoryCategoryAdmin(admin.ModelAdmin):
    list_display = ('name', 'restaurant', 'is_active', 'created_at')
    list_filter = ('is_active', 'restaurant')
    search_fields = ('name',)


@admin.register(InventoryItem)
class InventoryItemAdmin(admin.ModelAdmin):
    list_display = (
        'name',
        'restaurant',
        'category',
        'unit',
        'current_qty',
        'reorder_qty',
        'is_active',
    )
    list_filter = ('is_active', 'unit', 'restaurant')
    search_fields = ('name',)
    readonly_fields = ('current_qty',)


@admin.register(BranchStock)
class BranchStockAdmin(admin.ModelAdmin):
    list_display = ('branch', 'inventory_item', 'current_qty', 'updated_at')
    list_filter = ('branch__restaurant',)
    search_fields = ('inventory_item__name', 'branch__name')
    readonly_fields = ('current_qty', 'branch', 'inventory_item', 'updated_at')


@admin.register(MenuItemIngredient)
class MenuItemIngredientAdmin(admin.ModelAdmin):
    list_display = ('menu_item', 'inventory_item', 'quantity_used')
    search_fields = ('menu_item__name', 'inventory_item__name')


@admin.register(StockTransaction)
class StockTransactionAdmin(admin.ModelAdmin):
    list_display = (
        'inventory_item',
        'transaction_type',
        'quantity',
        'reference_order',
        'created_by',
        'created_at',
    )
    list_filter = ('transaction_type', 'created_at')
    search_fields = ('inventory_item__name', 'notes')


@admin.register(PurchaseRequest)
class PurchaseRequestAdmin(admin.ModelAdmin):
    list_display = (
        'inventory_item',
        'restaurant',
        'requested_qty',
        'urgency',
        'status',
        'raised_by',
        'created_at',
    )
    list_filter = ('status', 'urgency', 'restaurant')


@admin.register(LowStockAlert)
class LowStockAlertAdmin(admin.ModelAdmin):
    list_display = ('inventory_item', 'restaurant', 'is_resolved', 'created_at')
    list_filter = ('is_resolved', 'restaurant')
