"""Shared customer-facing category discovery filters (browse page + home marquee)."""

from __future__ import annotations

from django.db.models import Exists, OuterRef, Q

from menu.models import MenuCategory, MenuItem
from menu.sellability import menu_item_orderable_pricing_q


def active_public_menu_category_q(*, prefix: str = '') -> Q:
    """Enabled branch menu category, not admin-disabled; platform category must be enabled."""
    field = f'{prefix}__' if prefix else ''
    return Q(**{f'{field}is_active': True, f'{field}is_disabled_by_admin': False}) & (
        Q(**{f'{field}food_category__isnull': True})
        | Q(**{f'{field}food_category__is_disabled': False})
    )


def public_orderable_branch_q(*, prefix: str = 'branch') -> Q:
    """Approved, active branch eligible for customer discovery."""
    return Q(
        **{
            f'{prefix}__is_active': True,
            f'{prefix}__restaurant__is_active': True,
            f'{prefix}__restaurant__approval_status': 'approved',
        }
    )


def sellable_menu_item_q(*, prefix: str = '') -> Q:
    """Menu item is active, available, and has a valid price for its item type."""
    field = f'{prefix}__' if prefix else ''
    availability = Q(**{f'{field}is_active': True, f'{field}is_available': True})
    return availability & menu_item_orderable_pricing_q(prefix=prefix)


def sellable_items_exist_for_menu_category() -> Exists:
    """Exists: the MenuCategory row (OuterRef pk / branch_id) has sellable items."""
    return Exists(
        MenuItem.objects.filter(
            category_id=OuterRef('pk'),
            branch_id=OuterRef('branch_id'),
        ).filter(sellable_menu_item_q())
    )


def menu_categories_with_sellable_items(**filters):
    """MenuCategory rows that are publicly enabled and contain sellable items."""
    return (
        MenuCategory.objects.filter(active_public_menu_category_q(), **filters)
        .annotate(has_sellable_items=sellable_items_exist_for_menu_category())
        .filter(has_sellable_items=True)
    )


def filter_branches_by_menu_category(qs, category: str):
    """Branches with an enabled category matching the name and at least one sellable item."""
    cleaned = (category or '').strip()
    if not cleaned:
        return qs

    matching_categories = menu_categories_with_sellable_items(
        branch_id=OuterRef('pk'),
    ).filter(Q(food_category__name__iexact=cleaned) | Q(name__iexact=cleaned))

    return qs.filter(Exists(matching_categories)).distinct()


def food_categories_with_platform_sellable_items_q(*, city: str | None = None) -> Q:
    """FoodCategory has at least one public branch MenuCategory with sellable items."""
    sellable_categories = menu_categories_with_sellable_items(
        food_category_id=OuterRef('pk'),
    ).filter(public_orderable_branch_q(prefix='branch'))
    if city:
        sellable_categories = sellable_categories.filter(
            Q(branch__city__icontains=city)
            | Q(branch__restaurant__city__icontains=city)
            | Q(branch__restaurant__locality__icontains=city)
        )
    return Q(Exists(sellable_categories))


def marquee_restaurant_count_filter(*, city: str | None = None) -> Q:
    """Count filter: restaurants with sellable inventory in a platform category."""
    category_filter = (
        active_public_menu_category_q(prefix='branch_menu_categories')
        & public_orderable_branch_q(prefix='branch_menu_categories__branch')
        & sellable_menu_item_q(prefix='branch_menu_categories__items')
    )
    if city:
        category_filter &= (
            Q(branch_menu_categories__branch__city__icontains=city)
            | Q(branch_menu_categories__branch__restaurant__city__icontains=city)
            | Q(branch_menu_categories__branch__restaurant__locality__icontains=city)
        )
    return category_filter
