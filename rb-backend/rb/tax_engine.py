"""Shared GST tax engine for customer, POS, and kiosk checkouts.

All order channels MUST call compute_order_tax() — never reimplement rates.

Dual GSTIN: restaurant-liable lines (food, beverage, delivery, packaging) vs
platform-liable lines (platform/convenience fee). Filing totals must stay split.

Discount funding: only restaurant-funded discounts reduce taxable value;
platform-funded discounts reduce what the customer pays but not GST base.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime
from decimal import Decimal, ROUND_HALF_UP
from typing import Any, Literal

from django.core.exceptions import ValidationError
from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from rb.tax_models import (
    BranchInvoiceSequence,
    CancelledInvoiceNumber,
    TaxCategory,
    TaxCategoryVersion,
)

TWOPLACES = Decimal('0.01')
ZERO = Decimal('0.00')

LiableEntity = Literal['restaurant', 'platform']
DiscountFundedBy = Literal['restaurant', 'platform', 'mixed', '']


def q2(value: Decimal | int | float | str) -> Decimal:
    return Decimal(str(value)).quantize(TWOPLACES, rounding=ROUND_HALF_UP)


def indian_financial_year(when: datetime | None = None) -> str:
    """Return FY label like '2025-26' for an Indian financial year (Apr–Mar)."""
    when = when or timezone.now()
    year = when.year
    if when.month < 4:
        start = year - 1
    else:
        start = year
    return f'{start}-{str(start + 1)[-2:]}'


def normalize_state(value: str | None) -> str:
    return (value or '').strip().lower()


def is_inter_state(supplier_state: str | None, customer_state: str | None) -> bool:
    """IGST when both states are known and differ; otherwise assume intra-state (CGST+SGST)."""
    a = normalize_state(supplier_state)
    b = normalize_state(customer_state)
    if not a or not b:
        return False
    return a != b


def get_platform_gstin() -> str:
    from rb.platform_models import PlatformSettings

    return (PlatformSettings.get_solo().platform_gstin or '').strip()


def get_platform_state() -> str:
    from rb.platform_models import PlatformSettings

    return (PlatformSettings.get_solo().platform_state or '').strip()


@dataclass
class TaxableLineInput:
    """One taxable line (menu item or fee)."""

    key: str
    description: str
    tax_category_id: int | None
    amount: Decimal  # pre-discount line amount
    quantity: int = 1
    menu_item_id: int | None = None
    is_fee: bool = False
    fee_type: str | None = None  # 'delivery' | 'packaging' | 'platform'
    liable_entity: LiableEntity = 'restaurant'


@dataclass
class TaxLineResult:
    key: str
    description: str
    tax_category_id: int
    tax_category_name: str
    hsn_sac_code: str
    tax_version_id: int
    quantity: int
    gross_amount: Decimal
    # Undiscounted base for GST (equals gross_amount for items; fees have no item discount)
    undiscounted_taxable_value: Decimal
    restaurant_discount_share: Decimal
    platform_discount_share: Decimal
    discount_share: Decimal  # total customer discount on this line
    discount_funded_by: DiscountFundedBy
    taxable_value: Decimal  # after restaurant-funded discount only
    cgst_percent: Decimal
    sgst_percent: Decimal
    igst_percent: Decimal
    cess_percent: Decimal
    cgst_amount: Decimal
    sgst_amount: Decimal
    igst_amount: Decimal
    cess_amount: Decimal
    tax_amount: Decimal
    is_inter_state: bool
    liable_entity: LiableEntity = 'restaurant'
    gstin: str = ''
    is_fee: bool = False
    fee_type: str | None = None


@dataclass
class EntityTaxTotals:
    """GST totals for one liable GSTIN — never merge across entities for filing."""

    taxable_value: Decimal = ZERO
    cgst_amount: Decimal = ZERO
    sgst_amount: Decimal = ZERO
    igst_amount: Decimal = ZERO
    cess_amount: Decimal = ZERO
    tax_amount: Decimal = ZERO
    gstin: str = ''
    is_inter_state: bool = False


@dataclass
class OrderTaxResult:
    lines: list[TaxLineResult]
    subtotal: Decimal
    discount_amount: Decimal  # total customer payment reduction (both funding sources)
    restaurant_funded_discount: Decimal
    platform_funded_discount: Decimal
    # Customer payment convenience: restaurant_tax + platform_tax (NOT for GST filing)
    taxable_value: Decimal
    cgst_amount: Decimal
    sgst_amount: Decimal
    igst_amount: Decimal
    cess_amount: Decimal  # total cess across both entities (included in tax_amount / grand total)
    tax_amount: Decimal
    delivery_fee: Decimal
    packaging_fee: Decimal
    platform_fee: Decimal
    total_amount: Decimal
    is_inter_state: bool  # restaurant-side inter-state flag
    is_platform_inter_state: bool
    restaurant: EntityTaxTotals
    platform: EntityTaxTotals
    as_of: datetime
    errors: list[str] = field(default_factory=list)


class MissingTaxCategoryError(ValidationError):
    """Raised when a line has no resolvable active tax version — checkout must fail."""


def get_active_tax_version(
    tax_category_id: int,
    as_of: datetime | None = None,
) -> TaxCategoryVersion | None:
    """Return the rate version covering ``as_of``, or None if none / category inactive.

    Inactive ``TaxCategory`` rows fail closed (same as a missing version) so
    admin deactivation actually stops checkout from using that category.
    """
    as_of = as_of or timezone.now()
    if not tax_category_id:
        return None
    return (
        TaxCategoryVersion.objects.filter(
            tax_category_id=tax_category_id,
            tax_category__is_active=True,
            effective_from__lte=as_of,
        )
        .filter(Q(effective_to__isnull=True) | Q(effective_to__gt=as_of))
        .order_by('-effective_from')
        .select_related('tax_category')
        .first()
    )


def resolve_item_tax_category_id(*, menu_item, variant=None) -> int | None:
    """Resolve tax for checkout: item → category override (no platform default)."""
    from rb.tax_resolution import get_effective_tax

    tax_category = get_effective_tax(menu_item, variant=variant, include_platform_default=False)
    return tax_category.id if tax_category else None


def _system_category_id(applies_to: str) -> int | None:
    cat = TaxCategory.objects.filter(applies_to=applies_to, is_active=True).order_by('id').first()
    return cat.id if cat else None


def _sum_entity(lines: list[TaxLineResult], entity: LiableEntity, gstin: str) -> EntityTaxTotals:
    subset = [line for line in lines if line.liable_entity == entity]
    return EntityTaxTotals(
        taxable_value=q2(sum((r.taxable_value for r in subset), ZERO)),
        cgst_amount=q2(sum((r.cgst_amount for r in subset), ZERO)),
        sgst_amount=q2(sum((r.sgst_amount for r in subset), ZERO)),
        igst_amount=q2(sum((r.igst_amount for r in subset), ZERO)),
        cess_amount=q2(sum((r.cess_amount for r in subset), ZERO)),
        tax_amount=q2(sum((r.tax_amount for r in subset), ZERO)),
        gstin=gstin,
        is_inter_state=any(r.is_inter_state for r in subset),
    )


def _prorate_discount(item_lines: list[TaxableLineInput], discount: Decimal) -> dict[str, Decimal]:
    """Prorate a discount pool across item lines by gross amount.

    Two explicit passes: (1) sum cart gross, (2) allocate shares.
    Lines are sorted by key so remainder assignment is order-independent.
    """
    shares: dict[str, Decimal] = {line.key: ZERO for line in item_lines}
    discount = q2(max(discount, ZERO))
    if discount <= ZERO or not item_lines:
        return shares
    # Stable order — identical shares regardless of input array order
    ordered = sorted(item_lines, key=lambda line: line.key)
    item_subtotal = q2(sum((line.amount for line in ordered), ZERO))
    if item_subtotal <= ZERO:
        return shares
    remaining = discount
    for index, line in enumerate(ordered):
        if index == len(ordered) - 1:
            share = remaining
        else:
            share = q2(discount * (line.amount / item_subtotal))
            remaining = q2(remaining - share)
        if share > line.amount:
            share = line.amount
            # Do not reclaim into remaining — keeps math simple; last line absorbs
        shares[line.key] = share
    return shares


def _funded_by_label(rest_share: Decimal, plat_share: Decimal) -> DiscountFundedBy:
    if rest_share > ZERO and plat_share > ZERO:
        return 'mixed'
    if rest_share > ZERO:
        return 'restaurant'
    if plat_share > ZERO:
        return 'platform'
    return ''


def compute_order_tax(
    *,
    lines: list[TaxableLineInput],
    discount_amount: Decimal = ZERO,
    restaurant_funded_discount: Decimal | None = None,
    platform_funded_discount: Decimal | None = None,
    discount_funded_by: DiscountFundedBy | None = None,
    delivery_fee: Decimal = ZERO,
    packaging_fee: Decimal = ZERO,
    platform_fee: Decimal = ZERO,
    branch_state: str | None = None,
    customer_state: str | None = None,
    restaurant_gstin: str | None = None,
    platform_gstin: str | None = None,
    platform_state: str | None = None,
    as_of: datetime | None = None,
    delivery_tax_category_id: int | None = None,
    packaging_tax_category_id: int | None = None,
    platform_tax_category_id: int | None = None,
) -> OrderTaxResult:
    """
    Compute GST for an order.

    - Restaurant-funded discount is prorated across item lines BEFORE tax (reduces taxable value).
    - Platform-funded discount reduces customer payment only — taxable value stays full price.
    - Per-line 2-decimal rounding for CGST/SGST/IGST and Compensation Cess.
    - Delivery / packaging / platform fees are each their own taxable lines.
    - Restaurant interstate = branch_state vs customer_state.
    - Platform interstate = platform_state vs customer_state (independent).
    - Missing tax category / active version → MissingTaxCategoryError (never silent 0%).
    """
    as_of = as_of or timezone.now()
    legacy_discount = q2(max(Decimal(str(discount_amount)), ZERO))

    if restaurant_funded_discount is None and platform_funded_discount is None:
        if (discount_funded_by or 'restaurant') == 'platform':
            restaurant_funded_discount = ZERO
            platform_funded_discount = legacy_discount
        else:
            restaurant_funded_discount = legacy_discount
            platform_funded_discount = ZERO
    else:
        restaurant_funded_discount = q2(max(Decimal(str(restaurant_funded_discount or 0)), ZERO))
        platform_funded_discount = q2(max(Decimal(str(platform_funded_discount or 0)), ZERO))

    total_customer_discount = q2(restaurant_funded_discount + platform_funded_discount)
    delivery_fee = q2(max(Decimal(str(delivery_fee)), ZERO))
    packaging_fee = q2(max(Decimal(str(packaging_fee)), ZERO))
    platform_fee = q2(max(Decimal(str(platform_fee)), ZERO))

    rest_gstin = (restaurant_gstin or '').strip()
    plat_gstin = (platform_gstin if platform_gstin is not None else get_platform_gstin()).strip()
    # Independent place-of-supply for platform fee — never fall back to restaurant state.
    plat_state = (
        platform_state if platform_state is not None else get_platform_state()
    )

    is_restaurant_interstate = is_inter_state(branch_state, customer_state)
    is_platform_interstate = is_inter_state(plat_state, customer_state)

    working: list[TaxableLineInput] = [
        TaxableLineInput(
            key=line.key,
            description=line.description,
            tax_category_id=line.tax_category_id,
            amount=q2(line.amount),
            quantity=line.quantity,
            menu_item_id=line.menu_item_id,
            is_fee=line.is_fee,
            fee_type=line.fee_type,
            liable_entity=line.liable_entity or 'restaurant',
        )
        for line in lines
        if q2(line.amount) > ZERO
    ]

    if delivery_fee > ZERO:
        cat_id = delivery_tax_category_id or _system_category_id(TaxCategory.AppliesTo.DELIVERY)
        working.append(
            TaxableLineInput(
                key='fee:delivery',
                description='Delivery fee',
                tax_category_id=cat_id,
                amount=delivery_fee,
                quantity=1,
                is_fee=True,
                fee_type='delivery',
                liable_entity='restaurant',
            )
        )
    if packaging_fee > ZERO:
        cat_id = packaging_tax_category_id or _system_category_id(TaxCategory.AppliesTo.PACKAGING)
        working.append(
            TaxableLineInput(
                key='fee:packaging',
                description='Packaging fee',
                tax_category_id=cat_id,
                amount=packaging_fee,
                quantity=1,
                is_fee=True,
                fee_type='packaging',
                liable_entity='restaurant',
            )
        )
    if platform_fee > ZERO:
        cat_id = platform_tax_category_id or _system_category_id(TaxCategory.AppliesTo.PLATFORM)
        working.append(
            TaxableLineInput(
                key='fee:platform',
                description='Platform fee',
                tax_category_id=cat_id,
                amount=platform_fee,
                quantity=1,
                is_fee=True,
                fee_type='platform',
                liable_entity='platform',
            )
        )

    item_lines = [line for line in working if not line.is_fee]
    item_subtotal = q2(sum((line.amount for line in item_lines), ZERO))
    restaurant_shares = _prorate_discount(item_lines, restaurant_funded_discount)
    platform_shares = _prorate_discount(item_lines, platform_funded_discount)

    results: list[TaxLineResult] = []
    for line in working:
        if not line.tax_category_id:
            raise MissingTaxCategoryError(
                f'No tax category assigned for "{line.description}". '
                'Checkout cannot proceed until platform tax mapping is fixed.'
            )
        version = get_active_tax_version(line.tax_category_id, as_of=as_of)
        if version is None:
            raise MissingTaxCategoryError(
                f'No active tax rate for "{line.description}" '
                f'(tax category id={line.tax_category_id}) at order time. '
                'Checkout cannot proceed.'
            )

        from rb.tax_resolution import split_tax

        supplier_state = plat_state if line.liable_entity == 'platform' else branch_state
        rate_split = split_tax(
            version.tax_category,
            supplier_state,
            customer_state,
            as_of=as_of,
        )

        rest_disc = restaurant_shares.get(line.key, ZERO) if not line.is_fee else ZERO
        plat_disc = platform_shares.get(line.key, ZERO) if not line.is_fee else ZERO
        # Cap platform share so combined discounts never exceed line amount for payment math
        max_plat = q2(line.amount - rest_disc)
        if plat_disc > max_plat:
            plat_disc = max_plat if max_plat > ZERO else ZERO

        undiscounted = line.amount
        # Only seller (restaurant) discount reduces GST taxable value
        taxable = q2(line.amount - rest_disc)
        if taxable < ZERO:
            taxable = ZERO

        cgst_p = rate_split.cgst_percent
        sgst_p = rate_split.sgst_percent
        igst_p = rate_split.igst_percent
        cess_p = rate_split.cess_percent
        inter = rate_split.is_inter_state

        if inter:
            cgst_amt = ZERO
            sgst_amt = ZERO
            igst_amt = q2(taxable * igst_p / Decimal('100'))
        else:
            cgst_amt = q2(taxable * cgst_p / Decimal('100'))
            sgst_amt = q2(taxable * sgst_p / Decimal('100'))
            igst_amt = ZERO
        # Compensation cess applies on taxable value regardless of CGST+SGST vs IGST
        cess_amt = q2(taxable * cess_p / Decimal('100'))
        tax_amt = q2(cgst_amt + sgst_amt + igst_amt + cess_amt)

        cat = version.tax_category
        entity: LiableEntity = 'platform' if line.liable_entity == 'platform' else 'restaurant'
        results.append(
            TaxLineResult(
                key=line.key,
                description=line.description,
                tax_category_id=cat.id,
                tax_category_name=cat.name,
                hsn_sac_code=cat.hsn_sac_code or '',
                tax_version_id=rate_split.tax_version.id,
                quantity=line.quantity,
                gross_amount=line.amount,
                undiscounted_taxable_value=undiscounted,
                restaurant_discount_share=rest_disc,
                platform_discount_share=plat_disc,
                discount_share=q2(rest_disc + plat_disc),
                discount_funded_by=_funded_by_label(rest_disc, plat_disc),
                taxable_value=taxable,
                cgst_percent=cgst_p,
                sgst_percent=sgst_p,
                igst_percent=igst_p,
                cess_percent=cess_p,
                cgst_amount=cgst_amt,
                sgst_amount=sgst_amt,
                igst_amount=igst_amt,
                cess_amount=cess_amt,
                tax_amount=tax_amt,
                is_inter_state=inter,
                liable_entity=entity,
                gstin=plat_gstin if entity == 'platform' else rest_gstin,
                is_fee=line.is_fee,
                fee_type=line.fee_type,
            )
        )

    restaurant_totals = _sum_entity(results, 'restaurant', rest_gstin)
    platform_totals = _sum_entity(results, 'platform', plat_gstin)

    tax_total = q2(restaurant_totals.tax_amount + platform_totals.tax_amount)
    cess_total = q2(restaurant_totals.cess_amount + platform_totals.cess_amount)
    taxable_total = q2(restaurant_totals.taxable_value + platform_totals.taxable_value)
    fee_gross = q2(delivery_fee + packaging_fee + platform_fee)
    # Customer pays: full subtotal − both discount pools + fees + tax (incl. cess)
    total = q2(item_subtotal - total_customer_discount + fee_gross + tax_total)
    if total < ZERO:
        total = ZERO

    return OrderTaxResult(
        lines=results,
        subtotal=item_subtotal,
        discount_amount=total_customer_discount,
        restaurant_funded_discount=restaurant_funded_discount,
        platform_funded_discount=platform_funded_discount,
        taxable_value=taxable_total,
        cgst_amount=q2(restaurant_totals.cgst_amount + platform_totals.cgst_amount),
        sgst_amount=q2(restaurant_totals.sgst_amount + platform_totals.sgst_amount),
        igst_amount=q2(restaurant_totals.igst_amount + platform_totals.igst_amount),
        cess_amount=cess_total,
        tax_amount=tax_total,
        delivery_fee=delivery_fee,
        packaging_fee=packaging_fee,
        platform_fee=platform_fee,
        total_amount=total,
        is_inter_state=is_restaurant_interstate,
        is_platform_inter_state=is_platform_interstate,
        restaurant=restaurant_totals,
        platform=platform_totals,
        as_of=as_of,
    )


def mark_tax_versions_used(version_ids: list[int], when: datetime | None = None) -> None:
    """Stamp first_used_at on tax versions (blocks in-place rate edits).

    When called inside an outer ``atomic()`` (e.g. order create), the UPDATE is
    deferred with ``on_commit`` so concurrent checkouts do not deadlock holding
    order-row locks while updating the same TaxCategoryVersion. Standalone
    calls still run immediately, with a short deadlock retry.
    """
    from django.db import OperationalError

    when = when or timezone.now()
    ids = sorted({int(v) for v in version_ids if v})
    if not ids:
        return

    def _stamp() -> None:
        for attempt in range(8):
            try:
                TaxCategoryVersion.objects.filter(
                    id__in=ids, first_used_at__isnull=True
                ).update(first_used_at=when)
                return
            except OperationalError:
                if attempt == 7:
                    raise

    if transaction.get_connection().in_atomic_block:
        transaction.on_commit(_stamp)
    else:
        _stamp()


def _ensure_branch_invoice_sequence_exists(branch, financial_year: str) -> None:
    """Create the per-branch/FY invoice sequence row if missing (MySQL-safe)."""
    if BranchInvoiceSequence.objects.filter(
        branch=branch, financial_year=financial_year
    ).exists():
        return

    from django.db import connection

    # INSERT IGNORE: concurrent cold-start must not raise IntegrityError inside
    # an outer atomic() (MySQL marks the parent transaction broken).
    with connection.cursor() as cursor:
        cursor.execute(
            """
            INSERT IGNORE INTO branch_invoice_sequences
                (branch_id, financial_year, last_sequence)
            VALUES (%s, %s, %s)
            """,
            [branch.pk, financial_year, 0],
        )


def allocate_next_invoice_number(branch, when: datetime | None = None) -> str:
    """Atomically allocate the next sequential invoice number for the branch FY.

    Uses SELECT … FOR UPDATE so concurrent checkouts cannot collide.
    Cold-start uses INSERT IGNORE (same class of fix as kitchen TKW numbers).
    Retries on deadlock / missing-row races under concurrent load.
    """
    from django.db import OperationalError

    when = when or timezone.now()
    fy = indian_financial_year(when)
    for attempt in range(12):
        _ensure_branch_invoice_sequence_exists(branch, fy)
        try:
            with transaction.atomic():
                seq = (
                    BranchInvoiceSequence.objects.select_for_update()
                    .get(branch=branch, financial_year=fy)
                )
                seq.last_sequence += 1
                seq.save(update_fields=['last_sequence'])
                code = getattr(branch, 'code', None) or f'B{branch.id}'
                return f'{code}/{fy}/{seq.last_sequence:06d}'
        except BranchInvoiceSequence.DoesNotExist:
            if attempt == 11:
                raise RuntimeError('Unable to bootstrap invoice number sequence')
            continue
        except OperationalError:
            # Deadlock / lock wait — safe to retry when this is the outermost
            # atomic work; callers that wrap us in a larger atomic may still
            # need to retry the whole unit of work after MySQL aborts it.
            if attempt == 11:
                raise
            continue
    raise RuntimeError('Unable to allocate invoice number')


def log_cancelled_invoice_number(
    *,
    branch,
    invoice_number: str,
    order=None,
    reason: str = '',
    when: datetime | None = None,
) -> None:
    when = when or timezone.now()
    CancelledInvoiceNumber.objects.get_or_create(
        branch=branch,
        invoice_number=invoice_number,
        defaults={
            'financial_year': indian_financial_year(when),
            'order': order,
            'reason': reason[:255],
        },
    )


def reverse_snapshotted_tax(order_item_snapshots: list[dict[str, Any]]) -> dict[str, Decimal]:
    """Sum tax fields from original snapshots for refunds — never recompute rates.

    Includes cess_amount so Compensation Cess is reversed exactly as charged.
    """
    totals = {
        'cgst_amount': ZERO,
        'sgst_amount': ZERO,
        'igst_amount': ZERO,
        'cess_amount': ZERO,
        'tax_amount': ZERO,
        'taxable_value': ZERO,
    }
    for snap in order_item_snapshots:
        for key in totals:
            totals[key] = q2(totals[key] + q2(snap.get(key) or 0))
    return totals
