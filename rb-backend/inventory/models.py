from decimal import Decimal

from django.conf import settings
from django.db import models

from menu.models import MenuItem
from rb.models import Branch, Restaurant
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
    # Deprecated: kept for migration rollback; live qty lives on BranchStock.
    current_qty = models.DecimalField(max_digits=10, decimal_places=3, default=Decimal('0'))
    reorder_qty = models.DecimalField(max_digits=10, decimal_places=3, default=Decimal('0'))
    cost_per_unit = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal('0'))
    allow_negative = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'inventory_items'
        ordering = ['name']
        unique_together = ('restaurant', 'name')

    def __str__(self):
        return self.name

    def is_low_at_branch(self, branch_stock) -> bool:
        return branch_stock.current_qty <= self.reorder_qty


class BranchStock(models.Model):
    """Per-branch stock balance for a restaurant-level inventory master item."""

    branch = models.ForeignKey(
        Branch,
        on_delete=models.CASCADE,
        related_name='branch_stocks',
    )
    inventory_item = models.ForeignKey(
        InventoryItem,
        on_delete=models.CASCADE,
        related_name='branch_stocks',
    )
    current_qty = models.DecimalField(max_digits=10, decimal_places=3, default=Decimal('0'))
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'inventory_branch_stocks'
        unique_together = ('branch', 'inventory_item')
        ordering = ['inventory_item__name']

    def __str__(self):
        return f'{self.inventory_item.name} @ {self.branch.name}: {self.current_qty}'

    @property
    def is_low_stock(self):
        return self.current_qty <= self.inventory_item.reorder_qty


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


class StockTransfer(models.Model):
    class Status(models.TextChoices):
        REQUESTED = 'requested', 'Requested'
        APPROVED = 'approved', 'Approved'
        REJECTED = 'rejected', 'Rejected'
        IN_TRANSIT = 'in_transit', 'In Transit'
        RECEIVED = 'received', 'Received'
        CANCELLED = 'cancelled', 'Cancelled'

    restaurant = models.ForeignKey(
        Restaurant,
        on_delete=models.CASCADE,
        related_name='stock_transfers',
    )
    source_branch = models.ForeignKey(
        Branch,
        on_delete=models.PROTECT,
        related_name='outgoing_stock_transfers',
    )
    destination_branch = models.ForeignKey(
        Branch,
        on_delete=models.PROTECT,
        related_name='incoming_stock_transfers',
    )
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.REQUESTED,
    )
    notes = models.TextField(blank=True, default='')
    requested_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name='stock_transfers_requested',
    )
    approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='stock_transfers_approved',
    )
    received_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='stock_transfers_received',
    )
    requested_at = models.DateTimeField(auto_now_add=True)
    approved_at = models.DateTimeField(null=True, blank=True)
    sent_at = models.DateTimeField(null=True, blank=True)
    received_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = 'stock_transfers'
        ordering = ['-requested_at']

    def __str__(self):
        return f'Transfer #{self.pk} {self.source_branch.name} → {self.destination_branch.name}'


class StockTransferItem(models.Model):
    transfer = models.ForeignKey(
        StockTransfer,
        on_delete=models.CASCADE,
        related_name='lines',
    )
    inventory_item = models.ForeignKey(
        InventoryItem,
        on_delete=models.PROTECT,
        related_name='transfer_lines',
    )
    quantity_requested = models.DecimalField(max_digits=10, decimal_places=3)
    quantity_sent = models.DecimalField(max_digits=10, decimal_places=3, null=True, blank=True)
    quantity_received = models.DecimalField(max_digits=10, decimal_places=3, null=True, blank=True)

    class Meta:
        db_table = 'stock_transfer_items'
        unique_together = ('transfer', 'inventory_item')

    def __str__(self):
        return f'{self.inventory_item.name}: {self.quantity_requested}'


