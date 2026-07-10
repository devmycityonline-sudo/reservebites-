from collections import defaultdict
from decimal import Decimal

from django.db import transaction
from django.db.models import Sum
from django.utils import timezone

from inventory.models import (
    BranchStock,
    InventoryItem,
    LowStockAlert,
    MenuItemIngredient,
    StockTransaction,
    StockTransfer,
    StockTransferItem,
)
from rb.order_models import Order, OrderItem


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


# Kitchen has committed to making the order (Option A — deduct at acceptance).
DEDUCTION_TRIGGER_STATUSES = frozenset(
    {
        Order.Status.ACCEPTED,
        Order.Status.CONFIRMED,
        Order.Status.PREPARING,
    }
)


def order_eligible_for_stock_deduction(order) -> bool:
    return order.status in DEDUCTION_TRIGGER_STATUSES


def order_has_stock_been_deducted(order) -> bool:
    return StockTransaction.objects.filter(
        reference_order=order,
        transaction_type=StockTransaction.Type.OUT,
    ).exists()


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


def check_menu_item_stock(menu_item, quantity: int, *, branch_id=None, restaurant_id=None) -> str | None:
    """
    Return an error message if BOM-linked ingredients are insufficient at the branch.
    Returns None when the item is unconstrained (no BOM) or stock is sufficient.
    """
    branch_id = branch_id or menu_item.branch_id
    restaurant_id = restaurant_id or menu_item.branch.restaurant_id
    ingredients = MenuItemIngredient.objects.filter(menu_item_id=menu_item.id).select_related(
        'inventory_item',
    )
    if not ingredients.exists():
        return None

    qty = Decimal(quantity)
    for ingredient in ingredients:
        inventory_item = ingredient.inventory_item
        if inventory_item.restaurant_id != restaurant_id:
            continue
        needed = ingredient.quantity_used * qty
        if needed <= 0:
            continue
        branch_stock = BranchStock.objects.filter(
            branch_id=branch_id,
            inventory_item_id=inventory_item.id,
        ).first()
        available = branch_stock.current_qty if branch_stock else Decimal('0')
        if not inventory_item.allow_negative and available < needed:
            return f'{menu_item.name} is currently unavailable.'
    return None


def validate_line_items_stock(line_items, *, restaurant_id, branch_id) -> list[dict]:
    """
    Validate stock for computed line items (each dict must include menu_item + quantity).
    Returns unavailable_items list compatible with POS/takeaway error payloads.
    """
    unavailable = []
    for line in line_items:
        menu_item = line['menu_item']
        err = check_menu_item_stock(
            menu_item,
            line['quantity'],
            branch_id=branch_id,
            restaurant_id=restaurant_id,
        )
        if err:
            unavailable.append({'menu_item_id': menu_item.id, 'message': err})
    return unavailable


def _aggregate_requirements(order_items, restaurant_id) -> dict[int, Decimal]:
    requirements: dict[int, Decimal] = defaultdict(lambda: Decimal('0'))
    menu_item_ids = {
        oi.menu_item_id for oi in order_items if oi.menu_item_id is not None
    }
    if not menu_item_ids:
        return requirements

    ingredient_map: dict[int, list] = defaultdict(list)
    for ingredient in MenuItemIngredient.objects.filter(
        menu_item_id__in=menu_item_ids,
    ).select_related('inventory_item'):
        ingredient_map[ingredient.menu_item_id].append(ingredient)

    for order_item in order_items:
        if not order_item.menu_item_id:
            continue
        for ingredient in ingredient_map.get(order_item.menu_item_id, []):
            inventory_item = ingredient.inventory_item
            if inventory_item.restaurant_id != restaurant_id:
                continue
            requirements[inventory_item.id] += (
                ingredient.quantity_used * Decimal(order_item.quantity)
            )
    return dict(requirements)


