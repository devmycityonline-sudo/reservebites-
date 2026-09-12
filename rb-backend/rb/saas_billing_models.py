"""SaaS Plans & Billing models.

BranchAddonSubscription.quantity is the source of truth for total kiosk/pos/kds
devices per branch. Plan-included units are subtracted at invoice time.

BranchDeviceAllocation is legacy (superadmin MRR display only).
"""

from __future__ import annotations

from datetime import timedelta
from decimal import Decimal

from django.db import models
from django.utils import timezone


class SubscriptionPlan(models.Model):
    class Tier(models.TextChoices):
        STARTER = 'starter', 'Starter'
        GROWTH = 'growth', 'Growth'
        PRO = 'pro', 'Pro'
        ENTERPRISE = 'enterprise', 'Enterprise'

    name = models.CharField(max_length=100)
    tier = models.CharField(max_length=20, choices=Tier.choices, unique=True)
    description = models.TextField(blank=True, default='')
    price_monthly_per_branch = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal('0.00'))
    price_annual_per_branch = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal('0.00'))
    included_kds = models.PositiveIntegerField(default=1)
    included_pos = models.PositiveIntegerField(default=1)
    included_kiosk = models.PositiveIntegerField(default=1)
    included_branches = models.PositiveIntegerField(
        default=1,
        help_text='Outlets included in the plan price. Extra branches are billed at the per-branch plan rate.',
    )
    included_captain_app = models.PositiveIntegerField(
        default=1,
        help_text='1 = Captain App included per branch. 0 = sold as a branch add-on.',
    )
    max_orders_per_month = models.PositiveIntegerField(
        null=True,
        blank=True,
        help_text='Null means unlimited.',
    )
    is_active = models.BooleanField(default=True)
    sort_order = models.PositiveIntegerField(default=0)
    razorpay_plan_id_monthly = models.CharField(
        max_length=100,
        blank=True,
        default='',
        help_text='Razorpay Plan id for monthly per-branch billing.',
    )
    razorpay_plan_id_annual = models.CharField(
        max_length=100,
        blank=True,
        default='',
        help_text='Razorpay Plan id for annual per-branch billing.',
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'saas_subscription_plans'
        ordering = ['sort_order', 'price_monthly_per_branch']

    def __str__(self):
        return f'{self.name} ({self.tier})'

    def price_for_cycle(self, billing_cycle: str) -> Decimal:
        if billing_cycle == RestaurantSubscription.BillingCycle.ANNUAL:
            return self.price_annual_per_branch
        return self.price_monthly_per_branch

    def razorpay_plan_id_for_cycle(self, billing_cycle: str) -> str:
        if billing_cycle == RestaurantSubscription.BillingCycle.ANNUAL:
            return (self.razorpay_plan_id_annual or '').strip()
        return (self.razorpay_plan_id_monthly or '').strip()


class AddonModule(models.Model):
    class Code(models.TextChoices):
        KIOSK = 'kiosk', 'Kiosk'
        KDS = 'kds', 'KDS'
        POS = 'pos', 'POS'
        CAPTAIN_APP = 'captain_app', 'Captain App'
        BRANCH = 'branch', 'Extra branch'
        DELIVERY = 'delivery', 'Delivery'

    class BillingUnit(models.TextChoices):
        PER_DEVICE = 'per_device', 'Per device'
        FLAT_PER_BRANCH = 'flat_per_branch', 'Flat per branch'

    code = models.CharField(max_length=30, choices=Code.choices, unique=True)
    name = models.CharField(max_length=100)
    description = models.TextField(blank=True, default='')
    billing_unit = models.CharField(
        max_length=30,
        choices=BillingUnit.choices,
        default=BillingUnit.PER_DEVICE,
    )
    price_monthly = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal('0.00'))
    price_annual = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal('0.00'))
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'saas_addon_modules'
        ordering = ['code']

    def __str__(self):
        return self.name

    def price_for_cycle(self, billing_cycle: str) -> Decimal:
        if billing_cycle == RestaurantSubscription.BillingCycle.ANNUAL:
            return self.price_annual
        return self.price_monthly


