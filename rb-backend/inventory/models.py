from decimal import Decimal

from django.conf import settings
from django.db import models

from menu.models import MenuItem
from rb.models import Restaurant
from rb.order_models import Order


class InventoryCategory(models.Model):
    restaurant = models.ForeignKey(
        Restaurant,
        on_delete=models.CASCADE,
        related_name='inventory_categories',
    )
    name = models.CharField(max_length=100)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'inventory_categories'
        ordering = ['name']
        unique_together = ('restaurant', 'name')

    def __str__(self):
        return self.name


class InventoryItem(models.Model):
    class Unit(models.TextChoices):
        KG = 'kg', 'Kilogram'
        LITRE = 'litre', 'Litre'
        PIECE = 'piece', 'Piece'
        GRAM = 'gram', 'Gram'
        ML = 'ml', 'Millilitre'
        PACKET = 'packet', 'Packet'

    restaurant = models.ForeignKey(
        Restaurant,
        on_delete=models.CASCADE,
        related_name='inventory_items',
    )
    category = models.ForeignKey(
        InventoryCategory,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='items',
    )
    name = models.CharField(max_length=200)
    unit = models.CharField(max_length=20, choices=Unit.choices)
    current_qty = models.DecimalField(max_digits=10, decimal_places=3, default=Decimal('0'))
    reorder_qty = models.DecimalField(max_digits=10, decimal_places=3, default=Decimal('0'))
    cost_per_unit = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal('0'))
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'inventory_items'
        ordering = ['name']
        unique_together = ('restaurant', 'name')

    def __str__(self):
        return self.name

    @property
    def is_low_stock(self):
        return self.current_qty <= self.reorder_qty


class MenuItemIngredient(models.Model):
    menu_item = models.ForeignKey(
        MenuItem,
        on_delete=models.CASCADE,
        related_name='ingredients',
    )
    inventory_item = models.ForeignKey(
        InventoryItem,
        on_delete=models.CASCADE,
        related_name='used_in',
    )
    quantity_used = models.DecimalField(max_digits=10, decimal_places=3)

    class Meta:
        db_table = 'menu_item_ingredients'
        unique_together = ('menu_item', 'inventory_item')

    def __str__(self):
        return f'{self.menu_item.name} → {self.inventory_item.name}'


class StockTransaction(models.Model):
    class Type(models.TextChoices):
        IN = 'IN', 'Stock In'
        OUT = 'OUT', 'Stock Out'
        WASTE = 'WASTE', 'Wastage'
        ADJUST = 'ADJUST', 'Adjustment'

    inventory_item = models.ForeignKey(
        InventoryItem,
        on_delete=models.CASCADE,
        related_name='transactions',
    )
    transaction_type = models.CharField(max_length=10, choices=Type.choices)
    quantity = models.DecimalField(max_digits=10, decimal_places=3)
    reference_order = models.ForeignKey(
        Order,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='stock_transactions',
    )
    reference_order_item = models.ForeignKey(
        'rb.OrderItem',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='stock_transactions',
    )
    supplier_name = models.CharField(max_length=200, blank=True, default='')
    notes = models.TextField(blank=True, default='')
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name='stock_transactions',
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'stock_transactions'
        ordering = ['-created_at']

    def __str__(self):
        return f'{self.transaction_type} {self.quantity} {self.inventory_item.name}'


class PurchaseRequest(models.Model):
    class Urgency(models.TextChoices):
        LOW = 'low', 'Low'
        MEDIUM = 'medium', 'Medium'
        HIGH = 'high', 'High'

    class Status(models.TextChoices):
        PENDING = 'pending', 'Pending'
        APPROVED = 'approved', 'Approved'
        REJECTED = 'rejected', 'Rejected'

    inventory_item = models.ForeignKey(
        InventoryItem,
        on_delete=models.CASCADE,
        related_name='purchase_requests',
    )
    restaurant = models.ForeignKey(
        Restaurant,
        on_delete=models.CASCADE,
        related_name='purchase_requests',
    )
    requested_qty = models.DecimalField(max_digits=10, decimal_places=3)
    urgency = models.CharField(
        max_length=10,
        choices=Urgency.choices,
        default=Urgency.MEDIUM,
    )
    status = models.CharField(
        max_length=10,
        choices=Status.choices,
        default=Status.PENDING,
    )
    raised_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name='purchase_requests_raised',
    )
    approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='purchase_requests_approved',
    )
    notes = models.TextField(blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'purchase_requests'
        ordering = ['-created_at']

    def __str__(self):
        return f'PR #{self.pk} — {self.inventory_item.name}'


class LowStockAlert(models.Model):
    inventory_item = models.ForeignKey(
        InventoryItem,
        on_delete=models.CASCADE,
        related_name='alerts',
    )
    restaurant = models.ForeignKey(
        Restaurant,
        on_delete=models.CASCADE,
        related_name='low_stock_alerts',
    )
    is_resolved = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'low_stock_alerts'
        ordering = ['-created_at']
        unique_together = ('inventory_item', 'is_resolved')

    def __str__(self):
        return f'Alert: {self.inventory_item.name}'
