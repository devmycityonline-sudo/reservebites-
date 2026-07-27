from django.db import models
from django.utils import timezone


class Offer(models.Model):
    class OfferType(models.TextChoices):
        FLAT = 'FLAT', 'Flat Discount'
        CATEGORY = 'CATEGORY', 'Category Wise'
        ITEM = 'ITEM', 'Item Wise'
        BOGO = 'BOGO', 'Buy X Get Y'
        MIN_ORDER = 'MIN_ORDER', 'Min Order Discount'
        FREE_DELIVERY = 'FREE_DELIVERY', 'Free Delivery'
        COMBO = 'COMBO', 'Combo Item'

    class DiscountType(models.TextChoices):
        PERCENTAGE = 'PERCENTAGE', 'Percentage'
        FLAT = 'FLAT', 'Flat Amount'

    restaurant = models.ForeignKey(
        'rb.Restaurant',
        on_delete=models.CASCADE,
        related_name='offers',
    )
    title = models.CharField(max_length=200)
    code = models.CharField(max_length=50)
    description = models.TextField(blank=True, default='')
    type = models.CharField(max_length=20, choices=OfferType.choices)
    discount_type = models.CharField(
        max_length=20,
        choices=DiscountType.choices,
        default=DiscountType.PERCENTAGE,
    )
    discount_value = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    # Only restaurant-funded discounts reduce GST taxable value (seller discount).
    discount_funded_by = models.CharField(
        max_length=20,
        choices=[
            ('restaurant', 'Restaurant (seller)'),
            ('platform', 'Platform'),
        ],
        default='restaurant',
        help_text='Who funds this offer — platform-funded must not reduce restaurant taxable value.',
    )
    min_order_value = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    max_discount_cap = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    applicable_to = models.JSONField(default=list, blank=True)
    buy_quantity = models.PositiveIntegerField(null=True, blank=True)
    get_quantity = models.PositiveIntegerField(null=True, blank=True)
    start_date = models.DateTimeField()
    end_date = models.DateTimeField()
    all_day = models.BooleanField(default=True)
    max_total_uses = models.PositiveIntegerField(null=True, blank=True)
    max_uses_per_user = models.PositiveIntegerField(null=True, blank=True)
    total_used_count = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)
    show_on_page = models.BooleanField(default=True)
    service_types = models.JSONField(
        default=list,
        blank=True,
        help_text='Empty list means the offer applies to all services (delivery, dine-in, etc.).',
    )
    schedule = models.JSONField(
        default=dict,
        blank=True,
        help_text=(
            'Offer validity schedule: mode, timezone, date_range, specific_dates, '
            'days_of_week, all_day, time_windows.'
        ),
    )
    rules = models.JSONField(
        default=dict,
        blank=True,
        help_text='Type-specific rules (e.g. BOGO buy/get item ids and quantities).',
    )
    branch_ids = models.JSONField(
        default=list,
        blank=True,
        help_text='Empty list means the offer applies to all branches.',
    )
    disabled_branch_ids = models.JSONField(
        default=list,
        blank=True,
        help_text='Branches where this offer is turned off while globally active.',
    )
    auto_apply = models.BooleanField(
        default=False,
        help_text='When true, offer may be applied without a customer-entered code.',
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'offers'
        ordering = ['-created_at']
        constraints = [
            models.UniqueConstraint(fields=['code'], name='unique_offer_code_global'),
        ]

    def __str__(self):
        return f'{self.code} — {self.title}'

    @property
    def is_expired(self):
        return timezone.now() > self.end_date

    @property
    def is_scheduled(self):
        return timezone.now() < self.start_date


class OfferRedemption(models.Model):
    offer = models.ForeignKey(Offer, on_delete=models.CASCADE, related_name='redemptions')
    user = models.ForeignKey('rb.User', on_delete=models.CASCADE, related_name='offer_redemptions')
    order = models.ForeignKey('rb.Order', null=True, blank=True, on_delete=models.SET_NULL)
    redeemed_by_phone = models.CharField(
        max_length=20,
        blank=True,
        null=True,
        help_text='Walk-up channel identity (POS/Kiosk) for per-user offer caps.',
    )
    redeemed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'offer_redemptions'


class RestaurantDeal(models.Model):
    class DiscountType(models.TextChoices):
        PERCENTAGE = 'PERCENTAGE', 'Percentage'
        FLAT = 'FLAT', 'Flat Amount'

    class ApplicableService(models.TextChoices):
        ALL = 'all', 'All'
        DELIVERY = 'delivery', 'Delivery'
        TAKEAWAY = 'takeaway', 'Takeaway'
        DINE_IN = 'dine_in', 'Dine-in'
        DRIVE_THROUGH = 'drive_through', 'Drive-through'

    restaurant = models.ForeignKey(
        'rb.Restaurant',
        on_delete=models.CASCADE,
        related_name='deals',
    )
    title = models.CharField(max_length=200)
    badge_text = models.CharField(max_length=20)
    description = models.TextField(blank=True, default='')
    discount_type = models.CharField(
        max_length=20,
        choices=DiscountType.choices,
        default=DiscountType.PERCENTAGE,
    )
    discount_value = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    max_discount_cap = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    min_order_value = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    applicable_service = models.CharField(
        max_length=20,
        choices=ApplicableService.choices,
        default=ApplicableService.ALL,
    )
    valid_from = models.DateField()
    valid_till = models.DateField()
    is_active = models.BooleanField(default=True)
    is_featured = models.BooleanField(default=False)
    linked_offer = models.ForeignKey(
        'rb.Offer',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='linked_deals',
        help_text='Optional working promo code this display deal references.',
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'restaurant_deals'
        ordering = ['-created_at']

    def __str__(self):
        return f'{self.badge_text} — {self.title}'
