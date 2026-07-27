"""Django signals for GST invoice lifecycle."""

from django.db.models.signals import pre_save
from django.dispatch import receiver

from rb.order_models import Order


@receiver(pre_save, sender=Order)
def log_cancelled_invoice_on_status_change(sender, instance: Order, **kwargs):
    """When an order with an invoice becomes cancelled, log the number (no silent gaps)."""
    if not instance.pk or not instance.invoice_number:
        return
    if instance.status != Order.Status.CANCELLED:
        return
    previous = Order.objects.filter(pk=instance.pk).only('status').first()
    if previous is None or previous.status == Order.Status.CANCELLED:
        return
    from rb.tax_engine import log_cancelled_invoice_number

    branch = instance.branch if getattr(instance, 'branch_id', None) else None
    if branch is None and previous:
        branch = Order.objects.filter(pk=instance.pk).select_related('branch').first()
        branch = branch.branch if branch else None
    if branch is None:
        return
    log_cancelled_invoice_number(
        branch=branch,
        invoice_number=instance.invoice_number,
        order=instance,
        reason=(instance.cancelled_reason or 'Order cancelled')[:255],
    )
