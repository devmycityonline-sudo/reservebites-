from decimal import Decimal

from django.db import transaction
from django.utils import timezone

from inventory.models import (
    BranchStock,
    InventoryItem,
    LowStockAlert,
    StockTransaction,
    StockTransfer,
    StockTransferItem,
)


class InsufficientStockError(Exception):
    """Raised when stock cannot cover a deduction and allow_negative is off."""

    def __init__(self, message, *, menu_item_name=None, inventory_item_name=None):
        super().__init__(message)
        self.menu_item_name = menu_item_name
        self.inventory_item_name = inventory_item_name


class TransferError(Exception):
    def __init__(self, message, status_code=400):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


def get_or_create_branch_stock(branch_id, inventory_item_id) -> BranchStock:
    stock, _ = BranchStock.objects.get_or_create(
        branch_id=branch_id,
        inventory_item_id=inventory_item_id,
        defaults={'current_qty': Decimal('0')},
    )
    return stock


def ensure_branch_stocks_for_item(inventory_item) -> None:
    from rb.models import Branch

    branches = Branch.objects.filter(restaurant_id=inventory_item.restaurant_id, is_active=True)
    existing = set(
        BranchStock.objects.filter(inventory_item=inventory_item).values_list('branch_id', flat=True)
    )
    to_create = [
        BranchStock(branch=branch, inventory_item=inventory_item, current_qty=Decimal('0'))
        for branch in branches
        if branch.id not in existing
    ]
    if to_create:
        BranchStock.objects.bulk_create(to_create)


def check_and_create_low_stock_alert(branch_stock: BranchStock) -> None:
    """After branch stock changes: create unresolved alert when low, resolve when above reorder."""
    inventory_item = branch_stock.inventory_item
    if branch_stock.current_qty <= inventory_item.reorder_qty:
        LowStockAlert.objects.get_or_create(
            inventory_item=inventory_item,
            restaurant_id=inventory_item.restaurant_id,
            branch_id=branch_stock.branch_id,
            is_resolved=False,
            defaults={
                'restaurant_id': inventory_item.restaurant_id,
                'branch_id': branch_stock.branch_id,
            },
        )
    else:
        LowStockAlert.objects.filter(
            inventory_item=inventory_item,
            branch_id=branch_stock.branch_id,
            is_resolved=False,
        ).delete()


def _user_can_manage_transfer_branch(user, restaurant_id, branch_id, *, as_source=False):
    from inventory.permissions import user_is_manager_for_restaurant, user_owns_restaurant

    if user_owns_restaurant(user, restaurant_id):
        return True
    if user_is_manager_for_restaurant(user, restaurant_id):
        from inventory.permissions import get_active_staff

        staff = get_active_staff(user, restaurant_id)
        if staff is None:
            return False
        if staff.branch_id is None:
            return True
        return staff.branch_id == branch_id
    return False


@transaction.atomic
def create_stock_transfer(*, restaurant, source_branch, destination_branch, lines, requested_by, notes=''):
    if source_branch.id == destination_branch.id:
        raise TransferError('Source and destination branches must differ.')
    if source_branch.restaurant_id != restaurant.id or destination_branch.restaurant_id != restaurant.id:
        raise TransferError('Branches must belong to the restaurant.')

    transfer = StockTransfer.objects.create(
        restaurant=restaurant,
        source_branch=source_branch,
        destination_branch=destination_branch,
        requested_by=requested_by,
        notes=notes or '',
    )
    for line in lines:
        inventory_item = line['inventory_item']
        if inventory_item.restaurant_id != restaurant.id:
            raise TransferError('All items must belong to this restaurant.')
        StockTransferItem.objects.create(
            transfer=transfer,
            inventory_item=inventory_item,
            quantity_requested=line['quantity_requested'],
        )
    return transfer


@transaction.atomic
def approve_stock_transfer(transfer, user):
    transfer = StockTransfer.objects.select_for_update().get(pk=transfer.pk)
    if transfer.status != StockTransfer.Status.REQUESTED:
        raise TransferError('Only requested transfers can be approved.')
    if not _user_can_manage_transfer_branch(
        user, transfer.restaurant_id, transfer.source_branch_id, as_source=True
    ):
        raise TransferError('You cannot approve transfers from this source branch.', 403)

    transfer.status = StockTransfer.Status.APPROVED
    transfer.approved_by = user
    transfer.approved_at = timezone.now()
    transfer.save(update_fields=['status', 'approved_by', 'approved_at'])
    return transfer


