from decimal import Decimal

from django.db import transaction
from django.utils import timezone

from inventory.services import (
    order_has_stock_been_deducted,
    restock_order_item_ingredients,
)
from menu.combo_services import format_components_snapshot_sub_lines
from rb.order_models import Bill, Order, OrderAmendment, OrderItem, OrderItemAmendment
from rb.pos_services import build_pos_line_items
from rb.takeaway_services import log_order_status_change

AMENDABLE_ORDER_STATUSES = {
    Order.Status.PENDING,
    Order.Status.ACCEPTED,
    Order.Status.CONFIRMED,
    Order.Status.PREPARING,
    Order.Status.READY,
    Order.Status.READY_FOR_PICKUP,
}

REGRESS_ON_AMEND_STATUSES = {
    Order.Status.READY,
    Order.Status.READY_FOR_PICKUP,
}


def _quantize(value: Decimal) -> Decimal:
    return value.quantize(Decimal('0.01'))


def _active_items(order: Order):
    return OrderItem.objects.filter(
        order_id=order.pk,
        item_status=OrderItem.ItemStatus.ACTIVE,
    )


def _recalculate_order_totals(order: Order) -> Order:
    """Re-run shared GST engine on active lines (rates as of now — pre-kitchen amend)."""
    from rb.tax_services import compute_and_apply_order_tax
    from rb.takeaway_services import apply_line_tax_snapshots

    items = list(_active_items(order).select_related('menu_item', 'variant'))
    line_dicts = [
        {
            'menu_item': i.menu_item,
            'variant': i.variant,
            'menu_item_name': i.menu_item_name,
            'item_total': i.item_total,
            'quantity': i.quantity,
        }
        for i in items
    ]
    tax_result = compute_and_apply_order_tax(
        order=order,
        line_dicts=line_dicts,
        discount_amount=order.discount_amount or Decimal('0'),
        delivery_fee=order.delivery_fee or Decimal('0'),
        packaging_fee=getattr(order, 'packaging_fee', None) or Decimal('0'),
        platform_fee=order.platform_fee or Decimal('0'),
        assign_invoice=False,
    )
    apply_line_tax_snapshots(items, tax_result)
    order.version += 1
    order.save()
    return order


def _void_unpaid_bill(order: Order) -> bool:
    bill = Bill.objects.filter(order_id=order.pk, status=Bill.Status.UNPAID).first()
    if not bill:
        return False
    bill.status = Bill.Status.VOIDED
    bill.save(update_fields=['status', 'updated_at'])
    return True


def _format_kot_line(item: OrderItem, quantity: int) -> dict:
    unit_total = item.unit_price + (item.addons_total or Decimal('0'))
    line_total = _quantize(unit_total * Decimal(quantity))
    payload = {
        'menu_item_name': item.menu_item_name,
        'variant_name': item.variant_name or '',
        'quantity': quantity,
        'unit_price': str(item.unit_price),
        'addons_total': str(item.addons_total or Decimal('0')),
        'item_total': str(line_total),
        'selected_addons': item.addons_snapshot or [],
        'special_instructions': item.special_instructions or '',
    }
    sub_lines = format_components_snapshot_sub_lines(item.components_snapshot)
    if sub_lines:
        payload['is_combo'] = True
        payload['component_sub_lines'] = sub_lines
    return payload


