from __future__ import annotations

import datetime
from zoneinfo import ZoneInfo

from django.db import transaction
from django.db.models import Count, F, Q, Sum
from django.utils import timezone

from rb.models import Table, WalkInQueue

AVG_WAIT_MINUTES_PER_PARTY = 8

# Business day boundary for walk-in queue (India product default).
WALKIN_TZ = ZoneInfo('Asia/Kolkata')
# History tab: today + previous calendar days in WALKIN_TZ.
WALKIN_HISTORY_LOOKBACK_DAYS = 7
AUTO_EXPIRE_WAITING_NOTE = 'Auto-expired overnight (previous business day).'
AUTO_EXPIRE_CALLED_NOTE = 'Auto no-show overnight (previous business day).'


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


def walkin_local_now(now=None):
    """Current time in the walk-in business timezone."""
    current = now or timezone.now()
    if timezone.is_naive(current):
        current = timezone.make_aware(current, timezone.get_current_timezone())
    return current.astimezone(WALKIN_TZ)


def walkin_day_start(now=None):
    """Start of the current calendar day in Asia/Kolkata (as aware datetime)."""
    local = walkin_local_now(now)
    start = datetime.datetime.combine(local.date(), datetime.time.min, tzinfo=WALKIN_TZ)
    return start


def walkin_history_cutoff(now=None, *, days: int = WALKIN_HISTORY_LOOKBACK_DAYS):
    """Earliest joined_at included in history (today + lookback-1 prior days)."""
    lookback = max(1, int(days))
    return walkin_day_start(now) - datetime.timedelta(days=lookback - 1)


def _append_auto_note(entry, note: str) -> str:
    existing = (entry.notes or '').strip()
    if not existing:
        return note
    if note in existing:
        return existing
    return f'{existing}\n{note}'


def expire_stale_walkin_entries(
    *,
    branch=None,
    now=None,
    dry_run: bool = False,
) -> int:
    """
    Overnight cleanup: cancel waiting / no-show called entries from previous
    calendar days (Asia/Kolkata). Releases reserved tables for called guests.
    Returns number of entries expired (or that would be, when dry_run=True).
    """
    cutoff = walkin_day_start(now)
    qs = (
        WalkInQueue.objects.filter(
            status__in=(WalkInQueue.Status.WAITING, WalkInQueue.Status.CALLED),
            joined_at__lt=cutoff,
        )
        .select_related('assigned_table', 'branch')
        .order_by('id')
    )
    if branch is not None:
        qs = qs.filter(branch=branch)

    entries = list(qs)
    if not entries:
        return 0
    if dry_run:
        return len(entries)

    affected_branches = {}
    with transaction.atomic():
        for entry in entries:
            affected_branches[entry.branch_id] = entry.branch
            if entry.status == WalkInQueue.Status.CALLED:
                release_assigned_table(entry)
                entry.assigned_table = None
                entry.status = WalkInQueue.Status.NO_SHOW
                entry.notes = _append_auto_note(entry, AUTO_EXPIRE_CALLED_NOTE)
                entry.save(update_fields=['status', 'assigned_table', 'notes'])
            else:
                entry.status = WalkInQueue.Status.CANCELLED
                entry.notes = _append_auto_note(entry, AUTO_EXPIRE_WAITING_NOTE)
                entry.save(update_fields=['status', 'notes'])

        for branch_obj in affected_branches.values():
            renumber_waiting_queue(branch_obj)

    return len(entries)
