from django.db.models import Count, F, Max, Q, Sum

from rb.models import Table, WalkInQueue

AVG_WAIT_MINUTES_PER_PARTY = 8


def get_available_tables_for_party(branch, party_size):
    """Tables with status=available matching party size (individual + merged groups)."""
    base_qs = Table.objects.filter(branch=branch, is_active=True)

    individual_match = Q(
        status=Table.Status.AVAILABLE,
        merge_group_id__isnull=True,
        capacity__gte=party_size,
        min_capacity__lte=party_size,
    )

    merged_group_ids = (
        Table.objects.filter(
            branch=branch,
            is_active=True,
            merge_group_id__isnull=False,
        )
        .values('merge_group_id')
        .annotate(
            total_capacity=Sum('capacity'),
            total_min=Sum('min_capacity'),
            member_count=Count('id'),
            available_count=Count('id', filter=Q(status=Table.Status.AVAILABLE)),
        )
        .filter(
            total_capacity__gte=party_size,
            total_min__lte=party_size,
            member_count=F('available_count'),
        )
        .values_list('merge_group_id', flat=True)
    )

    merged_match = Q(
        status=Table.Status.AVAILABLE,
        merge_group_id__in=list(merged_group_ids),
    )

    tables = base_qs.filter(individual_match | merged_match).select_related('floor')

    seen_groups = set()
    result = []
    for table in tables.order_by('table_number'):
        if table.merge_group_id:
            if table.merge_group_id in seen_groups:
                continue
            if not table.is_merge_primary:
                primary = (
                    base_qs.filter(merge_group_id=table.merge_group_id, is_merge_primary=True).first()
                )
                if primary:
                    table = primary
            seen_groups.add(table.merge_group_id)
        result.append(table)
    return result


def estimate_wait_minutes(branch):
    waiting_count = WalkInQueue.objects.filter(
        branch=branch,
        status=WalkInQueue.Status.WAITING,
    ).count()
    if waiting_count <= 1:
        return 5
    return max(5, waiting_count * AVG_WAIT_MINUTES_PER_PARTY)


def position_in_waiting_line(entry):
    if entry.status != WalkInQueue.Status.WAITING:
        return None
    return (
        WalkInQueue.objects.filter(
            branch=entry.branch,
            status=WalkInQueue.Status.WAITING,
            queue_position__lte=entry.queue_position,
        ).count()
    )


def renumber_waiting_queue(branch):
    waiting = WalkInQueue.objects.filter(
        branch=branch,
        status=WalkInQueue.Status.WAITING,
    ).order_by('queue_position', 'joined_at')
    for idx, entry in enumerate(waiting, start=1):
        if entry.queue_position != idx:
            WalkInQueue.objects.filter(pk=entry.pk).update(queue_position=idx)


def release_assigned_table(entry):
    if not entry.assigned_table_id:
        return
    table = entry.assigned_table
    if table is None:
        return

    from rb.table_merge import iter_merge_group_members

    for member in iter_merge_group_members(table):
        member.status = Table.Status.AVAILABLE
        member.guest_count = 0
        member.save(update_fields=['status', 'guest_count', 'updated_at'])


def set_assigned_table_status(table, status, guest_count=0):
    """Update primary + merge peers to the same status (call/seat)."""
    from rb.table_merge import iter_merge_group_members

    for member in iter_merge_group_members(table):
        member.status = status
        member.guest_count = guest_count if member.id == table.id else 0
        member.save(update_fields=['status', 'guest_count', 'updated_at'])
