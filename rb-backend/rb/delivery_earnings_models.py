from decimal import Decimal

from django.db import models
from django.utils import timezone


class DeliveryPricingConfig(models.Model):
    base_pay_per_delivery = models.DecimalField(max_digits=8, decimal_places=2, default=Decimal('30.00'))
    free_km = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal('3.00'))
    pay_per_extra_km = models.DecimalField(max_digits=6, decimal_places=2, default=Decimal('6.00'))
    platform_fee = models.DecimalField(max_digits=8, decimal_places=2, default=Decimal('9.00'))
    lane_fee = models.DecimalField(max_digits=8, decimal_places=2, default=Decimal('15.00'))
    max_cod_per_day = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal('3000.00'))
    cod_deposit_day = models.CharField(max_length=20, default='monday')
    surge_multiplier = models.DecimalField(max_digits=4, decimal_places=2, default=Decimal('1.50'))
    surge_min_online_agents = models.PositiveIntegerField(default=3)
    surge_min_pending_orders = models.PositiveIntegerField(default=10)
    surge_active = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    created_by = models.ForeignKey(
        'rb.User',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='delivery_pricing_configs',
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'delivery_pricing_configs'
        ordering = ['-created_at']

    def __str__(self):
        return f'PricingConfig({self.id}, active={self.is_active})'


class DeliveryPricingConfigLog(models.Model):
    config = models.ForeignKey(
        DeliveryPricingConfig,
        on_delete=models.CASCADE,
        related_name='change_logs',
    )
    changed_by = models.ForeignKey(
        'rb.User',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
    )
    snapshot = models.JSONField(default=dict)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'delivery_pricing_config_logs'
        ordering = ['-created_at']


class PeakHourRule(models.Model):
    class BonusType(models.TextChoices):
        FLAT = 'flat', 'Flat'
        MULTIPLIER = 'multiplier', 'Multiplier'

    name = models.CharField(max_length=100)
    days = models.JSONField(default=list)
    start_time = models.TimeField()
    end_time = models.TimeField()
    bonus_amount = models.DecimalField(max_digits=8, decimal_places=2, default=Decimal('0.00'))
    bonus_multiplier = models.DecimalField(max_digits=4, decimal_places=2, default=Decimal('1.00'))
    bonus_type = models.CharField(max_length=20, choices=BonusType.choices, default=BonusType.FLAT)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'delivery_peak_hour_rules'
        ordering = ['name']

    def __str__(self):
        return self.name


class SpecialBonus(models.Model):
    name = models.CharField(max_length=100)
    bonus_amount = models.DecimalField(max_digits=8, decimal_places=2)
    start_datetime = models.DateTimeField()
    end_datetime = models.DateTimeField()
    is_active = models.BooleanField(default=True)
    created_by = models.ForeignKey(
        'rb.User',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='special_bonuses_created',
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'delivery_special_bonuses'
        ordering = ['-start_datetime']

    def __str__(self):
        return self.name

    @property
    def is_currently_active(self):
        now = timezone.now()
        return self.is_active and self.start_datetime <= now <= self.end_datetime


class MilestoneRule(models.Model):
    class MilestoneType(models.TextChoices):
        DAILY_ORDERS = 'daily_orders', 'Daily Orders'
        WEEKLY_ORDERS = 'weekly_orders', 'Weekly Orders'
        WEEKLY_STREAK = 'weekly_streak', 'Weekly Streak'

    name = models.CharField(max_length=100)
    milestone_type = models.CharField(max_length=30, choices=MilestoneType.choices)
    target_count = models.PositiveIntegerField()
    bonus_amount = models.DecimalField(max_digits=8, decimal_places=2)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'delivery_milestone_rules'
        ordering = ['milestone_type', 'target_count']

    def __str__(self):
        return self.name


class DeliveryAgentEarning(models.Model):
    class Status(models.TextChoices):
        PENDING = 'pending', 'Pending'
        PAID = 'paid', 'Paid'
        HELD = 'held', 'Held'

    agent = models.ForeignKey(
        'rb.DeliveryAgent',
        on_delete=models.CASCADE,
        related_name='earnings',
    )
    order = models.OneToOneField(
        'rb.Order',
        on_delete=models.CASCADE,
        related_name='agent_earning',
    )
    base_pay = models.DecimalField(max_digits=8, decimal_places=2, default=Decimal('0.00'))
    distance_km = models.DecimalField(max_digits=6, decimal_places=2, default=Decimal('0.00'))
    distance_pay = models.DecimalField(max_digits=8, decimal_places=2, default=Decimal('0.00'))
    tip_amount = models.DecimalField(max_digits=8, decimal_places=2, default=Decimal('0.00'))
    peak_bonus = models.DecimalField(max_digits=8, decimal_places=2, default=Decimal('0.00'))
    peak_rule = models.ForeignKey(
        PeakHourRule,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='earnings',
    )
    special_bonus = models.DecimalField(max_digits=8, decimal_places=2, default=Decimal('0.00'))
    special_bonus_ref = models.ForeignKey(
        SpecialBonus,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='earnings',
    )
    milestone_bonus = models.DecimalField(max_digits=8, decimal_places=2, default=Decimal('0.00'))
    milestone_rule_ref = models.ForeignKey(
        MilestoneRule,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='earnings',
    )
    surge_multiplier = models.DecimalField(max_digits=4, decimal_places=2, default=Decimal('1.00'))
    gross_earning = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal('0.00'))
    is_cod = models.BooleanField(default=False)
    cod_amount = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal('0.00'))
    cod_collected = models.BooleanField(default=False)
    cod_collected_at = models.DateTimeField(null=True, blank=True)
    cod_deposited = models.BooleanField(default=False)
    cod_deposited_at = models.DateTimeField(null=True, blank=True)
    cod_deposit_reference = models.CharField(max_length=100, blank=True, default='')
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'delivery_agent_earnings'
        ordering = ['-created_at']

    def __str__(self):
        return f'Earning({self.agent_id}, {self.order_id})'


