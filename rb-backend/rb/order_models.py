import random
import string
import uuid
from decimal import Decimal

from django.db import models


class Cart(models.Model):
    user = models.OneToOneField('rb.User', on_delete=models.CASCADE, related_name='cart')
    branch = models.ForeignKey(
        'rb.Branch', on_delete=models.SET_NULL, null=True, blank=True, related_name='carts'
    )
    service_type = models.CharField(
        max_length=20,
        choices=[
            ('delivery', 'Delivery'),
            ('dine_in', 'Dine-in'),
            ('takeaway', 'Takeaway'),
            ('drive_through', 'Drive Through'),
        ],
        default='delivery',
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'carts'

    def __str__(self):
        return f'Cart({self.user_id})'


class CartItem(models.Model):
    cart = models.ForeignKey(Cart, on_delete=models.CASCADE, related_name='items')
    menu_item = models.ForeignKey('menu.MenuItem', on_delete=models.CASCADE)
    variant = models.ForeignKey(
        'menu.MenuItemVariant', null=True, blank=True, on_delete=models.SET_NULL
    )
    quantity = models.PositiveIntegerField(default=1)
    selected_addons = models.JSONField(default=list)
    special_instructions = models.TextField(blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'cart_items'

    def __str__(self):
        return f'{self.menu_item_id} x{self.quantity}'


class Order(models.Model):
    class Status(models.TextChoices):
        PENDING = 'pending', 'Pending'
        ACCEPTED = 'accepted', 'Accepted'
        CONFIRMED = 'confirmed', 'Confirmed'
        PREPARING = 'preparing', 'Preparing'
        READY = 'ready', 'Ready'
        READY_FOR_PICKUP = 'ready_for_pickup', 'Ready for Pickup'
        PICKED_UP = 'picked_up', 'Picked Up'
        OUT_FOR_DELIVERY = 'out_for_delivery', 'Out for Delivery'
        DELIVERED = 'delivered', 'Delivered'
        COMPLETED = 'completed', 'Completed'
        CANCELLED = 'cancelled', 'Cancelled'
        REJECTED = 'rejected', 'Rejected'

    class ServiceType(models.TextChoices):
        DELIVERY = 'delivery', 'Delivery'
        DINE_IN = 'dine_in', 'Dine-in'
        TAKEAWAY = 'takeaway', 'Takeaway'
        DRIVE_THROUGH = 'drive_through', 'Drive Through'

    class PaymentStatus(models.TextChoices):
        PENDING = 'pending', 'Pending'
        PAID = 'paid', 'Paid'
        FAILED = 'failed', 'Failed'
        REFUNDED = 'refunded', 'Refunded'

    class OrderSource(models.TextChoices):
        APP = 'app', 'App'
        KIOSK = 'kiosk', 'Kiosk'
        POS = 'pos', 'POS'
        STAFF = 'staff', 'Staff'

    order_number = models.CharField(max_length=20, unique=True)
    user = models.ForeignKey('rb.User', on_delete=models.CASCADE, related_name='orders')
    restaurant = models.ForeignKey('rb.Restaurant', on_delete=models.CASCADE, related_name='orders')
    branch = models.ForeignKey('rb.Branch', on_delete=models.CASCADE, related_name='orders')
    service_type = models.CharField(max_length=20, choices=ServiceType.choices)
    status = models.CharField(max_length=30, choices=Status.choices, default=Status.PENDING)

    subtotal = models.DecimalField(max_digits=10, decimal_places=2)
    discount_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    restaurant_funded_discount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    platform_funded_discount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    offer = models.ForeignKey(
        'rb.Offer',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='orders',
    )
    offer_code = models.CharField(max_length=50, blank=True, default='')
    loyalty_points_redeemed = models.PositiveIntegerField(default=0)
    loyalty_discount_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    delivery_fee = models.DecimalField(max_digits=8, decimal_places=2, default=0)
    packaging_fee = models.DecimalField(max_digits=8, decimal_places=2, default=0)
    tax_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    # GST snapshot totals (immutable after checkout for invoice/refund fidelity)
    taxable_value = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    cgst_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    sgst_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    igst_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    cess_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    is_inter_state_tax = models.BooleanField(default=False)
    tax_computed_at = models.DateTimeField(null=True, blank=True)
    restaurant_gstin_snapshot = models.CharField(max_length=20, blank=True, default='')
    platform_gstin_snapshot = models.CharField(max_length=20, blank=True, default='')
    # Dual-GSTIN split: restaurant-liable vs platform-liable (never merge for filing)
    restaurant_taxable_value = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    restaurant_cgst_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    restaurant_sgst_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    restaurant_igst_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    restaurant_cess_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    restaurant_tax_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    # Settlement commission base: restaurant-liable taxable + restaurant GST
    restaurant_revenue = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    platform_taxable_value = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    platform_cgst_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    platform_sgst_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    platform_igst_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    platform_cess_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    platform_tax_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    invoice_number = models.CharField(max_length=64, blank=True, default='', db_index=True)
    invoice_financial_year = models.CharField(max_length=9, blank=True, default='')
    total_amount = models.DecimalField(max_digits=10, decimal_places=2)

    delivery_address = models.ForeignKey(
        'rb.CustomerAddress',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='delivery_orders',
    )
    delivery_instructions = models.TextField(blank=True, default='')
    estimated_delivery_minutes = models.PositiveIntegerField(null=True, blank=True)

    table_number = models.CharField(max_length=20, blank=True, default='')
    number_of_guests = models.PositiveIntegerField(null=True, blank=True)

    payment_method = models.CharField(max_length=30, blank=True, default='cash')
    payment_status = models.CharField(
        max_length=20, choices=PaymentStatus.choices, default=PaymentStatus.PENDING
    )
    order_source = models.CharField(
        max_length=20,
        choices=OrderSource.choices,
        default=OrderSource.APP,
    )
    kiosk = models.ForeignKey(
        'rb.Kiosk',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='orders',
    )
    token_number = models.PositiveIntegerField(null=True, blank=True)

    special_instructions = models.TextField(blank=True, default='')
    idempotency_key = models.CharField(max_length=64, unique=True, null=True, blank=True)
    version = models.PositiveIntegerField(default=0)
    cancelled_reason = models.TextField(blank=True, default='')
    rejection_reason = models.TextField(blank=True, default='')
    scheduled_pickup_time = models.DateTimeField(null=True, blank=True)
    estimated_ready_at = models.DateTimeField(null=True, blank=True)
    picked_up_at = models.DateTimeField(null=True, blank=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)
    cancelled_by = models.ForeignKey(
        'rb.User',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='cancelled_orders',
    )
    delivery_agent = models.ForeignKey(
        'rb.User', null=True, blank=True,
        on_delete=models.SET_NULL, related_name='assigned_orders'
    )
    assigned_at = models.DateTimeField(null=True, blank=True)
    delivered_at = models.DateTimeField(null=True, blank=True)

    pickup_slot = models.CharField(max_length=50, blank=True, default='')
    pickup_minutes = models.PositiveIntegerField(null=True, blank=True)
    customer_vehicle_type = models.CharField(max_length=30, blank=True, default='')
    customer_vehicle_number = models.CharField(max_length=30, blank=True, default='')
    customer_vehicle_color = models.CharField(max_length=30, blank=True, default='')
    customer_vehicle_nickname = models.CharField(max_length=50, blank=True, default='')
    platform_fee = models.DecimalField(max_digits=8, decimal_places=2, default=0)
    is_split = models.BooleanField(default=False)
    is_held = models.BooleanField(default=False)
    held_at = models.DateTimeField(null=True, blank=True)
    held_by = models.ForeignKey(
        'rb.User',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='held_pos_orders',
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'orders'
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['branch', 'status', 'service_type', 'created_at']),
        ]

    def save(self, *args, **kwargs):
        if not self.order_number:
            self.order_number = 'RB' + ''.join(random.choices(string.digits, k=8))
        super().save(*args, **kwargs)

    def __str__(self):
        return self.order_number


class KitchenPrepBatch(models.Model):
    class Status(models.TextChoices):
        OPEN = 'open', 'Open'
        PREPARING = 'preparing', 'Preparing'
        READY = 'ready', 'Ready'
        CLOSED = 'closed', 'Closed'

    branch = models.ForeignKey(
        'Branch',
        on_delete=models.CASCADE,
        related_name='kitchen_prep_batches',
    )
    menu_item = models.ForeignKey('menu.MenuItem', on_delete=models.CASCADE)
    variant = models.ForeignKey(
        'menu.MenuItemVariant',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
    )
    addons_snapshot_hash = models.CharField(max_length=64, db_index=True)
    special_instructions_normalized = models.CharField(max_length=500, blank=True, default='')
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.OPEN,
    )
    started_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'kitchen_prep_batches'
        indexes = [
            models.Index(fields=['branch', 'status']),
            models.Index(
                fields=[
                    'branch',
                    'menu_item',
                    'variant',
                    'addons_snapshot_hash',
                    'special_instructions_normalized',
                    'status',
                ],
            ),
        ]

    def __str__(self):
        return f'Batch {self.pk} ({self.status})'


