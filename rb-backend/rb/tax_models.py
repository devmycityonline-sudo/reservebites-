"""Platform GST tax categories, versioned rates, and audit log.

GUESS FLAGS (inferred from codebase, not a greenfield rename):
- Used existing `food_categories` (FoodCategory) instead of creating a new
  `platform_food_categories` table — added `default_tax_category` FK there.
- DB is MySQL (port 3306): PostgreSQL EXCLUDE constraints are unavailable;
  overlap prevention uses model validation + a MySQL BEFORE INSERT/UPDATE trigger.
- Order has `delivery_fee` + `platform_fee` but no `packaging_fee`; added
  `packaging_fee` for fee-line taxation as required.
- Restaurant GSTIN lives on Restaurant.gst_number (no branch GSTIN exists).
"""

from __future__ import annotations

from decimal import Decimal

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.utils import timezone


class TaxCategory(models.Model):
    class AppliesTo(models.TextChoices):
        FOOD = 'food', 'Food'
        BEVERAGE = 'beverage', 'Beverage'
        DELIVERY = 'delivery', 'Delivery fee'
        PACKAGING = 'packaging', 'Packaging fee'
        PLATFORM = 'platform', 'Platform / convenience fee'
        OTHER = 'other', 'Other'

    name = models.CharField(max_length=120, unique=True)
    hsn_sac_code = models.CharField(max_length=16, blank=True, default='')
    applies_to = models.CharField(
        max_length=20,
        choices=AppliesTo.choices,
        default=AppliesTo.FOOD,
    )
    is_active = models.BooleanField(default=True)
    is_system = models.BooleanField(
        default=False,
        help_text='System categories (delivery/packaging) cannot be deleted.',
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'tax_categories'
        ordering = ['name']

    def __str__(self):
        return self.name


# Food/catalog tax overrides — not delivery, packaging, or platform fee rates.
MENU_ASSIGNABLE_APPLIES_TO = (
    TaxCategory.AppliesTo.FOOD,
    TaxCategory.AppliesTo.BEVERAGE,
)


def menu_assignable_tax_category_queryset():
    return TaxCategory.objects.filter(
        is_active=True,
        applies_to__in=MENU_ASSIGNABLE_APPLIES_TO,
    )


def is_menu_assignable_tax_category(category: TaxCategory | None) -> bool:
    if category is None:
        return True
    return category.applies_to in MENU_ASSIGNABLE_APPLIES_TO


class TaxCategoryVersion(models.Model):
    tax_category = models.ForeignKey(
        TaxCategory,
        on_delete=models.CASCADE,
        related_name='versions',
    )
    cgst_percent = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal('0'))
    sgst_percent = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal('0'))
    igst_percent = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal('0'))
    cess_percent = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal('0'))
    effective_from = models.DateTimeField()
    effective_to = models.DateTimeField(
        null=True,
        blank=True,
        help_text='Null means open-ended (until replaced by a later version).',
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='tax_versions_created',
    )
    created_at = models.DateTimeField(auto_now_add=True)
    # Set when any order_item snapshots this version — blocks in-place rate edits.
    first_used_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = 'tax_category_versions'
        ordering = ['tax_category_id', '-effective_from']
        indexes = [
            models.Index(fields=['tax_category', 'effective_from']),
        ]

    def __str__(self):
        return f'{self.tax_category_id} @ {self.effective_from}'

    @property
    def is_locked(self) -> bool:
        """Cannot edit rates once effective and already used on an order."""
        if self.first_used_at is not None:
            return True
        if self.effective_from and self.effective_from <= timezone.now():
            # Still allow editing unused versions that just went live until first use,
            # but block rate changes once used. Preview/admin UI also checks this.
            return False
        return False

    @property
    def rates_locked(self) -> bool:
        return self.first_used_at is not None and self.effective_from <= timezone.now()

    def clean(self):
        super().clean()
        if self.effective_to and self.effective_from and self.effective_to <= self.effective_from:
            raise ValidationError({'effective_to': 'effective_to must be after effective_from.'})
        if not self.tax_category_id:
            return
        # Overlap check (MySQL-compatible application guard; trigger is belt-and-suspenders).
        qs = TaxCategoryVersion.objects.filter(tax_category_id=self.tax_category_id)
        if self.pk:
            qs = qs.exclude(pk=self.pk)
        start = self.effective_from
        end = self.effective_to
        for other in qs.only('id', 'effective_from', 'effective_to'):
            other_end = other.effective_to
            # Ranges [start, end) overlap if start < other_end (or other open) and other_start < end (or end open)
            starts_before_other_ends = other_end is None or start < other_end
            other_starts_before_end = end is None or other.effective_from < end
            if starts_before_other_ends and other_starts_before_end:
                raise ValidationError(
                    'Overlapping effective range with another version of this tax category.'
                )

    def save(self, *args, **kwargs):
        self.full_clean()
        return super().save(*args, **kwargs)