class AgentPayout(models.Model):
    class Status(models.TextChoices):
        PENDING = 'pending', 'Pending'
        PROCESSING = 'processing', 'Processing'
        PAID = 'paid', 'Paid'
        HELD = 'held', 'Held'

    agent = models.ForeignKey(
        'rb.DeliveryAgent',
        on_delete=models.CASCADE,
        related_name='payouts',
    )
    week_start = models.DateField()
    week_end = models.DateField()
    total_deliveries = models.PositiveIntegerField(default=0)
    total_gross_earning = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    total_cod_collected = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    total_cod_deposited = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    cod_outstanding = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    net_payout = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING)
    paid_at = models.DateTimeField(null=True, blank=True)
    payment_reference = models.CharField(max_length=100, blank=True, default='')
    hold_reason = models.TextField(blank=True, default='')
    notes = models.TextField(blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'delivery_agent_payouts'
        ordering = ['-week_start']
        unique_together = ('agent', 'week_start', 'week_end')

    def __str__(self):
        return f'Payout({self.agent_id}, {self.week_start})'


class DeliveryTip(models.Model):
    order = models.OneToOneField('rb.Order', on_delete=models.CASCADE, related_name='delivery_tip')
    agent = models.ForeignKey(
        'rb.DeliveryAgent',
        on_delete=models.CASCADE,
        related_name='tips',
    )
    amount = models.DecimalField(max_digits=8, decimal_places=2)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'delivery_tips'

    def __str__(self):
        return f'Tip({self.order_id}, ₹{self.amount})'


class AgentMilestoneAchievement(models.Model):
    agent = models.ForeignKey(
        'rb.DeliveryAgent',
        on_delete=models.CASCADE,
        related_name='milestone_achievements',
    )
    rule = models.ForeignKey(
        MilestoneRule,
        on_delete=models.CASCADE,
        related_name='achievements',
    )
    achieved_on = models.DateField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'delivery_agent_milestone_achievements'
        unique_together = ('agent', 'rule', 'achieved_on')