@transaction.atomic
def reject_stock_transfer(transfer, user):
    transfer = StockTransfer.objects.select_for_update().get(pk=transfer.pk)
    if transfer.status != StockTransfer.Status.REQUESTED:
        raise TransferError('Only requested transfers can be rejected.')
    if not _user_can_manage_transfer_branch(
        user, transfer.restaurant_id, transfer.source_branch_id, as_source=True
    ):
        raise TransferError('You cannot reject transfers from this source branch.', 403)

    transfer.status = StockTransfer.Status.REJECTED
    transfer.approved_by = user
    transfer.approved_at = timezone.now()
    transfer.save(update_fields=['status', 'approved_by', 'approved_at'])
    return transfer


@transaction.atomic
def cancel_stock_transfer(transfer, user):
    transfer = (
        StockTransfer.objects.select_for_update()
        .prefetch_related('lines__inventory_item')
        .get(pk=transfer.pk)
    )
    if transfer.status in (StockTransfer.Status.REQUESTED, StockTransfer.Status.APPROVED):
        if transfer.requested_by_id != user.id and not _user_can_manage_transfer_branch(
            user, transfer.restaurant_id, transfer.destination_branch_id
        ):
            raise TransferError('You cannot cancel this transfer.', 403)
        transfer.status = StockTransfer.Status.CANCELLED
        transfer.save(update_fields=['status'])
        return transfer

    if transfer.status == StockTransfer.Status.IN_TRANSIT:
        # Recall: restore source for quantities already TRANSFER_OUT.
        if not _user_can_manage_transfer_branch(
            user, transfer.restaurant_id, transfer.source_branch_id, as_source=True
        ) and transfer.requested_by_id != user.id:
            raise TransferError('You cannot cancel this in-transit transfer.', 403)

        for line in transfer.lines.all():
            qty_sent = line.quantity_sent
            if qty_sent is None or qty_sent <= 0:
                continue
            get_or_create_branch_stock(transfer.source_branch_id, line.inventory_item_id)
            BranchStock.objects.select_for_update().filter(
                branch_id=transfer.source_branch_id,
                inventory_item_id=line.inventory_item_id,
            ).first()
            StockTransaction.objects.create(
                inventory_item=line.inventory_item,
                branch_id=transfer.source_branch_id,
                transaction_type=StockTransaction.Type.TRANSFER_IN,
                quantity=qty_sent,
                reference_transfer=transfer,
                notes=f'Transfer #{transfer.pk} recall/cancel — returned to source',
                created_by=user,
            )
            line.quantity_sent = None
            line.save(update_fields=['quantity_sent'])

        transfer.status = StockTransfer.Status.CANCELLED
        transfer.save(update_fields=['status'])
        return transfer

    raise TransferError('Only requested, approved, or in-transit transfers can be cancelled.')


@transaction.atomic
def send_stock_transfer(transfer, user, line_quantities: dict[int, Decimal]):
    """
    Mark transfer in transit and deduct source branch stock.
    line_quantities maps StockTransferItem.id -> quantity_sent (may be partial).
    """
    transfer = (
        StockTransfer.objects.select_for_update()
        .prefetch_related('lines__inventory_item')
        .get(pk=transfer.pk)
    )
    if transfer.status != StockTransfer.Status.APPROVED:
        raise TransferError('Only approved transfers can be dispatched.')
    if not _user_can_manage_transfer_branch(
        user, transfer.restaurant_id, transfer.source_branch_id, as_source=True
    ):
        raise TransferError('You cannot dispatch from this source branch.', 403)

    for line in transfer.lines.all():
        qty_sent = line_quantities.get(line.id)
        if qty_sent is None:
            raise TransferError(f'quantity_sent required for line {line.id}.')
        if qty_sent <= 0:
            raise TransferError('quantity_sent must be positive.')
        if qty_sent > line.quantity_requested:
            raise TransferError('quantity_sent cannot exceed quantity_requested.')

        inventory_item = line.inventory_item
        branch_stock = (
            BranchStock.objects.select_for_update()
            .filter(branch_id=transfer.source_branch_id, inventory_item_id=inventory_item.id)
            .first()
        )
        if branch_stock is None:
            branch_stock = get_or_create_branch_stock(transfer.source_branch_id, inventory_item.id)
            branch_stock = BranchStock.objects.select_for_update().get(pk=branch_stock.pk)

        if not inventory_item.allow_negative and branch_stock.current_qty < qty_sent:
            raise InsufficientStockError(
                f'Insufficient stock at source for {inventory_item.name}.',
                inventory_item_name=inventory_item.name,
            )

        StockTransaction.objects.create(
            inventory_item=inventory_item,
            branch_id=transfer.source_branch_id,
            transaction_type=StockTransaction.Type.TRANSFER_OUT,
            quantity=qty_sent,
            reference_transfer=transfer,
            notes=f'Transfer #{transfer.pk} dispatch to {transfer.destination_branch.name}',
            created_by=user,
        )
        line.quantity_sent = qty_sent
        line.save(update_fields=['quantity_sent'])

    transfer.status = StockTransfer.Status.IN_TRANSIT
    transfer.sent_at = timezone.now()
    transfer.save(update_fields=['status', 'sent_at'])
    return transfer


