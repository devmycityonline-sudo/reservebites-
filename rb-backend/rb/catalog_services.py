"""Catalog helpers shared by category admin APIs."""

from __future__ import annotations

from rb.models import FoodCategory


def get_food_category_usage(food_category: FoodCategory) -> dict:
    """Summarize branch menu usage for a platform FoodCategory."""
    from django.db.models import Count

    from menu.models import MenuCategory, MenuItem
    from rb.order_models import OrderItem

    menu_categories = (
        MenuCategory.objects.filter(food_category_id=food_category.id)
        .select_related('branch', 'branch__restaurant')
        .order_by('branch__name', 'name')
    )
    menu_category_ids = [mc.id for mc in menu_categories]

    active_menu_items = 0
    menu_item_ids: list[int] = []
    blocking_links: list[dict] = []
    if menu_category_ids:
        item_qs = MenuItem.objects.filter(category_id__in=menu_category_ids)
        active_menu_items = item_qs.filter(is_active=True).count()
        menu_item_ids = list(item_qs.values_list('id', flat=True))
        active_counts: dict[int, int] = {}
        for row in (
            item_qs.filter(is_active=True)
            .values('category_id')
            .annotate(count=Count('id'))
        ):
            active_counts[row['category_id']] = row['count']

        for mc in menu_categories:
            link_active_items = active_counts.get(mc.id, 0)
            blocking_links.append(
                {
                    'menu_category_id': mc.id,
                    'branch_id': mc.branch_id,
                    'branch_name': mc.branch.name,
                    'restaurant_name': mc.branch.restaurant.name,
                    'active_menu_items': link_active_items,
                    'can_unlink': link_active_items == 0,
                }
            )

    branches: list[str] = []
    seen: set[str] = set()
    for mc in menu_categories:
        label = (mc.branch.name or f'Branch {mc.branch_id}').strip()
        if label not in seen:
            seen.add(label)
            branches.append(label)

    order_items = (
        OrderItem.objects.filter(menu_item_id__in=menu_item_ids).count()
        if menu_item_ids
        else 0
    )

    menu_category_count = len(menu_category_ids)
    return {
        'menu_categories': menu_category_count,
        'active_menu_items': active_menu_items,
        'branches': branches,
        'blocking_links': blocking_links,
        'order_items': order_items,
        'can_delete': menu_category_count == 0,
    }
