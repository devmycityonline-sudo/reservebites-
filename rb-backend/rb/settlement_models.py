from datetime import date, timedelta
from decimal import Decimal

from django.db import models

from rb.models import Branch, Restaurant
from rb.order_models import Order

# Alias for spec naming
Settlement = None  # set after class definition


class RestaurantSettlement(models.Model):
    class Status(models.TextChoices):
        PENDING = 'pending', 'Pending'
        PROCESSING = 'processing', 'Processing'
        PAID = 'paid', 'Paid'
        FAILED = 'failed', 'Failed'
        ON_HOLD = 'on_hold', 'On Hold'
        HELD = 'held', 'Held'  # legacy DB value

    restaurant = models.ForeignKey(
        Restaurant,
        on_delete=models.CASCADE,
        related_name='settlements',
    )
    branch = models.ForeignKey(
        Branch,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='settlements',
    )
    week_start = models.DateField()
    week_end = models.DateField()
    order_count = models.PositiveIntegerField(default=0)
    gross_revenue = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    commission_rate = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal('15.00'))
    commission_amount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    net_payout = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING)
    bank_account_snapshot = models.JSONField(default=dict, blank=True)
    payment_reference = models.CharField(max_length=100, blank=True, default='')
    paid_at = models.DateTimeField(null=True, blank=True)
    hold_reason = models.TextField(blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'restaurant_settlements'
        ordering = ['-week_start']
        unique_together = ('restaurant', 'branch', 'week_start', 'week_end')

    def __str__(self):
        return f'Settlement({self.restaurant_id}, {self.week_start})'

    @property
    def transaction_id(self):
        return self.payment_reference


Settlement = RestaurantSettlement


class SettlementOrderLink(models.Model):
    settlement = models.ForeignKey(
        RestaurantSettlement,
        on_delete=models.CASCADE,
        related_name='order_links',
    )
    order = models.ForeignKey(
        Order,
        on_delete=models.CASCADE,
        related_name='settlement_links',
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'settlement_order_links'
        unique_together = ('settlement', 'order')

    def __str__(self):
        return f'SettlementOrderLink({self.settlement_id}, {self.order_id})'


class PayoutBankDetail(models.Model):
    restaurant = models.OneToOneField(
        Restaurant,
        on_delete=models.CASCADE,
        related_name='payout_bank_detail',
    )
    account_holder_name = models.CharField(max_length=150, blank=True, default='')
    account_number = models.CharField(max_length=30, blank=True, default='')
    ifsc_code = models.CharField(max_length=11, blank=True, default='')
    bank_name = models.CharField(max_length=150, blank=True, default='')
    branch_name = models.CharField(max_length=150, blank=True, default='')
    upi_id = models.CharField(max_length=100, blank=True, default='')
    is_verified = models.BooleanField(default=False)
    verified_at = models.DateTimeField(null=True, blank=True)
    verified_by = models.ForeignKey(
        'rb.User',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='verified_payout_banks',
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'payout_bank_details'

    def __str__(self):
        return f'PayoutBankDetail(restaurant={self.restaurant_id})'


def week_bounds_for(day: date):
    """Monday–Sunday week containing `day`."""
    start = day - timedelta(days=day.weekday())
    end = start + timedelta(days=6)
    return start, end
