from decimal import Decimal

from django.db import transaction

from inventory.models import LowStockAlert, MenuItemIngredient, StockTransaction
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


@transaction.atomic
def deduct_stock_for_order(order):
    """
    Deduct ingredients when order is confirmed or preparing.
    Skips if OUT transaction already exists for this order + inventory item.
    """
    if order.status not in (Order.Status.CONFIRMED, Order.Status.PREPARING):
        return

    order_items = (
        OrderItem.objects.filter(order=order, menu_item_id__isnull=False)
        .select_related('menu_item')
    )

    for order_item in order_items:
        ingredients = MenuItemIngredient.objects.filter(
            menu_item_id=order_item.menu_item_id,
        ).select_related('inventory_item')

        for ingredient in ingredients:
            inventory_item = ingredient.inventory_item
            if inventory_item.restaurant_id != order.restaurant_id:
                continue

            already_deducted = StockTransaction.objects.filter(
                inventory_item=inventory_item,
                transaction_type=StockTransaction.Type.OUT,
                reference_order=order,
            ).exists()
            if already_deducted:
                continue

            qty = ingredient.quantity_used * Decimal(order_item.quantity)
            if qty <= 0:
                continue

            StockTransaction.objects.create(
                inventory_item=inventory_item,
                transaction_type=StockTransaction.Type.OUT,
                quantity=qty,
                reference_order=order,
                notes=f'Auto-deducted for order {order.order_number}',
                created_by_id=order.user_id,
            )
