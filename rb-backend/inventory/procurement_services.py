from decimal import Decimal

from django.db import transaction
from django.utils import timezone

from inventory.models import GRN, GRNLine, PurchaseOrder, PurchaseOrderLine, StockTransaction


class ProcurementError(ValueError):
    pass


def _refresh_po_status(po):
    lines = list(PurchaseOrderLine.objects.filter(purchase_order=po))
    if not lines:
        return po

    if all(line.received_qty >= line.ordered_qty for line in lines):
        po.status = PurchaseOrder.Status.RECEIVED
    elif any(line.received_qty > 0 for line in lines):
        po.status = PurchaseOrder.Status.PARTIALLY_RECEIVED
    elif po.status not in (PurchaseOrder.Status.CANCELLED, PurchaseOrder.Status.DRAFT):
        po.status = PurchaseOrder.Status.SENT

    po.updated_at = timezone.now()
    po.save(update_fields=['status', 'updated_at'])
    return po


@transaction.atomic
def send_purchase_order(*, po):
    if po.status != PurchaseOrder.Status.DRAFT:
        raise ProcurementError('Only draft purchase orders can be sent.')
    if not po.lines.exists():
        raise ProcurementError('Add at least one line before sending the purchase order.')
    po.status = PurchaseOrder.Status.SENT
    po.save(update_fields=['status', 'updated_at'])
    return po


@transaction.atomic
def cancel_purchase_order(*, po):
    if po.status == PurchaseOrder.Status.RECEIVED:
        raise ProcurementError('Received purchase orders cannot be cancelled.')
    if po.status == PurchaseOrder.Status.CANCELLED:
        raise ProcurementError('Purchase order is already cancelled.')
    po.status = PurchaseOrder.Status.CANCELLED
    po.save(update_fields=['status', 'updated_at'])
    return po


@transaction.atomic
def create_grn(*, po, received_by, lines_payload, notes=''):
    if po.status == PurchaseOrder.Status.CANCELLED:
        raise ProcurementError('Cannot receive goods for a cancelled purchase order.')
    if po.status == PurchaseOrder.Status.DRAFT:
        raise ProcurementError('Send the purchase order before recording goods receipt.')
    if po.status == PurchaseOrder.Status.RECEIVED:
        raise ProcurementError('Purchase order is already fully received.')

    po_line_map = {
        line.id: line
        for line in po.lines.select_for_update().select_related('inventory_item')
    }

    grn = GRN.objects.create(
        purchase_order=po,
        received_by=received_by,
        notes=notes or '',
    )

    for row in lines_payload:
        po_line = po_line_map.get(row['po_line_id'])
        if po_line is None:
            raise ProcurementError(f'PO line {row["po_line_id"]} is not part of this purchase order.')

        received_qty = row['received_qty']
        rejected_qty = row.get('rejected_qty') or Decimal('0')
        if received_qty < 0 or rejected_qty < 0:
            raise ProcurementError('Quantities cannot be negative.')
        if received_qty == 0 and rejected_qty == 0:
            continue

        remaining = po_line.ordered_qty - po_line.received_qty
        if received_qty > remaining:
            raise ProcurementError(
                f'Received quantity for {po_line.inventory_item.name} exceeds remaining ordered quantity.'
            )

        GRNLine.objects.create(
            grn=grn,
            po_line=po_line,
            received_qty=received_qty,
            rejected_qty=rejected_qty,
            rejection_reason=row.get('rejection_reason', ''),
        )

        if received_qty > 0:
            po_line.received_qty += received_qty
            po_line.save(update_fields=['received_qty'])
            StockTransaction.objects.create(
                inventory_item=po_line.inventory_item,
                branch=po.branch,
                transaction_type=StockTransaction.Type.IN,
                quantity=received_qty,
                reference_grn=grn,
                supplier_name=po.vendor.name,
                notes=f'grn_po_{po.pk}',
                created_by=received_by,
            )

    if not grn.lines.exists():
        grn.delete()
        raise ProcurementError('Enter received or rejected quantity for at least one line.')

    _refresh_po_status(po)
    return grn


def build_po_variance_report(*, restaurant, branch=None):
    qs = PurchaseOrder.objects.filter(restaurant=restaurant).prefetch_related(
        'lines__inventory_item',
        'lines__grn_lines',
        'vendor',
        'branch',
    )
    if branch is not None:
        qs = qs.filter(branch=branch)

    rows = []
    for po in qs.order_by('-created_at'):
        line_rows = []
        for line in po.lines.all():
            grn_received = sum(gl.received_qty for gl in line.grn_lines.all())
            grn_rejected = sum(gl.rejected_qty for gl in line.grn_lines.all())
            line_rows.append(
                {
                    'po_line_id': line.id,
                    'inventory_item_id': line.inventory_item_id,
                    'inventory_item_name': line.inventory_item.name,
                    'ordered_qty': line.ordered_qty,
                    'received_qty': line.received_qty,
                    'grn_received_qty': grn_received,
                    'grn_rejected_qty': grn_rejected,
                    'pending_qty': max(line.ordered_qty - line.received_qty, Decimal('0')),
                }
            )
        rows.append(
            {
                'purchase_order_id': po.id,
                'vendor_name': po.vendor.name,
                'branch_id': po.branch_id,
                'branch_name': po.branch.name,
                'status': po.status,
                'expected_delivery_date': po.expected_delivery_date,
                'created_at': po.created_at,
                'lines': line_rows,
            }
        )
    return rows