class OrderItem(models.Model):
    class KitchenStatus(models.TextChoices):
        PENDING = 'pending', 'Pending'
        PREPARING = 'preparing', 'Preparing'
        READY = 'ready', 'Ready'
        SERVED = 'served', 'Served'

    class ItemStatus(models.TextChoices):
        ACTIVE = 'active', 'Active'
        CANCELLED = 'cancelled', 'Cancelled'

    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name='items')
    menu_item = models.ForeignKey('menu.MenuItem', on_delete=models.SET_NULL, null=True)
    variant = models.ForeignKey(
        'menu.MenuItemVariant', null=True, blank=True, on_delete=models.SET_NULL
    )
    menu_item_name = models.CharField(max_length=200)
    variant_name = models.CharField(max_length=100, blank=True, default='')
    quantity = models.PositiveIntegerField()
    unit_price = models.DecimalField(max_digits=8, decimal_places=2)
    addons_snapshot = models.JSONField(default=list)
    addons_total = models.DecimalField(max_digits=8, decimal_places=2, default=0)
    components_snapshot = models.JSONField(null=True, blank=True, default=None)
    item_total = models.DecimalField(max_digits=10, decimal_places=2)
    special_instructions = models.TextField(blank=True, default='')
    # Per-line GST snapshot (frozen at order time)
    tax_category = models.ForeignKey(
        'rb.TaxCategory',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='order_items',
    )
    tax_category_version = models.ForeignKey(
        'rb.TaxCategoryVersion',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='order_items',
    )
    hsn_sac_code = models.CharField(max_length=16, blank=True, default='')
    taxable_value = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    # Pre-discount GST base (full line amount); taxable_value may be lower after restaurant-funded discount
    undiscounted_taxable_value = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    line_discount_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    tax_reducing_discount = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=0,
        help_text='Restaurant-funded portion that reduced taxable_value.',
    )
    discount_funded_by = models.CharField(
        max_length=20,
        blank=True,
        default='',
        help_text="restaurant | platform | mixed — who funded this line's discount.",
    )
    cgst_percent = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    sgst_percent = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    igst_percent = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    cess_percent = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    cgst_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    sgst_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    igst_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    cess_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    tax_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    tax_liable_entity = models.CharField(
        max_length=20,
        choices=[('restaurant', 'Restaurant'), ('platform', 'Platform')],
        default='restaurant',
        help_text='Which GSTIN this line is filed under.',
    )
    kitchen_status = models.CharField(
        max_length=20,
        choices=KitchenStatus.choices,
        default=KitchenStatus.PENDING,
    )
    item_status = models.CharField(
        max_length=20,
        choices=ItemStatus.choices,
        default=ItemStatus.ACTIVE,
    )
    removed_at = models.DateTimeField(null=True, blank=True)
    prep_batch = models.ForeignKey(
        'KitchenPrepBatch',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='order_items',
    )

    class Meta:
        db_table = 'order_items'

    def __str__(self):
        return f'{self.menu_item_name} x{self.quantity}'