def _net_deducted_qty(order, inventory_item_id) -> Decimal:
    outs = (
        StockTransaction.objects.filter(
            inventory_item_id=inventory_item_id,
            reference_order=order,
            transaction_type=StockTransaction.Type.OUT,
        ).aggregate(total=Sum('quantity'))['total']
        or Decimal('0')
    )
    reversals = (
        StockTransaction.objects.filter(
            inventory_item_id=inventory_item_id,
            reference_order=order,
            transaction_type=StockTransaction.Type.REVERSAL,
        ).aggregate(total=Sum('quantity'))['total']
        or Decimal('0')
    )
    return outs - reversals


def _apply_deduction(*, order, inventory_item_id: int, qty: Decimal, created_by_id) -> None:
    if qty <= 0:
        return

    inventory_item = InventoryItem.objects.get(pk=inventory_item_id)
    branch_stock = (
        BranchStock.objects.select_for_update()
        .filter(branch_id=order.branch_id, inventory_item_id=inventory_item_id)
        .first()
    )
    if branch_stock is None:
        branch_stock = get_or_create_branch_stock(order.branch_id, inventory_item_id)
        branch_stock = BranchStock.objects.select_for_update().get(pk=branch_stock.pk)

    if not inventory_item.allow_negative and branch_stock.current_qty < qty:
        raise InsufficientStockError(
            f'Insufficient stock for {inventory_item.name}.',
            inventory_item_name=inventory_item.name,
        )

    StockTransaction.objects.create(
        inventory_item=inventory_item,
        branch_id=order.branch_id,
        transaction_type=StockTransaction.Type.OUT,
        quantity=qty,
        reference_order=order,
        notes=f'Auto-deducted for order {order.order_number}',
        created_by_id=created_by_id,
    )


def assert_sufficient_stock_for_order(order, order_items=None) -> None:
    """Raise InsufficientStockError when fulfillment would exceed available branch stock."""
    if order_items is not None:
        items = list(order_items)
    else:
        items = list(
            OrderItem.objects.filter(
                order=order,
                menu_item_id__isnull=False,
                item_status=OrderItem.ItemStatus.ACTIVE,
            ),
        )
    requirements = _aggregate_requirements(items, order.restaurant_id)
    for inventory_item_id, qty_needed in requirements.items():
        net = _net_deducted_qty(order, inventory_item_id)
        delta = qty_needed - net
        if delta <= 0:
            continue
        inventory_item = InventoryItem.objects.get(pk=inventory_item_id)
        branch_stock = BranchStock.objects.filter(
            branch_id=order.branch_id,
            inventory_item_id=inventory_item_id,
        ).first()
        available = branch_stock.current_qty if branch_stock else Decimal('0')
        if not inventory_item.allow_negative and available < delta:
            raise InsufficientStockError(
                f'Insufficient stock for {inventory_item.name}.',
                inventory_item_name=inventory_item.name,
            )


@transaction.atomic
def deduct_stock_for_order(
    order,
    order_items=None,
    *,
    kitchen_committed: bool = False,
    created_by_id=None,
):
    """
    Deduct BOM ingredients for an order from the ordering branch's stock.

    kitchen_committed=True is used when POS sends an order to kitchen while status
    remains pending (implicit kitchen acceptance without a status transition).
    order_items, when provided, deducts only those lines (e.g. POS amend additions).
    """
    if not kitchen_committed and not order_eligible_for_stock_deduction(order):
        return

    actor_id = created_by_id or order.user_id

    if order_items is not None:
        items = list(order_items)
        if not items:
            return
        requirements = _aggregate_requirements(items, order.restaurant_id)
        for inventory_item_id, qty in requirements.items():
            _apply_deduction(
                order=order,
                inventory_item_id=inventory_item_id,
                qty=qty,
                created_by_id=actor_id,
            )
        return

    items = OrderItem.objects.filter(
        order=order,
        menu_item_id__isnull=False,
        item_status=OrderItem.ItemStatus.ACTIVE,
    )
    requirements = _aggregate_requirements(items, order.restaurant_id)
    for inventory_item_id, qty_needed in requirements.items():
        net = _net_deducted_qty(order, inventory_item_id)
        delta = qty_needed - net
        if delta <= 0:
            continue
        _apply_deduction(
            order=order,
            inventory_item_id=inventory_item_id,
            qty=delta,
            created_by_id=actor_id,
        )


