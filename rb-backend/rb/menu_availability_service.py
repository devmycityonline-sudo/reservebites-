"""Menu item availability (86 / restock) helpers for KDS and branch realtime."""

from __future__ import annotations

from menu.models import MenuItem
from menu.serializers import MenuItemSerializer


def set_menu_item_availability(
    *,
    branch_id: int,
    menu_item_id: int,
    is_available: bool,
) -> tuple[MenuItem | None, str | None]:
    item = (
        MenuItem.objects.filter(pk=menu_item_id, branch_id=branch_id, is_active=True)
        .prefetch_related('variants', 'addon_groups__options')
        .first()
    )
    if item is None:
        return None, 'Menu item not found.'
    if item.is_available == is_available:
        return item, None
    item.is_available = is_available
    item.save(update_fields=['is_available', 'updated_at'])
    return item, None


def serialize_menu_item_availability(item: MenuItem) -> dict:
    data = MenuItemSerializer(item).data
    return {
        'id': data['id'],
        'name': data['name'],
        'is_available': data['is_available'],
        'branch': data['branch'],
        'category': data['category'],
    }


def list_unavailable_menu_items(*, branch_id: int) -> list[dict]:
    items = (
        MenuItem.objects.filter(branch_id=branch_id, is_active=True, is_available=False)
        .order_by('name')
        .prefetch_related('variants', 'addon_groups__options')
    )
    return [serialize_menu_item_availability(item) for item in items]