class Bill(models.Model):
    class Status(models.TextChoices):
        UNPAID = 'unpaid', 'Unpaid'
        PAID = 'paid', 'Paid'
        CANCELLED = 'cancelled', 'Cancelled'
        VOIDED = 'voided', 'Voided'

    order = models.OneToOneField(Order, on_delete=models.CASCADE, related_name='bill')
    subtotal = models.DecimalField(max_digits=10, decimal_places=2)
    service_charge_percent = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    service_charge_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    gst_percent = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    gst_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    discount_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    discount_type = models.CharField(max_length=10, blank=True, default='')
    discount_value = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    discount_reason = models.CharField(max_length=255, blank=True, default='')
    delivery_fee = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    total = models.DecimalField(max_digits=10, decimal_places=2)
    amount_paid = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.UNPAID)
    paid_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'bills'

    def __str__(self):
        return f'Bill(order={self.order_id}, total={self.total})'


class BillPayment(models.Model):
    class Method(models.TextChoices):
        CASH = 'cash', 'Cash'
        CARD = 'card', 'Card'
        UPI = 'upi', 'UPI'
        WALLET = 'wallet', 'Wallet'

    bill = models.ForeignKey(Bill, on_delete=models.CASCADE, related_name='payments')
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name='bill_payments')
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    method = models.CharField(max_length=30, choices=Method.choices)
    reference_number = models.CharField(max_length=100, blank=True, default='')
    recorded_at = models.DateTimeField(auto_now_add=True)
    recorded_by = models.ForeignKey(
        'rb.User',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='recorded_bill_payments',
    )

    class Meta:
        db_table = 'bill_payments'
        ordering = ['recorded_at']

    def __str__(self):
        return f'BillPayment(bill={self.bill_id}, {self.method}={self.amount})'


    def __str__(self):
        return f'BillPayment(bill={self.bill_id}, {self.method}={self.amount})'


