#!/usr/bin/env python
"""Migrate branch-17 Pizaa menu data onto the canonical Pizza platform category.

Background
----------
- FoodCategory id=1 "Pizaa" (typo) vs id=4 "Pizza" (canonical)
- MenuCategory id=6 (branch 17) → FoodCategory 1, 12 MenuItems, 10 OrderItem snapshots
- MenuCategory id=9 (branch 17) → FoodCategory 4, currently empty

Why NOT repoint MenuCategory 6's food_category FK to 4?
-------------------------------------------------------
menu_categories has UNIQUE (branch_id, food_category_id). Branch 17 already has
MenuCategory 9 linked to FoodCategory 4. Repointing mc6 without removing mc9
raises IntegrityError.

Recommended approach (preserves order history)
------------------------------------------------
Move the 12 MenuItems from MenuCategory 6 → 9 (menu_item PKs unchanged).
OrderItem rows keep the same menu_item_id FK and their frozen menu_item_name /
unit_price snapshots — no OrderItem updates required.

Then delete the empty MenuCategory 6. FoodCategory "Pizaa" (id=1) can be removed
in a follow-up once nothing references it.

Alternative (not default): delete empty MenuCategory 9, repoint mc6.food_category
to 4 and let MenuCategory.save() rename slug to pizza. Also preserves order
history (MenuItem PKs unchanged) but keeps items under menu_category_id=6.

Usage
-----
  python scripts/migrate_pizaa_to_pizza.py              # dry-run (default)
  python scripts/migrate_pizaa_to_pizza.py --confirm    # apply changes
"""
from __future__ import annotations

import argparse
import os
import sys

import django

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'rb_backend.settings')
django.setup()

from django.db import transaction

from menu.models import MenuCategory, MenuItem
from rb.models import FoodCategory
from rb.order_models import OrderItem

BRANCH_ID = 17
PIZAA_FOOD_CATEGORY_ID = 1
PIZZA_FOOD_CATEGORY_ID = 4
SOURCE_MENU_CATEGORY_ID = 6
TARGET_MENU_CATEGORY_ID = 9


def _validate_preconditions() -> tuple[MenuCategory, MenuCategory, FoodCategory, FoodCategory]:
    pizaa_fc = FoodCategory.objects.filter(pk=PIZAA_FOOD_CATEGORY_ID).first()
    pizza_fc = FoodCategory.objects.filter(pk=PIZZA_FOOD_CATEGORY_ID).first()
    if not pizaa_fc or pizaa_fc.name != 'Pizaa':
        raise SystemExit(f'Expected FoodCategory {PIZAA_FOOD_CATEGORY_ID} "Pizaa", got {pizaa_fc!r}')
    if not pizza_fc or pizza_fc.name != 'Pizza':
        raise SystemExit(f'Expected FoodCategory {PIZZA_FOOD_CATEGORY_ID} "Pizza", got {pizza_fc!r}')

    source_mc = MenuCategory.objects.select_related('food_category').get(pk=SOURCE_MENU_CATEGORY_ID)
    target_mc = MenuCategory.objects.select_related('food_category').get(pk=TARGET_MENU_CATEGORY_ID)

    if source_mc.branch_id != BRANCH_ID or source_mc.food_category_id != PIZAA_FOOD_CATEGORY_ID:
        raise SystemExit(
            f'MenuCategory {SOURCE_MENU_CATEGORY_ID} expected branch={BRANCH_ID} food_category={PIZAA_FOOD_CATEGORY_ID}; '
            f'got branch={source_mc.branch_id} food_category={source_mc.food_category_id}'
        )
    if target_mc.branch_id != BRANCH_ID or target_mc.food_category_id != PIZZA_FOOD_CATEGORY_ID:
        raise SystemExit(
            f'MenuCategory {TARGET_MENU_CATEGORY_ID} expected branch={BRANCH_ID} food_category={PIZZA_FOOD_CATEGORY_ID}; '
            f'got branch={target_mc.branch_id} food_category={target_mc.food_category_id}'
        )

    target_count = MenuItem.objects.filter(category_id=TARGET_MENU_CATEGORY_ID).count()
    if target_count:
        raise SystemExit(
            f'Target MenuCategory {TARGET_MENU_CATEGORY_ID} must be empty before merge; found {target_count} item(s).'
        )

    # Slug uniqueness on (branch, slug) — fail early if any source slug exists on another branch item.
    source_slugs = set(
        MenuItem.objects.filter(category_id=SOURCE_MENU_CATEGORY_ID).values_list('slug', flat=True)
    )
    conflicts = MenuItem.objects.filter(branch_id=BRANCH_ID, slug__in=source_slugs).exclude(
        category_id=SOURCE_MENU_CATEGORY_ID
    )
    if conflicts.exists():
        rows = list(conflicts.values('id', 'name', 'slug', 'category_id'))
        raise SystemExit(f'Slug conflicts would block migration: {rows}')

    return source_mc, target_mc, pizaa_fc, pizza_fc


