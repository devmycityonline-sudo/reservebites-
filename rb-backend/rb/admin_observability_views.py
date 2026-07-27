"""Platform-wide read-only admin observability for walk-in queues and tables."""

from django.db.models import Count, Q
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from rb.models import Table, WalkInQueue
from rb.permissions import IsAdminOrAreaAdmin, get_branch_queryset_for_admin
from rb.walkin_services import expire_stale_walkin_entries


def _paginate(request, queryset, default_size=50):
    try:
        page = max(1, int(request.query_params.get('page', 1)))
    except (TypeError, ValueError):
        page = 1
    try:
        page_size = min(100, max(1, int(request.query_params.get('page_size', default_size))))
    except (TypeError, ValueError):
        page_size = default_size
    total = queryset.count()
    start = (page - 1) * page_size
    return queryset[start : start + page_size], page, page_size, total


def _scoped_branches(user):
    return get_branch_queryset_for_admin(user).filter(is_active=True)


class AdminWalkInQueueListView(APIView):
    """GET /api/admin/walkin-queues/ — read-only platform walk-in queue."""

    permission_classes = [IsAuthenticated, IsAdminOrAreaAdmin]

    def get(self, request):
        expire_stale_walkin_entries()
        branch_ids = list(_scoped_branches(request.user).values_list('id', flat=True))
        qs = (
            WalkInQueue.objects.filter(branch_id__in=branch_ids)
            .select_related('branch', 'branch__restaurant', 'assigned_table', 'assigned_table__floor')
            .order_by('branch_id', 'queue_position', 'joined_at')
        )

        if status_filter := request.query_params.get('status'):
            qs = qs.filter(status=status_filter)
        else:
            qs = qs.exclude(status__in=[WalkInQueue.Status.CANCELLED, WalkInQueue.Status.NO_SHOW])

        if branch_id := request.query_params.get('branch_id'):
            qs = qs.filter(branch_id=branch_id)
        if city := request.query_params.get('city', '').strip():
            qs = qs.filter(branch__city__icontains=city)
        if search := request.query_params.get('search', '').strip():
            qs = qs.filter(
                Q(guest_name__icontains=search)
                | Q(guest_phone__icontains=search)
                | Q(branch__name__icontains=search)
                | Q(branch__restaurant__name__icontains=search)
            )

        page_qs, page, page_size, total = _paginate(request, qs)
        results = [
            {
                'id': entry.id,
                'branch_id': entry.branch_id,
                'branch_name': entry.branch.name,
                'restaurant_id': entry.branch.restaurant_id,
                'restaurant_name': entry.branch.restaurant.name,
                'city': entry.branch.city,
                'guest_name': entry.guest_name,
                'guest_phone': entry.guest_phone,
                'party_size': entry.party_size,
                'queue_position': entry.queue_position,
                'status': entry.status,
                'estimated_wait': entry.estimated_wait,
                'joined_at': entry.joined_at,
                'called_at': entry.called_at,
                'seated_at': entry.seated_at,
                'assigned_table_number': entry.assigned_table.table_number if entry.assigned_table else None,
            }
            for entry in page_qs
        ]
        waiting_count = qs.filter(status=WalkInQueue.Status.WAITING).count()
        return Response(
            {
                'results': results,
                'count': total,
                'page': page,
                'page_size': page_size,
                'total_pages': (total + page_size - 1) // page_size if total else 1,
                'summary': {
                    'waiting': waiting_count,
                    'active_entries': total,
                },
            }
        )


class AdminTableListView(APIView):
    """GET /api/admin/tables/ — read-only platform table inventory."""

    permission_classes = [IsAuthenticated, IsAdminOrAreaAdmin]

    def get(self, request):
        branch_ids = list(_scoped_branches(request.user).values_list('id', flat=True))
        qs = (
            Table.objects.filter(branch_id__in=branch_ids, is_active=True)
            .select_related('branch', 'branch__restaurant', 'floor')
            .order_by('branch__restaurant__name', 'branch__name', 'table_number')
        )

        if status_filter := request.query_params.get('status'):
            qs = qs.filter(status=status_filter)
        if branch_id := request.query_params.get('branch_id'):
            qs = qs.filter(branch_id=branch_id)
        if city := request.query_params.get('city', '').strip():
            qs = qs.filter(branch__city__icontains=city)
        if zone := request.query_params.get('zone', '').strip():
            qs = qs.filter(zone__icontains=zone)
        if search := request.query_params.get('search', '').strip():
            qs = qs.filter(
                Q(table_number__icontains=search)
                | Q(branch__name__icontains=search)
                | Q(branch__restaurant__name__icontains=search)
                | Q(zone__icontains=search)
            )

        page_qs, page, page_size, total = _paginate(request, qs)
        results = [
            {
                'id': table.id,
                'branch_id': table.branch_id,
                'branch_name': table.branch.name,
                'restaurant_id': table.branch.restaurant_id,
                'restaurant_name': table.branch.restaurant.name,
                'city': table.branch.city,
                'table_number': table.table_number,
                'capacity': table.capacity,
                'min_capacity': table.min_capacity,
                'zone': table.zone,
                'floor_name': table.floor.name if table.floor else None,
                'status': table.status,
                'shape': table.shape,
                'guest_count': table.guest_count,
                'updated_at': table.updated_at,
            }
            for table in page_qs
        ]
        status_counts = {
            row['status']: row['c']
            for row in qs.values('status').annotate(c=Count('id'))
        }
        return Response(
            {
                'results': results,
                'count': total,
                'page': page,
                'page_size': page_size,
                'total_pages': (total + page_size - 1) // page_size if total else 1,
                'summary': {
                    'total': total,
                    'by_status': status_counts,
                },
            }
        )
