from decimal import Decimal

from django.conf import settings
from django.db import models


class LoyaltyProgramConfig(models.Model):
    class EarnBase(models.TextChoices):
        SUBTOTAL_EXCL_DELIVERY_TAX = (
            'subtotal_excl_delivery_tax',
            'Subtotal excl. delivery & tax',
        )
        TOTAL_INCL_DELIVERY_TAX = (
            'total_incl_delivery_tax',
            'Total incl. delivery & tax',
        )

    is_enabled = models.BooleanField(default=True)
    points_per_currency_unit = models.DecimalField(
        max_digits=8,
        decimal_places=2,
        default=Decimal('10.00'),
        help_text='Currency amount required to earn 1 base point (e.g. ₹10 = 1 point).',
    )
    minimum_order_value_to_earn = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=Decimal('0.00'),
    )
    earn_base = models.CharField(
        max_length=40,
        choices=EarnBase.choices,
        default=EarnBase.SUBTOTAL_EXCL_DELIVERY_TAX,
    )
    max_points_per_order = models.PositiveIntegerField(
        default=0,
        help_text='Max points earnable per order (0 = no cap).',
    )
    max_points_per_day = models.PositiveIntegerField(
        default=0,
        help_text='Max points earnable per customer in a rolling 24h window (0 = no cap).',
    )
    birthday_bonus_points = models.PositiveIntegerField(
        default=0,
        help_text='Fixed points credited on customer birthday (0 = disabled).',
    )
    # PENDING PRODUCT DECISION (not a technical default): who funds loyalty redeem
    # discounts for GST taxable-value. Default preserves current platform-funded
    # behavior so restaurant GST base is not reduced until product flips this.
    discount_funded_by = models.CharField(
        max_length=20,
        choices=[('restaurant', 'Restaurant'), ('platform', 'Platform')],
        default='platform',
        help_text=(
            'PENDING PRODUCT DECISION: loyalty redeem GST funding. '
            'platform = does not reduce restaurant taxable value (current). '
            'restaurant = loyalty discount reduces restaurant GST base.'
        ),
    )
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'loyalty_program_configs'
        verbose_name = 'Loyalty program config'

    def __str__(self):
        return 'Loyalty program settings'