class OrderAmendment(models.Model):
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name='amendments')
    amend_number = models.PositiveIntegerField(default=1)
    added_items = models.JSONField(default=list)
    removed_items = models.JSONField(default=list)
    note = models.CharField(max_length=255, blank=True, default='')
    amended_by = models.ForeignKey(
        'rb.User',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='order_amendments',
    )
    amended_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'order_amendments'
        ordering = ['amended_at']

    def __str__(self):
        return f'Amendment #{self.amend_number} order={self.order_id}'


class OrderItemAmendment(models.Model):
    order_item = models.ForeignKey(OrderItem, on_delete=models.CASCADE, related_name='amendment_logs')
    order_amendment = models.ForeignKey(
        OrderAmendment,
        on_delete=models.CASCADE,
        related_name='item_reductions',
    )
    quantity_removed = models.PositiveIntegerField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'order_item_amendments'


class SplitBill(models.Model):
    class Status(models.TextChoices):
        UNPAID = 'unpaid', 'Unpaid'
        PAID = 'paid', 'Paid'
        CANCELLED = 'cancelled', 'Cancelled'

    parent_order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name='split_bills')
    split_index = models.PositiveIntegerField()
    label = models.CharField(max_length=50, blank=True, default='')
    item_allocations = models.JSONField(default=list)
    subtotal = models.DecimalField(max_digits=10, decimal_places=2)
    service_charge_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    gst_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    delivery_fee = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    discount_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    total = models.DecimalField(max_digits=10, decimal_places=2)
    amount_paid = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.UNPAID)
    paid_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'split_bills'
        ordering = ['split_index']
        constraints = [
            models.UniqueConstraint(
                fields=['parent_order', 'split_index'],
                name='unique_split_index_per_order',
            ),
        ]

    def __str__(self):
        return f'SplitBill(order={self.parent_order_id}, #{self.split_index})'


