from decimal import Decimal

from django.db import models


class SuperadminPricingConfig(models.Model):
    """Singleton SaaS device pricing (pk=1). Separate from PlatformSettings commission/GST."""

    per_outlet_price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=Decimal('0.00'),
        help_text='Flat monthly fee per branch/outlet (includes 1 kiosk + 1 POS + 1 KDS).',
    )
    kiosk_addon_price = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal('0.00'))
    pos_addon_price = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal('0.00'))
    kds_addon_price = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal('0.00'))
    is_configured = models.BooleanField(
        default=False,
        help_text='True once superadmin has saved a non-zero per-outlet price.',
    )
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'superadmin_pricing_config'
        verbose_name = 'Superadmin pricing config'
        verbose_name_plural = 'Superadmin pricing config'

    def __str__(self):
        return f'SuperadminPricingConfig(pk={self.pk})'

    @classmethod
    def get_solo(cls):
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj


class BranchDeviceAllocation(models.Model):
    """DEPRECATED for billing/entitlement — use BranchAddonSubscription.quantity instead.

    Retained for superadmin MRR display and historical BillingAdjustmentLog only.
    """
    class DeviceType(models.TextChoices):
        KIOSK = 'kiosk', 'Kiosk'
        POS = 'pos', 'POS'
        KDS = 'kds', 'KDS'

    branch = models.ForeignKey(
        'rb.Branch',
        on_delete=models.CASCADE,
        related_name='device_allocations',
    )
    device_type = models.CharField(max_length=10, choices=DeviceType.choices)
    quantity = models.PositiveIntegerField(default=1)
    is_default = models.BooleanField(
        default=True,
        help_text='True for the first included unit per device type (covered by per-outlet fee).',
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'branch_device_allocations'
        constraints = [
            models.UniqueConstraint(
                fields=['branch', 'device_type'],
                name='unique_branch_device_type_allocation',
            ),
        ]
        ordering = ['branch_id', 'device_type']

    def __str__(self):
        return f'{self.branch_id}:{self.device_type} x{self.quantity}'


class BillingAdjustmentLog(models.Model):
    """
    Audit trail for billing-impacting events (branch added, device qty changes).

    delta_monthly_amount is the MRR delta at the moment the event occurred, using
    SuperadminPricingConfig prices at save time. It is historical only — never use
    these rows (or sums of them) to compute today's displayed cost. Live displayed
    cost is always: current pricing × current BranchDeviceAllocation quantities
    via compute_branch_cost_breakdown().
    """

    class Reason(models.TextChoices):
        INITIAL_PROVISION = 'initial_provision', 'Initial provision'
        BRANCH_ADDED = 'branch_added', 'Branch added'
        DEVICE_INCREASE = 'device_increase', 'Device increase'
        DEVICE_DECREASE = 'device_decrease', 'Device decrease'

    branch = models.ForeignKey(
        'rb.Branch',
        on_delete=models.CASCADE,
        related_name='billing_adjustments',
    )
    delta_monthly_amount = models.DecimalField(max_digits=10, decimal_places=2)
    reason = models.CharField(max_length=30, choices=Reason.choices)
    applied_at = models.DateTimeField(auto_now_add=True)
    notes = models.TextField(blank=True, default='')
    # TODO(billing): link to invoice/subscription once owner billing module exists.

    class Meta:
        db_table = 'billing_adjustment_logs'
        ordering = ['-applied_at']

    def __str__(self):
        return f'{self.branch_id} {self.reason} {self.delta_monthly_amount}'
