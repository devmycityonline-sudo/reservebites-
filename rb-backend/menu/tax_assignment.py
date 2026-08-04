"""Resolve platform-managed tax categories for menu items.

Keep create / CSV import / category-move remapping on one path so assignment
cannot drift between channels.
"""

from __future__ import annotations


def resolve_default_tax_category_id(menu_category) -> int | None:
    """Inherit tax from MenuCategory → FoodCategory.default_tax_category.

    Falls back to the first active food TaxCategory (same as manual create).
    Returns None only when no mapping and no food tax seed exist.
    """
    if menu_category is None:
        return None

    fc = getattr(menu_category, 'food_category', None)
    if fc is None and getattr(menu_category, 'food_category_id', None):
        from rb.models import FoodCategory

        fc = FoodCategory.objects.filter(pk=menu_category.food_category_id).first()
    if fc and fc.default_tax_category_id:
        return fc.default_tax_category_id

    from rb.tax_models import TaxCategory

    fallback = (
        TaxCategory.objects.filter(applies_to='food', is_active=True).order_by('id').first()
    )
    return fallback.id if fallback else None
