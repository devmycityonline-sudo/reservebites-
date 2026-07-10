from django.db.models.signals import post_save
from django.dispatch import receiver

from inventory.models import BranchStock, InventoryItem, StockTransaction
from inventory.services import (
    DEDUCTION_TRIGGER_STATUSES,
    check_and_create_low_stock_alert,
    deduct_stock_for_order,
    ensure_branch_stocks_for_item,
    get_or_create_branch_stock,
    reverse_stock_for_order,
)
from rb.order_models import Order


INCREASE_TYPES = frozenset(
    {
        StockTransaction.Type.IN,
        StockTransaction.Type.REVERSAL,
        StockTransaction.Type.TRANSFER_IN,
    }
)
DECREASE_TYPES = frozenset(
    {
        StockTransaction.Type.OUT,
        StockTransaction.Type.WASTE,
        StockTransaction.Type.TRANSFER_OUT,
    }
)


@receiver(post_save, sender=InventoryItem)
def on_inventory_item_created(sender, instance, created, **kwargs):
    if created:
        ensure_branch_stocks_for_item(instance)


@receiver(post_save, sender=StockTransaction)
def on_stock_transaction_saved(sender, instance, created, **kwargs):
    if not created:
        return

    branch_stock = (
        BranchStock.objects.select_for_update()
        .filter(
            branch_id=instance.branch_id,
            inventory_item_id=instance.inventory_item_id,
        )
        .first()
    )
    if branch_stock is None:
        branch_stock = get_or_create_branch_stock(instance.branch_id, instance.inventory_item_id)
        branch_stock = BranchStock.objects.select_for_update().get(pk=branch_stock.pk)

    tx_type = instance.transaction_type
    if tx_type == StockTransaction.Type.ADJUST:
        branch_stock.current_qty += instance.quantity
    elif tx_type in INCREASE_TYPES:
        branch_stock.current_qty += instance.quantity
    elif tx_type in DECREASE_TYPES:
        branch_stock.current_qty -= abs(instance.quantity)

    branch_stock.save(update_fields=['current_qty', 'updated_at'])
    check_and_create_low_stock_alert(branch_stock)


@receiver(post_save, sender=Order)
def on_order_status_change(sender, instance, **kwargs):
    if instance.status in DEDUCTION_TRIGGER_STATUSES:
        deduct_stock_for_order(instance)
    elif instance.status in (Order.Status.CANCELLED, Order.Status.REJECTED):
        reverse_stock_for_order(instance)