class SplitBillPayment(models.Model):
    class Method(models.TextChoices):
        CASH = 'cash', 'Cash'
        CARD = 'card', 'Card'
        UPI = 'upi', 'UPI'
        WALLET = 'wallet', 'Wallet'

    split_bill = models.ForeignKey(SplitBill, on_delete=models.CASCADE, related_name='payments')
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    method = models.CharField(max_length=30, choices=Method.choices)
    reference_number = models.CharField(max_length=100, blank=True, default='')
    recorded_at = models.DateTimeField(auto_now_add=True)
    recorded_by = models.ForeignKey(
        'rb.User',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='recorded_split_bill_payments',
    )

    class Meta:
        db_table = 'split_bill_payments'
        ordering = ['recorded_at']

    def __str__(self):
        return f'SplitBillPayment(split={self.split_bill_id}, {self.method}={self.amount})'


class OrderStatusLog(models.Model):
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name='status_logs')
    old_status = models.CharField(max_length=30)
    new_status = models.CharField(max_length=30)
    changed_by = models.ForeignKey(
        'rb.User', null=True, blank=True, on_delete=models.SET_NULL, related_name='order_status_changes'
    )
    changed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'order_status_logs'
        ordering = ['changed_at']

    def __str__(self):
        return f'{self.order_id}: {self.old_status} -> {self.new_status}'


class OrderNumberSequence(models.Model):
    """Atomic per-branch calendar-year counter for kitchen-facing order numbers.

    Intentionally shared across takeaway, dine-in/table, POS, kiosk, and
    drive-through at the same branch (all use ``TKW-{year}-{#####}`` via
    ``generate_takeaway_order_number``). This is separate from GST invoice
    numbering (``BranchInvoiceSequence`` / ``allocate_next_invoice_number``).
    """

    branch = models.ForeignKey('rb.Branch', on_delete=models.CASCADE, related_name='order_sequences')
    year = models.PositiveIntegerField()
    last_sequence = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = 'order_number_sequences'
        unique_together = ('branch', 'year')

    def __str__(self):
        return f'{self.branch_id}-{self.year}: {self.last_sequence}'


