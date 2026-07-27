from django.conf import settings
from django.db import models
from django.utils import timezone


class PlatformSettings(models.Model):
    """Singleton platform configuration (pk=1)."""

    commission_delivery = models.DecimalField(max_digits=5, decimal_places=2, default=14)
    commission_dine_in = models.DecimalField(max_digits=5, decimal_places=2, default=9)
    commission_takeaway = models.DecimalField(max_digits=5, decimal_places=2, default=11)
    commission_drive_through = models.DecimalField(max_digits=5, decimal_places=2, default=10)
    default_delivery_fee = models.DecimalField(max_digits=8, decimal_places=2, default=39)
    min_order_amount = models.DecimalField(max_digits=8, decimal_places=2, default=149)
    gst_percent = models.DecimalField(max_digits=5, decimal_places=2, default=5)
    # ReserveBites GSTIN for platform/convenience fee tax (not restaurant GSTIN)
    platform_gstin = models.CharField(max_length=20, blank=True, default='')
    platform_state = models.CharField(
        max_length=100,
        blank=True,
        default='',
        help_text='State for platform-fee IGST vs CGST+SGST (vs customer delivery state).',
    )
    feature_flag_drive_through = models.BooleanField(default=True)
    feature_flag_dine_in = models.BooleanField(default=True)
    feature_flag_takeaway = models.BooleanField(default=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'platform_settings'

    @classmethod
    def get_solo(cls):
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj


class PlatformBanner(models.Model):
    title = models.CharField(max_length=200)
    image = models.ImageField(upload_to='platform/banners/')
    link_url = models.URLField(blank=True, default='')
    is_active = models.BooleanField(default=True)
    position = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'platform_banners'
        ordering = ['position', '-created_at']


class MarketingExperiment(models.Model):
    class Status(models.TextChoices):
        DRAFT = 'draft', 'Draft'
        RUNNING = 'running', 'Running'
        ENDED = 'ended', 'Ended'

    name = models.CharField(max_length=200)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.DRAFT,
    )
    start_at = models.DateTimeField(null=True, blank=True)
    end_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'marketing_experiments'
        ordering = ['-created_at']


class MarketingVariant(models.Model):
    experiment = models.ForeignKey(
        MarketingExperiment,
        on_delete=models.CASCADE,
        related_name='variants',
    )
    label = models.CharField(max_length=10)
    title = models.CharField(max_length=200)
    image = models.ImageField(upload_to='platform/marketing-variants/')
    link_url = models.URLField(blank=True, default='')
    traffic_weight = models.PositiveIntegerField(default=50)
    impression_count = models.PositiveIntegerField(default=0)
    click_count = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'marketing_variants'
        ordering = ['id']
        constraints = [
            models.UniqueConstraint(
                fields=['experiment', 'label'],
                name='unique_marketing_variant_label_per_experiment',
            ),
        ]


class PlatformCoupon(models.Model):
    class DiscountType(models.TextChoices):
        PERCENT = 'percent', 'Percentage'
        FLAT = 'flat', 'Flat amount'
        FREE_DELIVERY = 'free_delivery', 'Free delivery'

    code = models.CharField(max_length=50, unique=True)
    discount_type = models.CharField(
        max_length=20,
        choices=DiscountType.choices,
        default=DiscountType.PERCENT,
    )
    discount_value = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    discount_funded_by = models.CharField(
        max_length=20,
        choices=[
            ('restaurant', 'Restaurant (seller)'),
            ('platform', 'Platform'),
        ],
        default='platform',
        help_text='Platform coupons default to platform-funded (do not reduce restaurant GST base).',
    )
    max_discount = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    min_order_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    valid_from = models.DateTimeField()
    valid_until = models.DateTimeField(null=True, blank=True)
    usage_limit = models.PositiveIntegerField(null=True, blank=True)
    usage_count = models.PositiveIntegerField(default=0)
    restaurant = models.ForeignKey(
        'rb.Restaurant',
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name='platform_coupons',
        help_text='Null = platform-wide coupon.',
    )
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'platform_coupons'
        ordering = ['-created_at']

    def save(self, *args, **kwargs):
        self.code = (self.code or '').strip().upper()
        super().save(*args, **kwargs)

    @property
    def display_status(self) -> str:
        if not self.is_active:
            return 'inactive'
        now = timezone.now()
        if self.valid_until and now > self.valid_until:
            return 'expired'
        if now < self.valid_from:
            return 'scheduled'
        if self.usage_limit is not None and self.usage_count >= self.usage_limit:
            return 'exhausted'
        return 'active'