@transaction.atomic
def reverse_stock_for_order(order, *, created_by_id=None):
    """Restore branch stock previously deducted for an order via REVERSAL ledger entries."""
    actor_id = created_by_id or order.cancelled_by_id or order.user_id

    inventory_item_ids = (
        StockTransaction.objects.filter(
            reference_order=order,
            transaction_type=StockTransaction.Type.OUT,
        )
        .values_list('inventory_item_id', flat=True)
        .distinct()
    )

    for inventory_item_id in inventory_item_ids:
        net = _net_deducted_qty(order, inventory_item_id)
        if net <= 0:
            continue
        BranchStock.objects.select_for_update().filter(
            branch_id=order.branch_id,
            inventory_item_id=inventory_item_id,
        ).first()
        StockTransaction.objects.create(
            inventory_item_id=inventory_item_id,
            branch_id=order.branch_id,
            transaction_type=StockTransaction.Type.REVERSAL,
            quantity=net,
            reference_order=order,
            notes=f'Reversal for {order.status} order {order.order_number}',
            created_by_id=actor_id,
        )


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
        branch_id=order.branch_id,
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
    transfer = StockTransfer.objects.select_for_update().get(pk=transfer.pk)
    if transfer.status not in (StockTransfer.Status.REQUESTED, StockTransfer.Status.APPROVED):
        raise TransferError('Only requested or approved transfers can be cancelled.')
    if transfer.requested_by_id != user.id and not _user_can_manage_transfer_branch(
        user, transfer.restaurant_id, transfer.destination_branch_id
    ):
        raise TransferError('You cannot cancel this transfer.', 403)

    transfer.status = StockTransfer.Status.CANCELLED
    transfer.save(update_fields=['status'])
    return transfer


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
    line_quantities maps StockTransferItem.id -> quantity_received (may differ from sent).
    """
    transfer = (
        StockTransfer.objects.select_for_update()
        .prefetch_related('lines__inventory_item')
        .get(pk=transfer.pk)
    )
    if transfer.status != StockTransfer.Status.IN_TRANSIT:
        raise TransferError('Only in-transit transfers can be received.')
    if not _user_can_manage_transfer_branch(
        user, transfer.restaurant_id, transfer.destination_branch_id
    ):
        raise TransferError('You cannot receive transfers at this destination branch.', 403)

    for line in transfer.lines.all():
        qty_received = line_quantities.get(line.id)
        if qty_received is None:
            raise TransferError(f'quantity_received required for line {line.id}.')
        if qty_received < 0:
            raise TransferError('quantity_received cannot be negative.')
        if line.quantity_sent is not None and qty_received > line.quantity_sent:
            raise TransferError('quantity_received cannot exceed quantity_sent.')

        inventory_item = line.inventory_item
        BranchStock.objects.select_for_update().filter(
            branch_id=transfer.destination_branch_id,
            inventory_item_id=inventory_item.id,
        ).first()
        get_or_create_branch_stock(transfer.destination_branch_id, inventory_item.id)

        variance_note = ''
        if line.quantity_sent is not None and qty_received != line.quantity_sent:
            variance_note = (
                f' (variance: sent {line.quantity_sent}, received {qty_received})'
            )

        StockTransaction.objects.create(
            inventory_item=inventory_item,
            branch_id=transfer.destination_branch_id,
            transaction_type=StockTransaction.Type.TRANSFER_IN,
            quantity=qty_received,
            reference_transfer=transfer,
            notes=f'Transfer #{transfer.pk} receipt from {transfer.source_branch.name}{variance_note}',
            created_by=user,
        )
        line.quantity_received = qty_received
        line.save(update_fields=['quantity_received'])

    transfer.status = StockTransfer.Status.RECEIVED
    transfer.received_by = user
    transfer.received_at = timezone.now()
    transfer.save(update_fields=['status', 'received_by', 'received_at'])
    return transfer