class TakeawaySettings(models.Model):
    branch = models.OneToOneField(
        'rb.Branch', on_delete=models.CASCADE, related_name='takeaway_settings'
    )
    is_enabled = models.BooleanField(default=True)
    accepts_scheduled = models.BooleanField(default=True)
    advance_order_hours = models.PositiveIntegerField(default=24)
    min_pickup_gap_minutes = models.PositiveIntegerField(default=15)
    max_active_orders = models.PositiveIntegerField(null=True, blank=True)
    auto_accept = models.BooleanField(default=False)
    avg_prep_time_minutes = models.PositiveIntegerField(default=20)
    pickup_instructions = models.TextField(blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'takeaway_settings'

    def __str__(self):
        return f'TakeawaySettings({self.branch_id})'


def default_drive_through_pickup_slots():
    return [
        {'label': '15 min', 'minutes': 15},
        {'label': '30 min', 'minutes': 30},
    ]


class DriveThroughSettings(models.Model):
    branch = models.OneToOneField(
        'rb.Branch', on_delete=models.CASCADE, related_name='drive_through_settings'
    )
    is_enabled = models.BooleanField(default=True)
    allow_asap = models.BooleanField(default=True)
    asap_prep_minutes = models.PositiveIntegerField(default=10)
    pickup_time_slots = models.JSONField(default=default_drive_through_pickup_slots)
    min_pickup_minutes = models.PositiveIntegerField(default=10)
    max_pickup_minutes = models.PositiveIntegerField(default=60)
    lane_fee = models.DecimalField(max_digits=6, decimal_places=2, default=Decimal('15.00'))
    platform_fee = models.DecimalField(max_digits=6, decimal_places=2, default=Decimal('9.00'))
    operating_hours = models.JSONField(default=dict, blank=True)
    preparation_note = models.CharField(max_length=255, blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'drive_through_settings'

    def __str__(self):
        return f'DriveThroughSettings({self.branch_id})'


class CustomerVehicle(models.Model):
    user = models.ForeignKey('rb.User', on_delete=models.CASCADE, related_name='vehicles')
    vehicle_type = models.CharField(max_length=30)
    vehicle_number = models.CharField(max_length=30)
    color = models.CharField(max_length=30, blank=True, default='')
    nickname = models.CharField(max_length=50, blank=True, default='')
    is_default = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'customer_vehicles'
        ordering = ['-is_default', '-created_at']

    def __str__(self):
        return f'{self.vehicle_type} {self.vehicle_number}'


class RestaurantFavorite(models.Model):
    user = models.ForeignKey('rb.User', on_delete=models.CASCADE, related_name='restaurant_favorites')
    restaurant = models.ForeignKey(
        'rb.Restaurant', on_delete=models.CASCADE, related_name='favorited_by'
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'restaurant_favorites'
        ordering = ['-created_at']
        constraints = [
            models.UniqueConstraint(fields=['user', 'restaurant'], name='uniq_user_restaurant_favorite'),
        ]

    def __str__(self):
        return f'Favorite(user={self.user_id}, restaurant={self.restaurant_id})'


class DriveThroughQueue(models.Model):
    class Status(models.TextChoices):
        WAITING = 'waiting', 'Waiting'
        PREPARING = 'preparing', 'Preparing'
        READY = 'ready', 'Ready at Lane'
        AT_WINDOW = 'at_window', 'At Window'
        COLLECTED = 'collected', 'Collected'
        CANCELLED = 'cancelled', 'Cancelled'

    branch = models.ForeignKey(
        'rb.Branch', on_delete=models.CASCADE, related_name='drive_through_queue'
    )
    order = models.OneToOneField(
        Order, on_delete=models.CASCADE, related_name='queue_entry'
    )
    queue_position = models.PositiveIntegerField()
    status = models.CharField(
        max_length=20, choices=Status.choices, default=Status.WAITING
    )
    arrived = models.BooleanField(default=False)
    arrived_at = models.DateTimeField(null=True, blank=True)
    estimated_ready_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'drive_through_queue'
        ordering = ['queue_position']
        indexes = [
            models.Index(fields=['branch', 'status', 'queue_position']),
        ]

    def __str__(self):
        return f'Queue #{self.queue_position} order {self.order_id}'


class DeliveryAgentProfile(models.Model):
    class ApprovalStatus(models.TextChoices):
        PENDING = 'pending', 'Pending'
        APPROVED = 'approved', 'Approved'
        REJECTED = 'rejected', 'Rejected'

    class VehicleType(models.TextChoices):
        BIKE = 'bike', 'Bike'
        SCOOTER = 'scooter', 'Scooter'
        BICYCLE = 'bicycle', 'Bicycle'
        CAR = 'car', 'Car'

    class AvailabilityType(models.TextChoices):
        FULL_TIME = 'full_time', 'Full Time'
        PART_TIME = 'part_time', 'Part Time'

    user = models.OneToOneField('rb.User', on_delete=models.CASCADE, related_name='delivery_profile')

    date_of_birth = models.DateField(null=True, blank=True)
    profile_photo = models.ImageField(upload_to='delivery/profile/', null=True, blank=True)

    aadhar_number = models.CharField(max_length=12, blank=True, default='')
    aadhar_document = models.FileField(upload_to='delivery/documents/aadhar/', null=True, blank=True)
    pan_number = models.CharField(max_length=10, blank=True, default='')
    pan_document = models.FileField(upload_to='delivery/documents/pan/', null=True, blank=True)
    driving_license_number = models.CharField(max_length=20, blank=True, default='')
    driving_license_document = models.FileField(upload_to='delivery/documents/license/', null=True, blank=True)

    vehicle_type = models.CharField(max_length=20, choices=VehicleType.choices, blank=True, default='')
    vehicle_number = models.CharField(max_length=20, blank=True, default='')
    rc_document = models.FileField(upload_to='delivery/documents/rc/', null=True, blank=True)
    insurance_document = models.FileField(upload_to='delivery/documents/insurance/', null=True, blank=True)

    city = models.CharField(max_length=100, blank=True, default='')
    areas = models.JSONField(default=list, blank=True)
    availability = models.CharField(max_length=20, choices=AvailabilityType.choices, blank=True, default='')

    account_holder_name = models.CharField(max_length=150, blank=True, default='')
    account_number = models.CharField(max_length=20, blank=True, default='')
    ifsc_code = models.CharField(max_length=11, blank=True, default='')
    bank_name = models.CharField(max_length=150, blank=True, default='')

    approval_status = models.CharField(
        max_length=20, choices=ApprovalStatus.choices, default=ApprovalStatus.PENDING
    )
    rejection_reason = models.TextField(blank=True, default='')
    approved_at = models.DateTimeField(null=True, blank=True)
    approved_by = models.ForeignKey(
        'rb.User', null=True, blank=True,
        on_delete=models.SET_NULL, related_name='approved_agents'
    )

    is_online = models.BooleanField(default=False)

    total_deliveries = models.PositiveIntegerField(default=0)
    rating = models.DecimalField(max_digits=3, decimal_places=2, default=0)

    submitted_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'delivery_agent_profiles'

    def __str__(self):
        return f'Agent: {self.user.username}'


class DeliveryAgent(models.Model):
    class Status(models.TextChoices):
        PENDING = 'pending', 'Pending'
        APPROVED = 'approved', 'Approved'
        REJECTED = 'rejected', 'Rejected'

    user = models.OneToOneField(
        'rb.User',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='delivery_agent_account',
    )
    name = models.CharField(max_length=255)
    email = models.EmailField(unique=True)
    email_verified = models.BooleanField(default=False)
    phone = models.CharField(max_length=15)
    alternate_phone = models.CharField(max_length=15, blank=True, default='')
    date_of_birth = models.DateField(null=True, blank=True)
    gender = models.CharField(max_length=20, blank=True, default='')
    profile_photo = models.ImageField(upload_to='agent_photos/', null=True, blank=True)

    city = models.CharField(max_length=100)
    area = models.CharField(max_length=100, blank=True, default='')
    address_line = models.CharField(max_length=255, blank=True, default='')
    pincode = models.CharField(max_length=10, blank=True, default='')
    preferred_areas = models.JSONField(default=list, blank=True)
    availability_type = models.CharField(max_length=20, blank=True, default='')

    aadhar_number = models.CharField(max_length=12, blank=True, default='')
    aadhar_document = models.ImageField(upload_to='agent_documents/aadhar/', null=True, blank=True)
    pan_number = models.CharField(max_length=10, blank=True, default='')
    pan_document = models.ImageField(upload_to='agent_documents/pan/', null=True, blank=True)
    driving_license_number = models.CharField(max_length=20, blank=True, default='')
    driving_license_document = models.ImageField(upload_to='agent_documents/license/', null=True, blank=True)
    id_proof = models.ImageField(upload_to='agent_id_proofs/', null=True, blank=True)

    vehicle_type = models.CharField(max_length=50)
    vehicle_number = models.CharField(max_length=20, blank=True, default='')
    rc_document = models.ImageField(upload_to='agent_documents/rc/', null=True, blank=True)

    account_holder_name = models.CharField(max_length=150, blank=True, default='')
    account_number = models.CharField(max_length=20, blank=True, default='')
    ifsc_code = models.CharField(max_length=11, blank=True, default='')
    bank_name = models.CharField(max_length=150, blank=True, default='')

    emergency_contact_name = models.CharField(max_length=150, blank=True, default='')
    emergency_contact_phone = models.CharField(max_length=15, blank=True, default='')
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.PENDING,
    )
    rejection_reason = models.TextField(blank=True, default='')
    is_available = models.BooleanField(default=False)
    otp = models.CharField(max_length=6, null=True, blank=True)
    otp_expiry = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'delivery_agents'

    def __str__(self):
        return f'{self.name} ({self.email})'


class DeliveryAgentEmailVerification(models.Model):
    """Persists pre-registration email verification (survives server restarts)."""
    email = models.EmailField(unique=True)
    verified_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()

    class Meta:
        db_table = 'delivery_agent_email_verifications'

    def __str__(self):
        return self.email


class RestaurantReview(models.Model):
    restaurant = models.ForeignKey(
        'rb.Restaurant', on_delete=models.CASCADE, related_name='reviews'
    )
    branch = models.ForeignKey(
        'rb.Branch', on_delete=models.CASCADE, related_name='reviews', null=True, blank=True
    )
    order = models.OneToOneField(
        Order, on_delete=models.SET_NULL, null=True, blank=True, related_name='review'
    )
    customer = models.ForeignKey(
        'rb.User', on_delete=models.CASCADE, related_name='restaurant_reviews'
    )
    customer_name = models.CharField(max_length=150, blank=True, default='')
    rating = models.PositiveSmallIntegerField()
    comment = models.TextField(blank=True, default='')
    owner_reply = models.TextField(blank=True, default='')
    owner_replied_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'restaurant_reviews'
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['restaurant', 'rating', 'created_at']),
        ]

    def __str__(self):
        return f'Review({self.restaurant_id}, {self.rating}★)'


