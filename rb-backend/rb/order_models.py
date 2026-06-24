import random
import string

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
    delivery_fee = models.DecimalField(max_digits=8, decimal_places=2, default=0)
    tax_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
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


class OrderItem(models.Model):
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
    item_total = models.DecimalField(max_digits=10, decimal_places=2)
    special_instructions = models.TextField(blank=True, default='')

    class Meta:
        db_table = 'order_items'

    def __str__(self):
        return f'{self.menu_item_name} x{self.quantity}'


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
    """Atomic per-branch sequence for human-readable takeaway order numbers."""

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