class StockTransaction(models.Model):
    class Type(models.TextChoices):
        IN = 'IN', 'Stock In'
        OUT = 'OUT', 'Stock Out'
        WASTE = 'WASTE', 'Wastage'
        ADJUST = 'ADJUST', 'Adjustment'
        REVERSAL = 'REVERSAL', 'Reversal'
        TRANSFER_OUT = 'TRANSFER_OUT', 'Transfer Out'
        TRANSFER_IN = 'TRANSFER_IN', 'Transfer In'

    inventory_item = models.ForeignKey(
        InventoryItem,
        on_delete=models.CASCADE,
        related_name='transactions',
    )
    branch = models.ForeignKey(
        Branch,
        on_delete=models.PROTECT,
        related_name='stock_transactions',
    )
    transaction_type = models.CharField(max_length=15, choices=Type.choices)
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
    reference_transfer = models.ForeignKey(
        StockTransfer,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='stock_transactions',
    )
    reference_audit = models.ForeignKey(
        'StockAudit',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='stock_transactions',
    )
    reference_grn = models.ForeignKey(
        'GRN',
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
    branch = models.ForeignKey(
        Branch,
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
    branch = models.ForeignKey(
        Branch,
        on_delete=models.CASCADE,
        related_name='low_stock_alerts',
    )
    is_resolved = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'low_stock_alerts'
        ordering = ['-created_at']
        constraints = [
            models.UniqueConstraint(
                fields=['inventory_item', 'branch'],
                condition=models.Q(is_resolved=False),
                name='unique_unresolved_low_stock_alert_per_branch',
            ),
        ]

    def __str__(self):
        return f'Alert: {self.inventory_item.name} @ {self.branch.name}'


class StockAudit(models.Model):
    class Status(models.TextChoices):
        DRAFT = 'draft', 'Draft'
        IN_PROGRESS = 'in_progress', 'In Progress'
        COMPLETED = 'completed', 'Completed'

    restaurant = models.ForeignKey(
        Restaurant,
        on_delete=models.CASCADE,
        related_name='stock_audits',
    )
    branch = models.ForeignKey(
        Branch,
        on_delete=models.CASCADE,
        related_name='stock_audits',
    )
    initiated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name='stock_audits_initiated',
    )
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.DRAFT,
    )
    started_at = models.DateTimeField(auto_now_add=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = 'stock_audits'
        ordering = ['-started_at']

    def __str__(self):
        return f'Audit #{self.pk} @ {self.branch.name}'


class StockAuditLine(models.Model):
    audit = models.ForeignKey(
        StockAudit,
        on_delete=models.CASCADE,
        related_name='lines',
    )
    inventory_item = models.ForeignKey(
        InventoryItem,
        on_delete=models.PROTECT,
        related_name='audit_lines',
    )
    system_qty = models.DecimalField(max_digits=10, decimal_places=3)
    counted_qty = models.DecimalField(max_digits=10, decimal_places=3, null=True, blank=True)
    notes = models.TextField(blank=True, default='')

    class Meta:
        db_table = 'stock_audit_lines'
        unique_together = ('audit', 'inventory_item')
        ordering = ['inventory_item__name']

    @property
    def variance(self):
        if self.counted_qty is None:
            return None
        return self.counted_qty - self.system_qty

    def __str__(self):
        return f'{self.inventory_item.name}: system={self.system_qty}'


class Vendor(models.Model):
    restaurant = models.ForeignKey(
        Restaurant,
        on_delete=models.CASCADE,
        related_name='vendors',
    )
    name = models.CharField(max_length=200)
    contact_person = models.CharField(max_length=200, blank=True, default='')
    phone = models.CharField(max_length=20, blank=True, default='')
    email = models.EmailField(blank=True, default='')
    address = models.TextField(blank=True, default='')
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'inventory_vendors'
        ordering = ['name']
        unique_together = ('restaurant', 'name')

    def __str__(self):
        return self.name


class VendorItem(models.Model):
    vendor = models.ForeignKey(
        Vendor,
        on_delete=models.CASCADE,
        related_name='items',
    )
    inventory_item = models.ForeignKey(
        InventoryItem,
        on_delete=models.CASCADE,
        related_name='vendor_items',
    )
    rate = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal('0'))
    is_preferred = models.BooleanField(default=False)

    class Meta:
        db_table = 'inventory_vendor_items'
        unique_together = ('vendor', 'inventory_item')
        ordering = ['inventory_item__name']

    def __str__(self):
        return f'{self.vendor.name} → {self.inventory_item.name}'


