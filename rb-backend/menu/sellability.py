"""Menu item sellability guards for standard vs combo pricing."""

from __future__ import annotations

from django.db.models import Exists, OuterRef, Q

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