class RestaurantSubscription(models.Model):
    class BillingCycle(models.TextChoices):
        MONTHLY = 'monthly', 'Monthly'
        ANNUAL = 'annual', 'Annual'

    class Status(models.TextChoices):
        TRIAL = 'trial', 'Trial'
        PENDING_ACTIVATION = 'pending_activation', 'Pending activation'
        ACTIVE = 'active', 'Active'
        PAST_DUE = 'past_due', 'Past due'
        CANCELLED = 'cancelled', 'Cancelled'

    restaurant = models.OneToOneField(
        'rb.Restaurant',
        on_delete=models.CASCADE,
        related_name='saas_subscription',
    )
    plan = models.ForeignKey(
        SubscriptionPlan,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='subscriptions',
    )
    billing_cycle = models.CharField(
        max_length=20,
        choices=BillingCycle.choices,
        default=BillingCycle.MONTHLY,
    )
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.TRIAL)
    trial_ends_at = models.DateTimeField(null=True, blank=True)
    current_period_start = models.DateTimeField(null=True, blank=True)
    current_period_end = models.DateTimeField(null=True, blank=True)
    next_billing_date = models.DateTimeField(null=True, blank=True)
    auto_renew = models.BooleanField(default=True)
    cancel_at_period_end = models.BooleanField(
        default=False,
        help_text='When true, subscription stays active until current_period_end then becomes cancelled.',
    )
    razorpay_customer_id = models.CharField(max_length=100, blank=True, default='')
    razorpay_subscription_id = models.CharField(max_length=100, blank=True, default='')
    razorpay_mandate_id = models.CharField(max_length=100, blank=True, default='')
    payment_failed_at = models.DateTimeField(
        null=True,
        blank=True,
        help_text='When the latest billing failure occurred; used for past_due grace.',
    )
    trial_reminder_day_10_sent = models.BooleanField(default=False)
    trial_reminder_day_12_sent = models.BooleanField(default=False)
    trial_reminder_day_14_sent = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'saas_restaurant_subscriptions'

    def __str__(self):
        return f'{self.restaurant_id}:{self.status}'

    @property
    def needs_plan_selection(self) -> bool:
        if self.status != self.Status.PENDING_ACTIVATION or self.plan_id is not None:
            return False
        from rb.saas_device_entitlements import restaurant_has_any_addon_entitlement

        # Add-ons-only checkout in progress — not waiting on a plan pick.
        return not restaurant_has_any_addon_entitlement(self.restaurant)

    @property
    def live_ops_allowed(self) -> bool:
        if self.status in (
            self.Status.CANCELLED,
            self.Status.PAST_DUE,
        ):
            return False
        # Expired trial is denied at read-time even if cron hasn't flipped status yet.
        if self.status == self.Status.TRIAL:
            if self.trial_ends_at and self.trial_ends_at < timezone.now():
                return False
            return True
        if self.status == self.Status.ACTIVE:
            return True
        # PENDING_ACTIVATION stays locked until payment is confirmed.
        return False

    @property
    def is_scheduled_for_cancellation(self) -> bool:
        return (
            self.status == self.Status.ACTIVE
            and self.cancel_at_period_end
        )

    @property
    def is_write_allowed(self) -> bool:
        """Owner may mutate ops on trial/active; past_due stays writable during grace."""
        if self.status in (
            self.Status.TRIAL,
            self.Status.PENDING_ACTIVATION,
            self.Status.ACTIVE,
        ):
            return True
        if self.status == self.Status.PAST_DUE:
            return self.is_within_past_due_grace
        return False

    @property
    def is_within_past_due_grace(self) -> bool:
        if self.status != self.Status.PAST_DUE or not self.payment_failed_at:
            return False
        grace = get_past_due_grace_days()
        return timezone.now() <= self.payment_failed_at + timedelta(days=grace)

    @property
    def trial_days_remaining(self) -> int | None:
        if self.status not in (self.Status.TRIAL, self.Status.PENDING_ACTIVATION):
            return None
        if not self.trial_ends_at:
            return None
        delta = self.trial_ends_at - timezone.now()
        return max(0, delta.days)


class BranchAddonSubscription(models.Model):
    """
    Per-branch addon quantity for SaaS billing.

    For kiosk/kds/pos, quantity is the total devices entitled at this branch.
    Invoicing charges max(0, quantity - plan.included_{type}) per device type.
    """

    branch = models.ForeignKey(
        'rb.Branch',
        on_delete=models.CASCADE,
        related_name='saas_addon_subscriptions',
    )
    addon = models.ForeignKey(
        AddonModule,
        on_delete=models.CASCADE,
        related_name='branch_subscriptions',
    )
    quantity = models.PositiveIntegerField(default=1)
    is_active = models.BooleanField(default=True)
    activated_at = models.DateTimeField(default=timezone.now)
    deactivated_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'saas_branch_addon_subscriptions'
        constraints = [
            models.UniqueConstraint(
                fields=['branch', 'addon'],
                name='unique_branch_saas_addon',
            ),
        ]
        ordering = ['branch_id', 'addon_id']

    def __str__(self):
        return f'{self.branch_id}:{self.addon.code} x{self.quantity}'