class PlatformOffer(models.Model):
    class ApplicableTo(models.TextChoices):
        ALL = 'all', 'All'
        DELIVERY = 'delivery', 'Delivery'
        TAKEAWAY = 'takeaway', 'Takeaway'
        DINE_IN = 'dine_in', 'Dine-in'

    title = models.CharField(max_length=200)
    description = models.TextField(blank=True, default='')
    discount_percent = models.DecimalField(max_digits=5, decimal_places=2)
    min_order = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    valid_until = models.DateTimeField(null=True, blank=True)
    is_active = models.BooleanField(default=True)
    applicable_to = models.CharField(
        max_length=20,
        choices=ApplicableTo.choices,
        default=ApplicableTo.ALL,
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'platform_offers'
        ordering = ['-created_at']


class SupportTicket(models.Model):
    class Status(models.TextChoices):
        OPEN = 'open', 'Open'
        IN_PROGRESS = 'in_progress', 'In Progress'
        RESOLVED = 'resolved', 'Resolved'
        CLOSED = 'closed', 'Closed'

    class Priority(models.TextChoices):
        LOW = 'low', 'Low'
        MEDIUM = 'medium', 'Medium'
        HIGH = 'high', 'High'

    class Category(models.TextChoices):
        NOT_RECEIVED = 'not_received', "Didn't receive order"
        WRONG_MISSING = 'wrong_missing_items', 'Wrong/missing items'
        ITEM_QUALITY = 'item_quality', 'Item quality issue'
        PAYMENT = 'payment_issue', 'Payment issue'
        REFUND = 'refund_request', 'Refund request'
        OTHER = 'other', 'Other'

    ticket_number = models.CharField(max_length=20, unique=True, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='support_tickets',
    )
    order = models.ForeignKey(
        'rb.Order',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='support_tickets',
    )
    category = models.CharField(
        max_length=30,
        choices=Category.choices,
        blank=True,
        default='',
    )
    subject = models.CharField(max_length=255)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.OPEN)
    priority = models.CharField(max_length=10, choices=Priority.choices, default=Priority.MEDIUM)
    assigned_to = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='assigned_tickets',
    )
    due_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'support_tickets'
        ordering = ['-created_at']

    def save(self, *args, **kwargs):
        from rb.support_sla import due_at_for_priority

        is_new = self.pk is None
        if not self.ticket_number:
            prefix = timezone.localdate().strftime('%y%m')
            last = (
                SupportTicket.objects.filter(ticket_number__startswith=f'TK-{prefix}')
                .order_by('-ticket_number')
                .values_list('ticket_number', flat=True)
                .first()
            )
            seq = int(last.split('-')[-1]) + 1 if last else 1
            self.ticket_number = f'TK-{prefix}-{seq:04d}'
        super().save(*args, **kwargs)
        if is_new:
            recomputed = due_at_for_priority(self.priority, anchor=self.created_at)
            if self.due_at != recomputed:
                SupportTicket.objects.filter(pk=self.pk).update(due_at=recomputed)
                self.due_at = recomputed


class TicketMessage(models.Model):
    ticket = models.ForeignKey(SupportTicket, on_delete=models.CASCADE, related_name='messages')
    sender = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='ticket_messages',
    )
    message = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'ticket_messages'
        ordering = ['created_at']
