from decimal import Decimal

from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from inventory.models import BranchStock, InventoryItem, StockAudit, StockAuditLine, StockTransaction


class AuditError(ValueError):
    pass


def _active_items_for_branch(branch):
    return InventoryItem.objects.filter(
        restaurant_id=branch.restaurant_id,
        is_active=True,
    ).order_by('name')


@transaction.atomic
def start_stock_audit(*, branch, initiated_by):
    existing = StockAudit.objects.filter(
        branch=branch,
        status__in=(StockAudit.Status.DRAFT, StockAudit.Status.IN_PROGRESS),
    ).exists()
    if existing:
        raise AuditError('An open stock audit already exists for this branch.')

    audit = StockAudit.objects.create(
        restaurant=branch.restaurant,
        branch=branch,
        initiated_by=initiated_by,
        status=StockAudit.Status.IN_PROGRESS,
    )

    stocks = {
        row.inventory_item_id: row
        for row in BranchStock.objects.filter(branch=branch).select_related('inventory_item')
    }
    lines = []
    for item in _active_items_for_branch(branch):
        stock = stocks.get(item.id)
        system_qty = stock.current_qty if stock else Decimal('0')
        lines.append(
            StockAuditLine(
                audit=audit,
                inventory_item=item,
                system_qty=system_qty,
            )
        )
    StockAuditLine.objects.bulk_create(lines)
    return audit


@transaction.atomic
def update_audit_line_counts(*, audit, lines_payload):
    if audit.status == StockAudit.Status.COMPLETED:
        raise AuditError('Completed audits cannot be edited.')

    line_map = {
        line.inventory_item_id: line
        for line in audit.lines.select_for_update().select_related('inventory_item')
    }
    updated = []
    for row in lines_payload:
        item_id = row['inventory_item_id']
        line = line_map.get(item_id)
        if line is None:
            raise AuditError(f'Inventory item {item_id} is not part of this audit.')
        line.counted_qty = row['counted_qty']
        line.notes = row.get('notes', '')
        line.save(update_fields=['counted_qty', 'notes'])
        updated.append(line)
    return updated


@transaction.atomic
def complete_stock_audit(*, audit, completed_by):
    if audit.status == StockAudit.Status.COMPLETED:
        raise AuditError('This audit is already completed.')

    lines = list(audit.lines.select_for_update().select_related('inventory_item'))
    missing = [line for line in lines if line.counted_qty is None]
    if missing:
        raise AuditError('Enter counted quantity for every item before completing the audit.')

    for line in lines:
        variance = line.counted_qty - line.system_qty
        if variance == 0:
            continue
        StockTransaction.objects.create(
            inventory_item=line.inventory_item,
            branch=audit.branch,
            transaction_type=StockTransaction.Type.ADJUST,
            quantity=variance,
            reference_audit=audit,
            notes='stock_audit_variance',
            created_by=completed_by,
        )

    audit.status = StockAudit.Status.COMPLETED
    audit.completed_at = timezone.now()
    audit.save(update_fields=['status', 'completed_at'])
    return audit