def amend_pos_order(
    *,
    order: Order,
    user,
    add_items: list | None = None,
    remove_items: list | None = None,
    note: str = '',
):
    add_items = add_items or []
    remove_items = remove_items or []

    if not add_items and not remove_items:
        raise ValueError('At least one add or remove item is required.')

    if order.status == Order.Status.CANCELLED:
        raise ValueError('Cannot amend a cancelled order.')
    if order.payment_status == Order.PaymentStatus.PAID:
        raise ValueError('Cannot amend a billed or paid order')

    bill = Bill.objects.filter(order_id=order.pk).exclude(
        status__in={Bill.Status.VOIDED, Bill.Status.CANCELLED},
    ).first()
    if bill and bill.status == Bill.Status.PAID:
        raise ValueError('Cannot amend a billed or paid order')

    if order.status not in AMENDABLE_ORDER_STATUSES:
        raise ValueError(f'Cannot amend order with status: {order.status}')

    kot_added: list[dict] = []
    kot_removed: list[dict] = []
    status_regressed_from: str | None = None
    new_order_items: list[OrderItem] = []

    with transaction.atomic():
        order = Order.objects.select_for_update().select_related('branch').get(pk=order.pk)

        if add_items:
            line_items = build_pos_line_items(order.branch_id, add_items)
            for line in line_items:
                item = OrderItem.objects.create(
                    order=order,
                    menu_item=line['menu_item'],
                    variant=line['variant'],
                    menu_item_name=line['menu_item_name'],
                    variant_name=line['variant_name'],
                    quantity=line['quantity'],
                    unit_price=line['unit_price'],
                    addons_snapshot=line['addons_snapshot'],
                    addons_total=line['addons_total'],
                    components_snapshot=line.get('components_snapshot'),
                    item_total=line['item_total'],
                    special_instructions=line.get('special_instructions', ''),
                )
                kot_added.append(_format_kot_line(item, item.quantity))
                new_order_items.append(item)

            if order.status in REGRESS_ON_AMEND_STATUSES:
                status_regressed_from = order.status
                old_status = order.status
                order.status = Order.Status.PREPARING
                order.save(update_fields=['status', 'updated_at'])
                log_order_status_change(
                    order,
                    old_status,
                    Order.Status.PREPARING,
                    changed_by=user,
                )

        for row in remove_items:
            order_item_id = row['order_item_id']
            qty_remove = int(row['quantity'])
            if qty_remove <= 0:
                raise ValueError('Remove quantity must be positive.')

            item = OrderItem.objects.select_for_update().filter(
                pk=order_item_id,
                order_id=order.pk,
                item_status=OrderItem.ItemStatus.ACTIVE,
            ).first()
            if item is None:
                raise ValueError(f'Order item {order_item_id} not found on this order.')
            if qty_remove > item.quantity:
                raise ValueError(
                    f'Cannot remove {qty_remove} of {item.menu_item_name} — only {item.quantity} on order.',
                )

            if order_has_stock_been_deducted(order) or order.status in (
                Order.Status.ACCEPTED,
                Order.Status.CONFIRMED,
                Order.Status.PREPARING,
            ):
                restock_order_item_ingredients(
                    order=order,
                    order_item=item,
                    quantity_removed=qty_remove,
                    created_by_id=user.id,
                )

            if qty_remove >= item.quantity:
                item.item_status = OrderItem.ItemStatus.CANCELLED
                item.removed_at = timezone.now()
                item.save(update_fields=['item_status', 'removed_at'])
                kot_removed.append(_format_kot_line(item, qty_remove))
            else:
                unit_total = item.unit_price + (item.addons_total or Decimal('0'))
                item.quantity -= qty_remove
                item.item_total = _quantize(unit_total * item.quantity)
                item.save(update_fields=['quantity', 'item_total'])
                kot_removed.append(_format_kot_line(item, qty_remove))

        amend_number = OrderAmendment.objects.filter(order_id=order.pk).count() + 1
        amendment = OrderAmendment.objects.create(
            order=order,
            amend_number=amend_number,
            added_items=kot_added,
            removed_items=kot_removed,
            note=(note or '').strip(),
            amended_by=user,
        )

        for row in remove_items:
            OrderItemAmendment.objects.create(
                order_item_id=row['order_item_id'],
                order_amendment=amendment,
                quantity_removed=int(row['quantity']),
            )

        bill_voided = _void_unpaid_bill(order)
        order = _recalculate_order_totals(order)

        if new_order_items:
            from inventory.services import (
                deduct_stock_for_order,
                order_eligible_for_stock_deduction,
                order_has_stock_been_deducted,
            )

            kitchen_committed = (
                order.order_source == Order.OrderSource.POS
                and order.status == Order.Status.PENDING
            )
            # Full-order netting inside deduct_stock_for_order; do not pass
            # order_items alone (avoids double-deduct after READY→PREPARING /
            # after _recalculate_order_totals → Order post_save already synced stock).
            if kitchen_committed or order_eligible_for_stock_deduction(order) or order_has_stock_been_deducted(order):
                deduct_stock_for_order(
                    order,
                    kitchen_committed=kitchen_committed,
                    created_by_id=user.id,
                )

    if add_items:
        from rb.kds_aggregation_service import assign_items_to_open_batch

        assign_items_to_open_batch(branch_id=order.branch_id, order_id=order.id)

    if add_items or status_regressed_from:
        from rb.kds_realtime import broadcast_kds_order_amended
        from rb.order_realtime import broadcast_order_status_update

        broadcast_order_status_update(
            order,
            old_status=status_regressed_from or '',
        )
        if add_items:
            broadcast_kds_order_amended(
                restaurant_id=order.restaurant_id,
                branch_id=order.branch_id,
                order_id=order.id,
                amend_number=amend_number,
            )

    order = (
        Order.objects.filter(pk=order.pk)
        .select_related('user', 'restaurant', 'branch')
        .prefetch_related('items', 'amendments', 'amendments__amended_by')
        .first()
    )

    return {
        'order': order,
        'amendment': amendment,
        'amend_kot_items': {'added': kot_added, 'removed': kot_removed},
        'bill_voided': bill_voided,
        'amend_number': amend_number,
    }