class PricingOffer(models.Model):
    class AppliesTo(models.TextChoices):
        PLAN = 'plan', 'Plan'
        ADDON = 'addon', 'Addon'
        ALL = 'all', 'All'

    class DiscountType(models.TextChoices):
        PERCENTAGE = 'percentage', 'Percentage'
        FLAT = 'flat', 'Flat amount'
        FREE = 'free', 'Fully free'

    name = models.CharField(max_length=120)
    applies_to = models.CharField(max_length=20, choices=AppliesTo.choices, default=AppliesTo.ALL)
    plan = models.ForeignKey(
        SubscriptionPlan,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name='pricing_offers',
    )
    addon = models.ForeignKey(
        AddonModule,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name='pricing_offers',
    )
    discount_type = models.CharField(max_length=20, choices=DiscountType.choices)
    discount_value = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal('0.00'))
    valid_from = models.DateTimeField()
    valid_to = models.DateTimeField()
    free_duration_months = models.PositiveIntegerField(
        default=0,
        help_text='After activation or coupon redeem, skip charges for this many months.',
    )
    free_duration_days = models.PositiveIntegerField(
        default=0,
        help_text='Additional free days after activation or coupon redeem (added to free months).',
    )
    coupon_code = models.CharField(max_length=40, blank=True, default='')
    max_redemptions = models.PositiveIntegerField(null=True, blank=True)
    times_redeemed = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'saas_pricing_offers'
        ordering = ['-valid_from']

    def __str__(self):
        return self.name

    def is_valid_now(self, at=None) -> bool:
        at = at or timezone.now()
        if not self.is_active:
            return False
        if at < self.valid_from or at > self.valid_to:
            return False
        if self.max_redemptions is not None and self.times_redeemed >= self.max_redemptions:
            return False
        return True

    def timed_free_duration(self) -> timedelta | None:
        days = int(self.free_duration_days or 0) + int(self.free_duration_months or 0) * 30
        if days <= 0:
            return None
        return timedelta(days=days)

    def timed_free_period_label(self) -> str | None:
        parts: list[str] = []
        months = int(self.free_duration_months or 0)
        days = int(self.free_duration_days or 0)
        if months:
            parts.append(f'{months} month{"s" if months != 1 else ""}')
        if days:
            parts.append(f'{days} day{"s" if days != 1 else ""}')
        if not parts:
            return None
        return ' + '.join(parts)


class RedeemedOffer(models.Model):
    restaurant = models.ForeignKey(
        'rb.Restaurant',
        on_delete=models.CASCADE,
        related_name='saas_redeemed_offers',
    )
    offer = models.ForeignKey(
        PricingOffer,
        on_delete=models.CASCADE,
        related_name='redemptions',
    )
    coupon_code = models.CharField(max_length=40, blank=True, default='')
    redeemed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'saas_redeemed_offers'
        constraints = [
            models.UniqueConstraint(
                fields=['restaurant', 'offer'],
                name='unique_restaurant_saas_offer_redemption',
            ),
        ]

    def __str__(self):
        return f'{self.restaurant_id}:{self.offer_id}'


class Invoice(models.Model):
    class Status(models.TextChoices):
        DRAFT = 'draft', 'Draft'
        OPEN = 'open', 'Open'
        PAID = 'paid', 'Paid'
        PAST_DUE = 'past_due', 'Past due'
        VOID = 'void', 'Void'

    restaurant = models.ForeignKey(
        'rb.Restaurant',
        on_delete=models.CASCADE,
        related_name='saas_invoices',
    )
    subscription = models.ForeignKey(
        RestaurantSubscription,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='invoices',
    )
    period_start = models.DateTimeField()
    period_end = models.DateTimeField()
    billing_cycle = models.CharField(max_length=20, choices=RestaurantSubscription.BillingCycle.choices)
    subtotal = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    discount_total = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    gst_amount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    grand_total = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.DRAFT)
    razorpay_invoice_id = models.CharField(max_length=100, blank=True, default='')
    razorpay_subscription_charge_id = models.CharField(max_length=100, blank=True, default='')
    razorpay_addon_order_id = models.CharField(max_length=100, blank=True, default='')
    razorpay_addon_payment_link = models.URLField(blank=True, default='')
    generated_at = models.DateTimeField(auto_now_add=True)
    paid_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = 'saas_invoices'
        ordering = ['-generated_at']

    def __str__(self):
        return f'Invoice #{self.pk} restaurant={self.restaurant_id}'


