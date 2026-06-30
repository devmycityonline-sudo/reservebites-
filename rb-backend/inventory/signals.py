from django.db.models.signals import post_save
from django.dispatch import receiver

from inventory.models import StockTransaction
from inventory.services import check_and_create_low_stock_alert, deduct_stock_for_order
from rb.order_models import Order


@receiver(post_save, sender=StockTransaction)
def on_stock_transaction_saved(sender, instance, created, **kwargs):
    if not created:
        return

    item = instance.inventory_item
    if instance.transaction_type in (StockTransaction.Type.IN,):
        item.current_qty += instance.quantity
    elif instance.transaction_type == StockTransaction.Type.ADJUST:
        item.current_qty += instance.quantity
    else:
        item.current_qty -= abs(instance.quantity)

    item.save(update_fields=['current_qty'])
    check_and_create_low_stock_alert(item)


@receiver(post_save, sender=Order)
def on_order_status_change(sender, instance, **kwargs):
    if instance.status in (Order.Status.CONFIRMED, Order.Status.PREPARING):
        deduct_stock_for_order(instance)