@transaction.atomic
def receive_stock_transfer(transfer, user, line_quantities: dict[int, Decimal]):
    """
    Confirm receipt at destination and add stock via TRANSFER_IN ledger entries.
    Shortfalls (sent − received) are returned to source via TRANSFER_IN so units
    do not vanish. Residual (requested − sent) is opened as a new approved transfer.
    """
    transfer = (
        StockTransfer.objects.select_for_update()
        .prefetch_related('lines__inventory_item')
        .select_related('source_branch', 'destination_branch')
        .get(pk=transfer.pk)
    )
    if transfer.status != StockTransfer.Status.IN_TRANSIT:
        raise TransferError('Only in-transit transfers can be received.')
    if not _user_can_manage_transfer_branch(
        user, transfer.restaurant_id, transfer.destination_branch_id
    ):
        raise TransferError('You cannot receive transfers at this destination branch.', 403)

    residual_lines = []

    for line in transfer.lines.all():
        qty_received = line_quantities.get(line.id)
        if qty_received is None:
            raise TransferError(f'quantity_received required for line {line.id}.')
        if qty_received < 0:
            raise TransferError('quantity_received cannot be negative.')
        if line.quantity_sent is not None and qty_received > line.quantity_sent:
            raise TransferError('quantity_received cannot exceed quantity_sent.')

        inventory_item = line.inventory_item
        dest_stock = get_or_create_branch_stock(transfer.destination_branch_id, inventory_item.id)
        BranchStock.objects.select_for_update().get(pk=dest_stock.pk)

        variance_note = ''
        if line.quantity_sent is not None and qty_received != line.quantity_sent:
            variance_note = (
                f' (variance: sent {line.quantity_sent}, received {qty_received})'
            )

        if qty_received > 0:
            StockTransaction.objects.create(
                inventory_item=inventory_item,
                branch_id=transfer.destination_branch_id,
                transaction_type=StockTransaction.Type.TRANSFER_IN,
                quantity=qty_received,
                reference_transfer=transfer,
                notes=(
                    f'Transfer #{transfer.pk} receipt from '
                    f'{transfer.source_branch.name}{variance_note}'
                ),
                created_by=user,
            )

        # Undelivered portion: return to source so ledger stays balanced.
        if line.quantity_sent is not None and qty_received < line.quantity_sent:
            shortfall = line.quantity_sent - qty_received
            get_or_create_branch_stock(transfer.source_branch_id, inventory_item.id)
            BranchStock.objects.select_for_update().filter(
                branch_id=transfer.source_branch_id,
                inventory_item_id=inventory_item.id,
            ).first()
            StockTransaction.objects.create(
                inventory_item=inventory_item,
                branch_id=transfer.source_branch_id,
                transaction_type=StockTransaction.Type.TRANSFER_IN,
                quantity=shortfall,
                reference_transfer=transfer,
                notes=(
                    f'Transfer #{transfer.pk} short receive — returned to source '
                    f'(sent {line.quantity_sent}, received {qty_received})'
                ),
                created_by=user,
            )

        line.quantity_received = qty_received
        line.save(update_fields=['quantity_received'])

        qty_sent = line.quantity_sent or Decimal('0')
        residual = line.quantity_requested - qty_sent
        if residual > 0:
            residual_lines.append(
                {'inventory_item': inventory_item, 'quantity_requested': residual}
            )

    transfer.status = StockTransfer.Status.RECEIVED
    transfer.received_by = user
    transfer.received_at = timezone.now()
    transfer.save(update_fields=['status', 'received_by', 'received_at'])

    if residual_lines:
        residual = create_stock_transfer(
            restaurant=transfer.restaurant,
            source_branch=transfer.source_branch,
            destination_branch=transfer.destination_branch,
            lines=residual_lines,
            requested_by=transfer.requested_by,
            notes=f'Residual from transfer #{transfer.pk} (partial dispatch)',
        )
        residual.status = StockTransfer.Status.APPROVED
        residual.approved_by = user
        residual.approved_at = timezone.now()
        residual.save(update_fields=['status', 'approved_by', 'approved_at'])

    return transfer