class TaxCategoryAuditLog(models.Model):
    class Action(models.TextChoices):
        CREATE = 'create', 'Create'
        UPDATE = 'update', 'Update'
        DEACTIVATE = 'deactivate', 'Deactivate'
        ACTIVATE = 'activate', 'Activate'
        VERSION_CREATE = 'version_create', 'Version create'
        VERSION_UPDATE = 'version_update', 'Version update'
        MAPPING_UPDATE = 'mapping_update', 'Food category mapping update'
        PLATFORM_SETTINGS_UPDATE = 'platform_settings_update', 'Platform GSTIN/state update'

    tax_category = models.ForeignKey(
        TaxCategory,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='audit_logs',
    )
    action = models.CharField(max_length=32, choices=Action.choices)
    old_value = models.JSONField(null=True, blank=True)
    new_value = models.JSONField(null=True, blank=True)
    admin = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='tax_audit_logs',
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'tax_category_audit_log'
        ordering = ['-created_at']


class BranchInvoiceSequence(models.Model):
    """Sequential GST invoice numbers per branch per Indian financial year."""

    branch = models.ForeignKey('rb.Branch', on_delete=models.CASCADE, related_name='invoice_sequences')
    financial_year = models.CharField(max_length=9)  # e.g. 2025-26
    last_sequence = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = 'branch_invoice_sequences'
        unique_together = ('branch', 'financial_year')

    def __str__(self):
        return f'{self.branch_id} {self.financial_year}: {self.last_sequence}'


class CancelledInvoiceNumber(models.Model):
    """Preserves sequential invoice numbers for cancelled/failed invoice attempts."""

    branch = models.ForeignKey('rb.Branch', on_delete=models.CASCADE, related_name='cancelled_invoice_numbers')
    financial_year = models.CharField(max_length=9)
    invoice_number = models.CharField(max_length=64)
    order = models.ForeignKey(
        'rb.Order',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='cancelled_invoice_logs',
    )
    reason = models.CharField(max_length=255, blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'cancelled_invoice_numbers'
        unique_together = ('branch', 'invoice_number')


class OrderFeeTaxLine(models.Model):
    """Snapshotted tax for fee lines (delivery / packaging / platform) — not menu OrderItems."""

    class LiableEntity(models.TextChoices):
        RESTAURANT = 'restaurant', 'Restaurant'
        PLATFORM = 'platform', 'Platform'

    order = models.ForeignKey('rb.Order', on_delete=models.CASCADE, related_name='fee_tax_lines')
    line_key = models.CharField(max_length=64)
    description = models.CharField(max_length=200)
    fee_type = models.CharField(max_length=20)  # delivery | packaging | platform
    tax_liable_entity = models.CharField(
        max_length=20,
        choices=LiableEntity.choices,
        default=LiableEntity.RESTAURANT,
    )
    gstin_snapshot = models.CharField(max_length=20, blank=True, default='')
    tax_category = models.ForeignKey(
        TaxCategory,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='fee_tax_lines',
    )
    tax_category_version = models.ForeignKey(
        TaxCategoryVersion,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='fee_tax_lines',
    )
    hsn_sac_code = models.CharField(max_length=16, blank=True, default='')
    taxable_value = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    cgst_percent = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    sgst_percent = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    igst_percent = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    cess_percent = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    cgst_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    sgst_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    igst_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    cess_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    tax_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    is_inter_state = models.BooleanField(default=False)

    class Meta:
        db_table = 'order_fee_tax_lines'
        unique_together = ('order', 'line_key')


class PlatformTaxSetting(models.Model):
    """Singleton platform default GST tax category (pk=1)."""

    default_tax_category = models.ForeignKey(
        TaxCategory,
        on_delete=models.PROTECT,
        related_name='platform_tax_settings',
        help_text='Fallback tax category when item and food-category overrides are unset.',
    )
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'platform_tax_settings'

    @classmethod
    def get_solo(cls):
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj

    def __str__(self):
        return f'Platform default tax: {self.default_tax_category_id}'
