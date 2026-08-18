"""Single source of truth for GST tax cascade resolution and CGST/SGST/IGST split."""

from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Any

from rb.tax_models import PlatformTaxSetting, TaxCategory, TaxCategoryVersion

ZERO = Decimal('0.00')


@dataclass(frozen=True)
class TaxRateSplit:
    tax_category: TaxCategory
    tax_version: TaxCategoryVersion
    cgst_percent: Decimal
    sgst_percent: Decimal
    igst_percent: Decimal
    cess_percent: Decimal
    is_inter_state: bool


def get_platform_default_tax_category() -> TaxCategory | None:
    setting = (
        PlatformTaxSetting.objects.select_related('default_tax_category')
        .filter(pk=1)
        .first()
    )
    if setting and setting.default_tax_category_id:
        cat = setting.default_tax_category
        if cat.is_active:
            return cat
    return None


def resolve_category_default_tax(category: Any) -> TaxCategory | None:
    """Resolve tax from a FoodCategory, MenuCategory, or category name string."""
    if category is None:
        return None

    if hasattr(category, 'default_tax_category_id'):
        tax_id = getattr(category, 'default_tax_category_id', None)
        if tax_id:
            cached = getattr(category, 'default_tax_category', None)
            if cached is not None and cached.id == tax_id:
                return cached
            return TaxCategory.objects.filter(pk=tax_id, is_active=True).first()

    food_category = getattr(category, 'food_category', None)
    if food_category is None and getattr(category, 'food_category_id', None):
        from rb.models import FoodCategory

        food_category = (
            FoodCategory.objects.filter(pk=category.food_category_id)
            .select_related('default_tax_category')
            .first()
        )
    if food_category is not None:
        if food_category.default_tax_category_id:
            cached = getattr(food_category, 'default_tax_category', None)
            if cached is not None and cached.id == food_category.default_tax_category_id:
                return cached
            return TaxCategory.objects.filter(
                pk=food_category.default_tax_category_id,
                is_active=True,
            ).first()

    if isinstance(category, str) and category.strip():
        from rb.models import FoodCategory

        food_category = (
            FoodCategory.objects.filter(name__iexact=category.strip())
            .select_related('default_tax_category')
            .first()
        )
        if food_category and food_category.default_tax_category_id:
            cached = getattr(food_category, 'default_tax_category', None)
            if cached is not None:
                return cached
            return TaxCategory.objects.filter(
                pk=food_category.default_tax_category_id,
                is_active=True,
            ).first()

    return None


def get_effective_tax(
    item: Any,
    *,
    variant: Any = None,
    include_platform_default: bool = False,
) -> TaxCategory | None:
    """Item override → category override → optional platform default."""
    if variant is not None and getattr(variant, 'tax_category_id', None):
        cached = getattr(variant, 'tax_category', None)
        if cached is not None and cached.id == variant.tax_category_id:
            return cached
        return TaxCategory.objects.filter(pk=variant.tax_category_id, is_active=True).first()

    if getattr(item, 'tax_category_id', None):
        cached = getattr(item, 'tax_category', None)
        if cached is not None and cached.id == item.tax_category_id:
            return cached
        return TaxCategory.objects.filter(pk=item.tax_category_id, is_active=True).first()

    category = getattr(item, 'category', None)
    category_tax = resolve_category_default_tax(category)
    if category_tax is not None:
        return category_tax

    if include_platform_default:
        return get_platform_default_tax_category()
    return None


def split_tax(
    tax_category: TaxCategory | int,
    supplier_state: str | None,
    customer_state: str | None,
    *,
    as_of=None,
) -> TaxRateSplit:
    """Return applicable rate percents: CGST+SGST when states match, else IGST."""
    from rb.tax_engine import MissingTaxCategoryError, get_active_tax_version, is_inter_state, q2

    category_id = tax_category.id if isinstance(tax_category, TaxCategory) else int(tax_category)
    category = (
        tax_category
        if isinstance(tax_category, TaxCategory)
        else TaxCategory.objects.filter(pk=category_id).first()
    )
    if category is None:
        raise MissingTaxCategoryError(f'Tax category id={category_id} not found.')

    version = get_active_tax_version(category_id, as_of=as_of)
    if version is None:
        raise MissingTaxCategoryError(
            f'No active tax rate for "{category.name}" (tax category id={category_id}).'
        )

    inter = is_inter_state(supplier_state, customer_state)
    cgst_p = q2(version.cgst_percent)
    sgst_p = q2(version.sgst_percent)
    igst_p = q2(version.igst_percent)
    cess_p = q2(version.cess_percent)

    if inter:
        return TaxRateSplit(
            tax_category=category,
            tax_version=version,
            cgst_percent=ZERO,
            sgst_percent=ZERO,
            igst_percent=igst_p,
            cess_percent=cess_p,
            is_inter_state=True,
        )

    return TaxRateSplit(
        tax_category=category,
        tax_version=version,
        cgst_percent=cgst_p,
        sgst_percent=sgst_p,
        igst_percent=ZERO,
        cess_percent=cess_p,
        is_inter_state=False,
    )
