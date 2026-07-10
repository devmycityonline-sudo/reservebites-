"""Sync floor-plan table status when reservation status changes."""

from rb.models import Reservation, Table
from rb.order_models import Order


def _tables_for_reservation_table(table: Table):
    if table.merge_group_id:
        return list(
            Table.objects.filter(
                branch_id=table.branch_id,
                merge_group_id=table.merge_group_id,
                is_active=True,
            )
        )
    return [table]


def _table_has_active_pos_order(table: Table) -> bool:
    return (
        Order.objects.filter(
            branch_id=table.branch_id,
            table_number=table.table_number,
            service_type=Order.ServiceType.DINE_IN,
            order_source=Order.OrderSource.POS,
            is_held=False,
        )
        .exclude(status__in={Order.Status.CANCELLED, Order.Status.COMPLETED})
        .exclude(payment_status=Order.PaymentStatus.PAID)
        .exists()
    )


def _other_active_reservations_on_table(table: Table, exclude_reservation_id: int) -> bool:
    return (
        Reservation.objects.filter(
            table=table,
            status__in=(
                Reservation.Status.PENDING,
                Reservation.Status.CONFIRMED,
                Reservation.Status.SEATED,
            ),
        )
        .exclude(pk=exclude_reservation_id)
        .exists()
    )


def release_table_if_clear(table: Table, *, exclude_reservation_id: int):
    if _table_has_active_pos_order(table):
        return
    if _other_active_reservations_on_table(table, exclude_reservation_id):
        return
    for member in _tables_for_reservation_table(table):
        member.status = Table.Status.AVAILABLE
        member.guest_count = 0
        member.version += 1
        member.save(update_fields=['status', 'guest_count', 'version', 'updated_at'])


def sync_tables_for_reservation_status(reservation: Reservation, new_status: str):
    table = reservation.table
    if table is None:
        return

    members = _tables_for_reservation_table(table)

    if new_status == Reservation.Status.CONFIRMED:
        for member in members:
            if _table_has_active_pos_order(member):
                continue
            if member.status == Table.Status.OCCUPIED:
                continue
            member.status = Table.Status.RESERVED
            member.version += 1
            member.save(update_fields=['status', 'version', 'updated_at'])
        return

    if new_status == Reservation.Status.SEATED:
        for member in members:
            member.status = Table.Status.OCCUPIED
            member.guest_count = max(reservation.party_size, 1)
            member.version += 1
            member.save(update_fields=['status', 'guest_count', 'version', 'updated_at'])
        return

    if new_status in {
        Reservation.Status.COMPLETED,
        Reservation.Status.CANCELLED,
        Reservation.Status.NO_SHOW,
        Reservation.Status.REJECTED,
    }:
        release_table_if_clear(table, exclude_reservation_id=reservation.id)
