from decimal import Decimal

from django.db import transaction
from django.db.models import Sum

from inventory.models import InventoryItem, LowStockAlert, MenuItemIngredient, StockTransaction
from rb.order_models import Order, OrderItem


def check_and_create_low_stock_alert(inventory_item):
    """
    After stock changes: create unresolved alert when low, resolve when back above reorder.
    """
    if inventory_item.current_qty <= inventory_item.reorder_qty:
        LowStockAlert.objects.get_or_create(
            inventory_item=inventory_item,
            restaurant_id=inventory_item.restaurant_id,
            is_resolved=False,
            defaults={'restaurant_id': inventory_item.restaurant_id},
        )
    else:
        LowStockAlert.objects.filter(
            inventory_item=inventory_item,
            is_resolved=False,
        ).delete()


def _ingredient_demands_per_line_unit(order_item: OrderItem) -> list[tuple[int, Decimal]]:
    """Return (inventory_item_id, qty per single order-line unit) pairs."""
    merged: dict[int, Decimal] = {}

    if order_item.components_snapshot:
        for component in order_item.components_snapshot:
            menu_item_id = component.get('menu_item_id')
            if not menu_item_id:
                continue
            component_qty = int(component.get('quantity') or 1)
            ingredients = MenuItemIngredient.objects.filter(menu_item_id=menu_item_id).select_related(
                'inventory_item'
            )
            for ingredient in ingredients:
                inv_id = ingredient.inventory_item_id
                qty = ingredient.quantity_used * Decimal(component_qty)
                merged[inv_id] = merged.get(inv_id, Decimal('0')) + qty
    elif order_item.menu_item_id:
        ingredients = MenuItemIngredient.objects.filter(
            menu_item_id=order_item.menu_item_id,
        ).select_related('inventory_item')
        for ingredient in ingredients:
            merged[ingredient.inventory_item_id] = ingredient.quantity_used

    return list(merged.items())


def _net_stock_for_order_item(order_item: OrderItem, inventory_item_id: int) -> Decimal:
    """Net OUT minus IN linked to this order line and inventory item."""
    out_total = (
        StockTransaction.objects.filter(
            reference_order_item_id=order_item.pk,
            inventory_item_id=inventory_item_id,
            transaction_type=StockTransaction.Type.OUT,
        ).aggregate(total=Sum('quantity'))['total']
        or Decimal('0')
    )
    in_total = (
        StockTransaction.objects.filter(
            reference_order_item_id=order_item.pk,
            inventory_item_id=inventory_item_id,
            transaction_type=StockTransaction.Type.IN,
        ).aggregate(total=Sum('quantity'))['total']
        or Decimal('0')
    )
    return out_total - in_total


def _create_stock_movement(
    *,
    order: Order,
    order_item: OrderItem,
    inventory_item_id: int,
    transaction_type: str,
    quantity: Decimal,
    notes: str,
) -> None:
    if quantity <= 0:
        return
    StockTransaction.objects.create(
        inventory_item_id=inventory_item_id,
        transaction_type=transaction_type,
        quantity=quantity,
        reference_order=order,
        reference_order_item=order_item,
        notes=notes,
        created_by_id=order.user_id,
    )


def sync_deduction_for_order_item(order: Order, order_item: OrderItem) -> None:
    """Bring per-line stock transactions in line with the order item's current quantity.

    Assumes callers hold a row lock on the parent Order (e.g. amend_pos_order or
    order confirm). Do not invoke from background jobs or other paths without
    equivalent locking — concurrent syncs on the same line can corrupt net stock.
    """
    if order_item.item_status != OrderItem.ItemStatus.ACTIVE:
        return
    if not order_item.menu_item_id:
        return

    line_qty = int(order_item.quantity)
    if line_qty <= 0:
        return

    for inv_id, per_line_unit in _ingredient_demands_per_line_unit(order_item):
        try:
            inventory_item = InventoryItem.objects.get(pk=inv_id)
        except InventoryItem.DoesNotExist:
            continue
        if inventory_item.restaurant_id != order.restaurant_id:
            continue

        target = per_line_unit * Decimal(line_qty)
        net = _net_stock_for_order_item(order_item, inv_id)
        delta = target - net
        if delta > 0:
            _create_stock_movement(
                order=order,
                order_item=order_item,
                inventory_item_id=inv_id,
                transaction_type=StockTransaction.Type.OUT,
                quantity=delta,
                notes=f'Auto-deducted for order {order.order_number}',
            )
        elif delta < 0:
            _create_stock_movement(
                order=order,
                order_item=order_item,
                inventory_item_id=inv_id,
                transaction_type=StockTransaction.Type.IN,
                quantity=abs(delta),
                notes=f'Auto-restocked for order {order.order_number}',
            )


def restock_order_item_ingredients(
    *,
    order: Order,
    order_item: OrderItem,
    quantity_removed: int,
) -> None:
    """Reverse ingredient deduction when an order line is reduced or removed via amend."""
    if quantity_removed <= 0:
        return

    for inv_id, per_line_unit in _ingredient_demands_per_line_unit(order_item):
        try:
            inventory_item = InventoryItem.objects.get(pk=inv_id)
        except InventoryItem.DoesNotExist:
            continue
        if inventory_item.restaurant_id != order.restaurant_id:
            continue

        qty = per_line_unit * Decimal(quantity_removed)
        _create_stock_movement(
            order=order,
            order_item=order_item,
            inventory_item_id=inv_id,
            transaction_type=StockTransaction.Type.IN,
            quantity=qty,
            notes=f'Restocked from order {order.order_number} amendment',
        )


@transaction.atomic
def deduct_stock_for_order(order: Order) -> None:
    """
    Deduct ingredients when order is confirmed or preparing.
    Combo lines deduct each component's ingredients; standard lines are unchanged.
    Uses per-order-item tracking so amend-added lines are not skipped.
    """
    if order.status not in (Order.Status.CONFIRMED, Order.Status.PREPARING):
        return

    order_items = OrderItem.objects.filter(
        order=order,
        menu_item_id__isnull=False,
        item_status=OrderItem.ItemStatus.ACTIVE,
    ).select_related('menu_item')

    for order_item in order_items:
        sync_deduction_for_order_item(order, order_item)