def _report_plan(source_mc: MenuCategory, target_mc: MenuCategory) -> None:
    items = list(
        MenuItem.objects.filter(category_id=SOURCE_MENU_CATEGORY_ID)
        .order_by('name')
        .values('id', 'name', 'slug', 'base_price', 'discount_percent')
    )
    mi_ids = [row['id'] for row in items]
    order_count = OrderItem.objects.filter(menu_item_id__in=mi_ids).count()

    print('=== Dry-run plan: migrate Pizaa → Pizza (branch 17) ===')
    print(f'Source MenuCategory: id={source_mc.id} name={source_mc.name!r} slug={source_mc.slug}')
    print(f'Target MenuCategory: id={target_mc.id} name={target_mc.name!r} slug={target_mc.slug}')
    print(f'MenuItems to move: {len(items)}')
    for row in items:
        print(
            f"  - id={row['id']} {row['name']!r} slug={row['slug']} "
            f"base_price={row['base_price']} discount={row['discount_percent']}%"
        )
    print(f'OrderItem snapshots referencing these menu_item ids: {order_count} (unchanged after migration)')
    print()
    print('ORM operations (--confirm):')
    print('  1. MenuItem.objects.filter(category_id=6).update(category_id=9)')
    print('  2. MenuCategory.objects.filter(pk=6).delete()  # empty after step 1')
    print('  (Optional follow-up: FoodCategory.objects.filter(pk=1).delete() when no refs remain)')
    print()
    print('Equivalent SQL:')
    print('  UPDATE menu_items SET category_id = 9 WHERE category_id = 6;')
    print('  DELETE FROM menu_categories WHERE id = 6;')
    print()
    print('Order history: OrderItem.menu_item_id stays the same MenuItem PK;')
    print('menu_item_name / unit_price / tax snapshots are frozen on OrderItem — no updates needed.')


@transaction.atomic
def _apply_migration(source_mc: MenuCategory, target_mc: MenuCategory) -> None:
    updated = MenuItem.objects.filter(category_id=source_mc.id).update(category_id=target_mc.id)
    remaining = MenuItem.objects.filter(category_id=source_mc.id).count()
    if remaining:
        raise RuntimeError(f'Expected 0 items on source category after update; {remaining} remain')

    source_mc.delete()

    print(f'Updated {updated} MenuItem row(s): category_id {SOURCE_MENU_CATEGORY_ID} → {TARGET_MENU_CATEGORY_ID}')
    print(f'Deleted MenuCategory id={SOURCE_MENU_CATEGORY_ID}')
    print(
        'FoodCategory "Pizaa" (id=1) still exists — delete separately after verifying no MenuCategory links remain.'
    )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument(
        '--confirm',
        action='store_true',
        help='Apply migration (default is dry-run report only)',
    )
    args = parser.parse_args()

    source_mc, target_mc, *_ = _validate_preconditions()
    _report_plan(source_mc, target_mc)

    if not args.confirm:
        print('Dry-run only — re-run with --confirm to apply.')
        return

    _apply_migration(source_mc, target_mc)
    print('Migration complete.')


if __name__ == '__main__':
    main()
