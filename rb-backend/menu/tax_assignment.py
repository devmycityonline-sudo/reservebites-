"""Resolve platform-managed tax categories for menu items.

Keep create / CSV import / category-move remapping on one path so assignment
cannot drift between channels.
"""

from __future__ import annotations

from rb.tax_resolution import get_platform_default_tax_category, resolve_category_default_tax


def resolve_default_tax_category_id(menu_category) -> int | None:
    """Inherit tax from MenuCategory → FoodCategory → platform default."""
    category_tax = resolve_category_default_tax(menu_category)
    if category_tax:
        return category_tax.id

    platform_tax = get_platform_default_tax_category()
    return platform_tax.id if platform_tax else None
