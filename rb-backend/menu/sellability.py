"""Menu item sellability guards for standard vs combo pricing."""

from __future__ import annotations

from decimal import Decimal

from django.db.models import Exists, Min, OuterRef, Q

from menu.models import MenuItem, MenuItemVariant

UNPRICED_STANDARD_ITEM_MESSAGE = (
    'This item has no price set — add a base price or a size option before it can be ordered.'
)


def _active_variant_exists(*, item_pk_outer_ref: str) -> Exists:
    return Exists(
        MenuItemVariant.objects.filter(
            item_id=OuterRef(item_pk_outer_ref),
            is_active=True,
        )
    )


def menu_item_orderable_pricing_q(*, prefix: str = '') -> Q:
    """
    Standard items must have base_price > 0 or at least one active variant.
    Combo items are exempt (base_price may be 0; price comes from components).
    """
    field = f'{prefix}__' if prefix else ''
    item_pk_ref = f'{prefix}__pk' if prefix else 'pk'

    combo = Q(**{f'{field}item_type': MenuItem.ItemType.COMBO})
    standard_with_base = Q(
        **{
            f'{field}item_type': MenuItem.ItemType.STANDARD,
            f'{field}base_price__gt': 0,
        }
    )
    standard_with_variant = Q(**{f'{field}item_type': MenuItem.ItemType.STANDARD}) & _active_variant_exists(
        item_pk_outer_ref=item_pk_ref
    )
    return combo | standard_with_base | standard_with_variant


def standard_item_is_orderable(item: MenuItem) -> bool:
    if item.item_type != MenuItem.ItemType.STANDARD:
        return True
    if item.base_price > 0:
        return True
    return item.variants.filter(is_active=True).exists()


def reconcile_standard_item_sellability(item: MenuItem) -> bool:
    """
    Auto-disable availability for unpriced standard items.
    Never auto-enables. Returns True when is_available was set to False.
    """
    if item.item_type != MenuItem.ItemType.STANDARD:
        return False
    if not item.is_available:
        return False
    if standard_item_is_orderable(item):
        return False
    item.is_available = False
    item.save(update_fields=['is_available', 'updated_at'])
    return True


def cheapest_active_variant_price(menu_item: MenuItem) -> Decimal | None:
    """Lowest price among active variants, or None when none exist."""
    return menu_item.variants.filter(is_active=True).aggregate(
        min_price=Min('price'),
    )['min_price']


def get_menu_item_customer_display_price(menu_item: MenuItem) -> tuple[Decimal, bool]:
    """
    Customer-facing list/search card price.

    Returns (amount, is_from_price). Combos and fixed base prices use is_from_price=False.
    Standard items with base_price=0 use the cheapest active variant and is_from_price=True.
    """
    from menu.combo_services import get_combo_unit_price, is_combo_item

    if is_combo_item(menu_item):
        return get_combo_unit_price(menu_item), False

    if menu_item.base_price > 0:
        return menu_item.discounted_price, False

    cheapest = cheapest_active_variant_price(menu_item)
    if cheapest is not None:
        return cheapest, True

    return menu_item.discounted_price, False
