"""Shared table-merge helpers used by Table Management and Walk-in Queue."""

from __future__ import annotations

import uuid

from rb.models import Table


def merge_group_label(tables):
    return '+'.join(sorted(table.table_number for table in tables))


def can_merge_table(table):
    if table.status in (Table.Status.INACTIVE, Table.Status.CLEANING):
        return f'Table {table.table_number} cannot be merged (status: {table.status}).'
    if table.status not in (Table.Status.AVAILABLE, Table.Status.RESERVED):
        return f'Table {table.table_number} cannot be merged (status: {table.status}).'
    return None


def lock_tables_for_merge(branch, table_ids):
    """Lock and return tables for merge. Raises ValueError with user-facing message on failure."""
    tables = list(
        Table.objects.select_for_update().filter(
            id__in=table_ids,
            branch=branch,
            is_active=True,
        )
    )
    if len(tables) != len(set(table_ids)):
        raise ValueError('One or more tables were not found in this branch.')

    if any(table.merge_group_id for table in tables):
        blocked = next(table for table in tables if table.merge_group_id)
        raise ValueError(f'Table {blocked.table_number} is already part of a merged group.')

    floor_ids = {table.floor_id for table in tables}
    if len(floor_ids) > 1:
        raise ValueError('All tables must be on the same floor to merge.')

    for table in tables:
        merge_error = can_merge_table(table)
        if merge_error:
            raise ValueError(merge_error)

    return tables


def apply_table_merge(
    tables,
    primary_table_id,
    *,
    status=Table.Status.AVAILABLE,
    guest_count=0,
):
    """
    Apply merge group fields to locked table rows.

    Merge is layout-only by default (AVAILABLE). Callers that assign a guest
    (e.g. walk-in merge_and_call) must pass RESERVED/OCCUPIED explicitly.
    Returns (merge_group_id, primary, payload_dict).
    """
    if primary_table_id not in {table.id for table in tables}:
        raise ValueError('Primary table must be included in table_ids.')

    merge_group_id = uuid.uuid4()
    for table in tables:
        table.merge_group_id = merge_group_id
        table.is_merge_primary = table.id == primary_table_id
        table.status = status
        if table.id == primary_table_id:
            table.guest_count = guest_count
        else:
            table.guest_count = 0
        table.version += 1
        table.save(
            update_fields=[
                'merge_group_id',
                'is_merge_primary',
                'status',
                'guest_count',
                'version',
                'updated_at',
            ]
        )

    primary = next(table for table in tables if table.id == primary_table_id)
    payload = {
        'merge_id': str(merge_group_id),
        'primary_table_id': primary.id,
        'table_ids': [table.id for table in tables],
        'combined_capacity': sum(table.capacity for table in tables),
        'label': merge_group_label(tables),
    }
    return merge_group_id, primary, payload


def iter_merge_group_members(table):
    if not table.merge_group_id:
        return [table]
    return list(
        Table.objects.select_for_update().filter(
            merge_group_id=table.merge_group_id,
            branch_id=table.branch_id,
            is_active=True,
        )
    )
