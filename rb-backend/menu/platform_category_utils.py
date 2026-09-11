from __future__ import annotations

from django.db import transaction

from menu.models import MenuCategory, MenuItem
from rb.models import FoodCategory


def _merge_platform_menu_category_duplicates(
    keeper: MenuCategory,
    duplicates: list[MenuCategory],
) -> None:
    if not duplicates:
        return
    duplicate_ids = [category.pk for category in duplicates]
    MenuItem.objects.filter(category_id__in=duplicate_ids).update(category=keeper)
    MenuCategory.objects.filter(pk__in=duplicate_ids).delete()


def dedupe_branch_food_category(branch_id: int, food_category_id: int) -> MenuCategory | None:
    categories = list(
        MenuCategory.objects.filter(
            branch_id=branch_id,
            food_category_id=food_category_id,
        ).order_by('id')
    )
    if not categories:
        return None
    keeper, *duplicates = categories
    _merge_platform_menu_category_duplicates(keeper, duplicates)
    return keeper


@transaction.atomic
def ensure_default_platform_categories_for_branch(branch) -> int:
    """
    Ensure every enabled platform FoodCategory has a branch MenuCategory row.
    New rows are active by default; existing rows (including owner-disabled) are left unchanged.
    """
    existing_food_category_ids = set(
        MenuCategory.objects.filter(
            branch=branch,
            food_category_id__isnull=False,
        ).values_list('food_category_id', flat=True)
    )
    created = 0
    for food_category in FoodCategory.objects.filter(is_disabled=False).order_by('name', 'id'):
        if food_category.id in existing_food_category_ids:
            continue
        MenuCategory.objects.create(
            branch=branch,
            food_category=food_category,
            name=food_category.name,
            is_active=True,
        )
        created += 1
    return created


@transaction.atomic
def get_or_create_platform_menu_category(
    *,
    branch,
    food_category,
    is_active: bool,
) -> tuple[MenuCategory, bool]:
    menu_category = dedupe_branch_food_category(branch.id, food_category.id)
    if menu_category is None:
        menu_category = MenuCategory.objects.create(
            branch=branch,
            food_category=food_category,
            name=food_category.name,
            is_active=is_active,
        )
        return menu_category, True

    menu_category.is_active = is_active
    menu_category.name = food_category.name
    menu_category.save(update_fields=['is_active', 'name', 'slug', 'updated_at'])
    return menu_category, False