class LoyaltyTierConfig(models.Model):
    tier = models.CharField(max_length=20, unique=True)
    label = models.CharField(max_length=80)
    multiplier = models.DecimalField(max_digits=4, decimal_places=2, default=Decimal('1.00'))
    lifetime_points_threshold = models.PositiveIntegerField(default=0)
    perks = models.JSONField(default=list, blank=True)
    display_order = models.PositiveSmallIntegerField(default=0)
    is_active = models.BooleanField(default=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'loyalty_tier_configs'
        ordering = ['display_order', 'lifetime_points_threshold']

    def __str__(self):
        return f'{self.label} ({self.multiplier}x @ {self.lifetime_points_threshold}+)'


class LoyaltyCampaign(models.Model):
    class BonusType(models.TextChoices):
        MULTIPLIER = 'multiplier', 'Multiplier'
        FIXED_BONUS = 'fixed_bonus', 'Fixed bonus'

    class EligibilityRule(models.TextChoices):
        NONE = 'none', 'All customers'
        FIRST_COMPLETED_ORDER = 'first_completed_order', 'First completed order only'

    name = models.CharField(max_length=120)
    description = models.TextField(blank=True, default='')
    start_date = models.DateField()
    end_date = models.DateField()
    bonus_type = models.CharField(max_length=20, choices=BonusType.choices)
    bonus_value = models.DecimalField(max_digits=8, decimal_places=2)
    eligibility_rule = models.CharField(
        max_length=40,
        choices=EligibilityRule.choices,
        default=EligibilityRule.NONE,
    )
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'loyalty_campaigns'
        ordering = ['-start_date', '-created_at']

    def __str__(self):
        return self.name


class LoyaltyRedemptionConfig(models.Model):
    point_value_inr = models.DecimalField(
        max_digits=8,
        decimal_places=2,
        default=Decimal('1.00'),
        help_text='INR discount per point redeemed.',
    )
    min_redeem_points = models.PositiveIntegerField(default=100)
    redeem_increment = models.PositiveIntegerField(default=50)
    max_redeem_percent_of_order = models.DecimalField(
        max_digits=5,
        decimal_places=4,
        default=Decimal('0.5000'),
        help_text='Maximum share of payable amount redeemable (0.5 = 50%).',
    )
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'loyalty_redemption_configs'
        verbose_name = 'Loyalty redemption config'

    def __str__(self):
        return 'Loyalty redemption settings'


class LoyaltyExpiryConfig(models.Model):
    class ExpiryUnit(models.TextChoices):
        DAYS = 'days', 'Days'
        MONTHS = 'months', 'Months'

    expiry_duration = models.PositiveIntegerField(default=12)
    expiry_unit = models.CharField(
        max_length=10,
        choices=ExpiryUnit.choices,
        default=ExpiryUnit.MONTHS,
    )
    expiry_warning_days = models.PositiveIntegerField(
        default=7,
        help_text='Notify customers this many days before points expire.',
    )
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'loyalty_expiry_configs'
        verbose_name = 'Loyalty expiry config'

    def __str__(self):
        return f'Loyalty expiry ({self.expiry_duration} {self.expiry_unit})'


class LoyaltySettingsAuditLog(models.Model):
    admin_user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='loyalty_settings_audit_logs',
    )
    section = models.CharField(max_length=40)
    field_name = models.CharField(max_length=80)
    old_value = models.TextField(blank=True, default='')
    new_value = models.TextField(blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'loyalty_settings_audit_logs'
        ordering = ['-created_at']

    def __str__(self):
        return f'{self.section}.{self.field_name} @ {self.created_at}'


class LoyaltyAdjustmentLog(models.Model):
    admin_user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='loyalty_adjustments_made',
    )
    customer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='loyalty_adjustments_received',
    )
    points_delta = models.IntegerField()
    reason = models.TextField()
    transaction = models.ForeignKey(
        'LoyaltyTransaction',
        on_delete=models.CASCADE,
        related_name='adjustment_logs',
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'loyalty_adjustment_logs'
        ordering = ['-created_at']

    def __str__(self):
        return f'{self.points_delta} pts → user {self.customer_id}'


class LoyaltyTransaction(models.Model):
    class Type(models.TextChoices):
        EARN = 'earn', 'Earned'
        REDEEM = 'redeem', 'Redeemed'
        EXPIRE = 'expire', 'Expired'
        ADMIN_ADJUSTMENT = 'admin_adjustment', 'Admin adjustment'
        BIRTHDAY_BONUS = 'birthday_bonus', 'Birthday bonus'

    SPENDABLE_LOT_TYPES = (
        Type.EARN,
        Type.ADMIN_ADJUSTMENT,
        Type.BIRTHDAY_BONUS,
    )

    DAILY_CAP_TYPES = (
        Type.EARN,
        Type.BIRTHDAY_BONUS,
    )

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='loyalty_transactions',
    )
    transaction_type = models.CharField(max_length=20, choices=Type.choices)
    points = models.PositiveIntegerField()
    points_remaining = models.PositiveIntegerField(null=True, blank=True)
    order = models.ForeignKey(
        'rb.Order',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='loyalty_transactions',
    )
    campaign = models.ForeignKey(
        LoyaltyCampaign,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='transactions',
    )
    idempotency_key = models.CharField(max_length=64, blank=True, default='', db_index=True)
    tier_multiplier = models.DecimalField(max_digits=4, decimal_places=2, null=True, blank=True)
    earn_base_amount = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    related_earn = models.ForeignKey(
        'self',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='derived_transactions',
    )
    expiry_warning_sent_at = models.DateTimeField(null=True, blank=True)
    points_before_cap = models.PositiveIntegerField(
        null=True,
        blank=True,
        help_text='Calculated earn amount before anti-abuse caps were applied.',
    )
    cap_applied = models.CharField(
        max_length=40,
        blank=True,
        default='',
        help_text='Comma-separated cap keys applied (e.g. per_order, per_day).',
    )
    description = models.CharField(max_length=255, blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'loyalty_transactions'
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['user', 'transaction_type', 'created_at']),
            models.Index(fields=['user', 'idempotency_key']),
        ]

    def __str__(self):
        return f'{self.transaction_type} {self.points} pts → {self.user_id}'