class InvoiceLineItem(models.Model):
    class ItemType(models.TextChoices):
        PLAN = 'plan', 'Plan'
        ADDON = 'addon', 'Addon'
        PRORATION = 'proration', 'Proration'
        DISCOUNT = 'discount', 'Discount'
        OTHER = 'other', 'Other'

    invoice = models.ForeignKey(
        Invoice,
        on_delete=models.CASCADE,
        related_name='line_items',
    )
    branch = models.ForeignKey(
        'rb.Branch',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='saas_invoice_lines',
    )
    item_type = models.CharField(max_length=20, choices=ItemType.choices)
    description = models.CharField(max_length=255)
    quantity = models.PositiveIntegerField(default=1)
    unit_price = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    discount_applied = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    line_total = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))

    class Meta:
        db_table = 'saas_invoice_line_items'
        ordering = ['id']

    def __str__(self):
        return self.description


class PendingAddonProration(models.Model):
    """Mid-cycle addon activation cost deferred to the next invoice."""

    restaurant = models.ForeignKey(
        'rb.Restaurant',
        on_delete=models.CASCADE,
        related_name='saas_pending_prorations',
    )
    branch = models.ForeignKey(
        'rb.Branch',
        on_delete=models.CASCADE,
        related_name='saas_pending_prorations',
    )
    addon = models.ForeignKey(AddonModule, on_delete=models.CASCADE)
    quantity = models.PositiveIntegerField(default=1)
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    description = models.CharField(max_length=255)
    applied_to_invoice = models.ForeignKey(
        Invoice,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='applied_prorations',
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'saas_pending_addon_prorations'
        ordering = ['created_at']

    def __str__(self):
        return f'{self.restaurant_id} proration {self.amount}'


class PendingBillingAdjustment(models.Model):
    """Deferred plan-change credit/debit applied on the next invoice."""

    restaurant = models.ForeignKey(
        'rb.Restaurant',
        on_delete=models.CASCADE,
        related_name='pending_billing_adjustments',
    )
    amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        help_text='Positive = charge; negative = credit.',
    )
    description = models.CharField(max_length=255)
    applied_to_invoice = models.ForeignKey(
        Invoice,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='applied_billing_adjustments',
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'saas_pending_billing_adjustments'
        ordering = ['created_at']

    def __str__(self):
        return f'{self.restaurant_id} adj {self.amount}'


class SaaSBillingConfig(models.Model):
    """Singleton SaaS billing settings (pk=1). Separate from SuperadminPricingConfig (device MRR)."""

    trial_period_days = models.PositiveIntegerField(
        default=14,
        help_text='Free trial length in days for new RestaurantSubscription rows.',
    )
    trial_enabled = models.BooleanField(
        default=True,
        help_text='When false, new restaurants start as pending_activation with no plan until one is chosen.',
    )
    past_due_grace_days = models.PositiveIntegerField(
        default=3,
        help_text='Days after a payment failure before past_due becomes read-only.',
    )
    premium_listing_duration_days = models.PositiveIntegerField(
        default=30,
        help_text='Days of premium listing visibility granted on activation (register opt-in or billing).',
    )
    manual_offline_billing = models.BooleanField(
        default=False,
        help_text=(
            'When true, activation and renewals may proceed without Razorpay '
            '(superadmin opt-in for offline/manual billing only).'
        ),
    )
    manual_offline_billing_reason = models.TextField(blank=True, default='')
    manual_offline_billing_enabled_at = models.DateTimeField(null=True, blank=True)
    manual_offline_billing_enabled_by = models.ForeignKey(
        'User',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='manual_offline_billing_enables',
    )
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'saas_billing_config'
        verbose_name = 'SaaS billing config'
        verbose_name_plural = 'SaaS billing config'

    def __str__(self):
        return f'SaaSBillingConfig(trial_period_days={self.trial_period_days})'

    @classmethod
    def get_solo(cls):
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj


def get_trial_period_days() -> int:
    return int(SaaSBillingConfig.get_solo().trial_period_days or 14)


def get_trial_enabled() -> bool:
    return bool(SaaSBillingConfig.get_solo().trial_enabled)


def get_past_due_grace_days() -> int:
    return int(SaaSBillingConfig.get_solo().past_due_grace_days or 3)


def get_manual_offline_billing() -> bool:
    return bool(SaaSBillingConfig.get_solo().manual_offline_billing)


def default_trial_ends_at():
    return timezone.now() + timedelta(days=get_trial_period_days())


# Backward-compatible alias — prefer get_trial_period_days() for new code.
TRIAL_DAYS = 14  # fallback default only; runtime code must call get_trial_period_days()