class CustomerCheckoutPaymentSession(models.Model):
    class Status(models.TextChoices):
        PENDING = 'pending', 'Pending'
        PAID = 'paid', 'Paid'
        EXPIRED = 'expired', 'Expired'
        FAILED = 'failed', 'Failed'

    class Method(models.TextChoices):
        CARD = 'card', 'Card'
        UPI = 'upi', 'UPI'

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        'rb.User',
        on_delete=models.CASCADE,
        related_name='checkout_payment_sessions',
    )
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    payment_method = models.CharField(max_length=20, choices=Method.choices)
    order_type = models.CharField(
        max_length=30,
        default='delivery_dine_in',
        db_index=True,
    )
    reference = models.CharField(max_length=32, unique=True)
    checkout_payload = models.JSONField(default=dict)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.PENDING,
    )
    order = models.ForeignKey(
        Order,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='checkout_payment_sessions',
    )
    razorpay_order_id = models.CharField(max_length=64, blank=True, default='')
    razorpay_payment_id = models.CharField(max_length=64, blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()
    paid_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = 'customer_checkout_payment_sessions'
        ordering = ['-created_at']

    def __str__(self):
        return f'{self.reference} ({self.status})'


class PaidUnfulfilledCheckoutSession(CustomerCheckoutPaymentSession):
    """Proxy for Django admin: status=paid and no linked order."""

    class Meta:
        proxy = True
        verbose_name = 'Paid session (no order)'
        verbose_name_plural = 'Paid sessions (no order)'


class PaidCancelledOrRejectedOrder(Order):
    """Proxy for Django admin: payment captured but order cancelled/rejected."""

    class Meta:
        proxy = True
        verbose_name = 'Paid order cancelled/rejected'
        verbose_name_plural = 'Paid orders cancelled/rejected'