class PurchaseOrder(models.Model):
    class Status(models.TextChoices):
        DRAFT = 'draft', 'Draft'
        SENT = 'sent', 'Sent'
        PARTIALLY_RECEIVED = 'partially_received', 'Partially Received'
        RECEIVED = 'received', 'Received'
        CANCELLED = 'cancelled', 'Cancelled'

    restaurant = models.ForeignKey(
        Restaurant,
        on_delete=models.CASCADE,
        related_name='purchase_orders',
    )
    branch = models.ForeignKey(
        Branch,
        on_delete=models.PROTECT,
        related_name='purchase_orders',
    )
    vendor = models.ForeignKey(
        Vendor,
        on_delete=models.PROTECT,
        related_name='purchase_orders',
    )
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.DRAFT,
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name='purchase_orders_created',
    )
    expected_delivery_date = models.DateField(null=True, blank=True)
    notes = models.TextField(blank=True, default='')
    purchase_request = models.ForeignKey(
        'PurchaseRequest',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='purchase_orders',
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'purchase_orders'
        ordering = ['-created_at']

    def __str__(self):
        return f'PO #{self.pk} — {self.vendor.name}'


class PurchaseOrderLine(models.Model):
    purchase_order = models.ForeignKey(
        PurchaseOrder,
        on_delete=models.CASCADE,
        related_name='lines',
    )
    inventory_item = models.ForeignKey(
        InventoryItem,
        on_delete=models.PROTECT,
        related_name='purchase_order_lines',
    )
    ordered_qty = models.DecimalField(max_digits=10, decimal_places=3)
    rate = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal('0'))
    received_qty = models.DecimalField(max_digits=10, decimal_places=3, default=Decimal('0'))

    class Meta:
        db_table = 'purchase_order_lines'
        unique_together = ('purchase_order', 'inventory_item')
        ordering = ['inventory_item__name']

    def __str__(self):
        return f'{self.inventory_item.name}: {self.ordered_qty}'


class GRN(models.Model):
    purchase_order = models.ForeignKey(
        PurchaseOrder,
        on_delete=models.PROTECT,
        related_name='grns',
    )
    received_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name='grns_received',
    )
    received_at = models.DateTimeField(auto_now_add=True)
    notes = models.TextField(blank=True, default='')

    class Meta:
        db_table = 'goods_receipt_notes'
        ordering = ['-received_at']

    def __str__(self):
        return f'GRN #{self.pk} for PO #{self.purchase_order_id}'


class GRNLine(models.Model):
    grn = models.ForeignKey(
        GRN,
        on_delete=models.CASCADE,
        related_name='lines',
    )
    po_line = models.ForeignKey(
        PurchaseOrderLine,
        on_delete=models.PROTECT,
        related_name='grn_lines',
    )
    received_qty = models.DecimalField(max_digits=10, decimal_places=3, default=Decimal('0'))
    rejected_qty = models.DecimalField(max_digits=10, decimal_places=3, default=Decimal('0'))
    rejection_reason = models.TextField(blank=True, default='')

    class Meta:
        db_table = 'grn_lines'
        unique_together = ('grn', 'po_line')

    def __str__(self):
        return f'GRN line {self.po_line.inventory_item.name}: {self.received_qty}'
