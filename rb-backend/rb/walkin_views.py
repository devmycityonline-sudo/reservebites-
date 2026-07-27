from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.views import APIView

from rb.models import Branch, Table, WalkInQueue
from rb.restaurant_permissions import IsBranchStaffOrOwnerForTables, get_branch_for_user
from rb.utils import error_response, success_response, validation_error_response
from rb.walkin_serializers import (
    PublicWalkInBranchSerializer,
    PublicWalkInJoinSerializer,
    WalkInQueueActionSerializer,
    WalkInQueueSerializer,
    WalkInStatusSerializer,
)
from rb.walkin_services import (
    estimate_wait_minutes,
    expire_stale_walkin_entries,
    get_available_tables_for_party,
    renumber_waiting_queue,
    release_assigned_table,
    set_assigned_table_status,
    walkin_history_cutoff,
)


def _get_entry_by_token(token):
    return (
        WalkInQueue.objects.select_related(
            'branch',
            'branch__restaurant',
            'assigned_table',
            'assigned_table__floor',
        )
        .filter(token=token)
        .first()
    )


class PublicWalkInBranchView(APIView):
    """GET /api/public/walkin/<walkin_qr_token>/branch/"""

    permission_classes = [AllowAny]

    def get(self, request, walkin_qr_token):
        branch = (
            Branch.objects.select_related('restaurant')
            .filter(walkin_qr_token=walkin_qr_token, is_active=True, is_warehouse=False)
            .first()
        )
        if branch is None:
            return error_response('Branch not found.', 404)
        return success_response(PublicWalkInBranchSerializer(branch).data)


class PublicWalkInJoinView(APIView):
    """POST /api/walkin/<branch_id>/join/"""

    permission_classes = [AllowAny]

    @transaction.atomic
    def post(self, request, branch_id):
        branch = get_object_or_404(
            Branch.objects.select_related('restaurant'),
            pk=branch_id,
            is_active=True,
            is_warehouse=False,
        )
        expire_stale_walkin_entries(branch=branch)
        serializer = PublicWalkInJoinSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        from rb.delivery_zone_services import validate_walkin_proximity

        proximity_error = validate_walkin_proximity(
            branch=branch,
            restaurant=branch.restaurant,
            latitude=serializer.validated_data.get('guest_latitude'),
            longitude=serializer.validated_data.get('guest_longitude'),
            accuracy_m=serializer.validated_data.get('guest_accuracy_m'),
        )
        if proximity_error:
            return error_response(proximity_error, 400)

        entry = serializer.save(
            branch=branch,
            status=WalkInQueue.Status.WAITING,
            estimated_wait=estimate_wait_minutes(branch),
        )
        entry = WalkInQueue.objects.select_related('branch').get(pk=entry.pk)
        return success_response(
            PublicWalkInJoinSerializer(entry).data,
            message='You have joined the waiting list.',
            status=201,
        )


class PublicWalkInStatusView(APIView):
    """GET /api/walkin/status/<token>/"""

    permission_classes = [AllowAny]

    def get(self, request, token):
        entry = _get_entry_by_token(token)
        if entry is None:
            return error_response('Queue entry not found.', 404)
        return success_response(WalkInStatusSerializer(entry).data)


class PublicWalkInCancelView(APIView):
    """POST /api/walkin/status/<token>/cancel/"""

    permission_classes = [AllowAny]

    @transaction.atomic
    def post(self, request, token):
        entry = (
            WalkInQueue.objects.select_for_update()
            .select_related('assigned_table')
            .filter(token=token)
            .first()
        )
        if entry is None:
            return error_response('Queue entry not found.', 404)
        if entry.status not in (WalkInQueue.Status.WAITING, WalkInQueue.Status.CALLED):
            return error_response('This queue entry cannot be cancelled.', 400)

        if entry.status == WalkInQueue.Status.CALLED:
            release_assigned_table(entry)
            entry.assigned_table = None

        entry.status = WalkInQueue.Status.CANCELLED
        entry.save(update_fields=['status', 'assigned_table'])
        renumber_waiting_queue(entry.branch)
        return success_response(WalkInStatusSerializer(entry).data, message='Spot cancelled.')


class PublicWalkInSeatView(APIView):
    """POST /api/walkin/status/<token>/seat/ — guest confirms arrival."""

    permission_classes = [AllowAny]

    @transaction.atomic
    def post(self, request, token):
        entry = (
            WalkInQueue.objects.select_for_update()
            .select_related('assigned_table')
            .filter(token=token)
            .first()
        )
        if entry is None:
            return error_response('Queue entry not found.', 404)
        if entry.status != WalkInQueue.Status.CALLED:
            return error_response('Your table is not ready yet.', 400)
        if entry.assigned_table_id is None:
            return error_response('No table assigned.', 400)

        table = Table.objects.select_for_update().get(pk=entry.assigned_table_id)
        set_assigned_table_status(table, Table.Status.OCCUPIED, guest_count=entry.party_size)

        entry.status = WalkInQueue.Status.SEATED
        entry.seated_at = timezone.now()
        entry.save(update_fields=['status', 'seated_at'])

        entry = _get_entry_by_token(token)
        return success_response(WalkInStatusSerializer(entry).data, message='Welcome!')


class BranchWalkInQueueView(APIView):
    """GET /api/restaurants/my/<restaurant_id>/branches/<branch_id>/walkin/"""

    permission_classes = [IsAuthenticated, IsBranchStaffOrOwnerForTables]

    def get(self, request, restaurant_id, branch_id):
        branch = get_branch_for_user(request.user, restaurant_id, branch_id)
        expire_stale_walkin_entries(branch=branch)
        status_filter = request.query_params.get('status', 'active')

        qs = WalkInQueue.objects.filter(branch=branch).select_related(
            'assigned_table',
            'assigned_table__floor',
        )

        if status_filter == 'waiting':
            qs = qs.filter(status=WalkInQueue.Status.WAITING)
        elif status_filter == 'called':
            qs = qs.filter(status=WalkInQueue.Status.CALLED)
        elif status_filter == 'history':
            qs = qs.filter(
                status__in=(
                    WalkInQueue.Status.SEATED,
                    WalkInQueue.Status.CANCELLED,
                    WalkInQueue.Status.NO_SHOW,
                ),
                joined_at__gte=walkin_history_cutoff(),
            ).order_by('-joined_at')[:50]
            return success_response(WalkInQueueSerializer(qs, many=True).data)
        else:
            qs = qs.filter(
                status__in=(WalkInQueue.Status.WAITING, WalkInQueue.Status.CALLED)
            )

        qs = qs.order_by('queue_position', 'joined_at')
        return success_response(WalkInQueueSerializer(qs, many=True).data)


class WalkInQueueActionView(APIView):
    """PATCH /api/restaurants/my/<restaurant_id>/branches/<branch_id>/walkin/<pk>/action/"""

    permission_classes = [IsAuthenticated, IsBranchStaffOrOwnerForTables]

    @transaction.atomic
    def patch(self, request, restaurant_id, branch_id, pk):
        branch = get_branch_for_user(request.user, restaurant_id, branch_id)
        serializer = WalkInQueueActionSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        action = serializer.validated_data['action']
        table_id = serializer.validated_data.get('table_id')

        entry = (
            WalkInQueue.objects.select_for_update()
            .filter(pk=pk, branch=branch)
            .select_related('assigned_table')
            .first()
        )
        if entry is None:
            return error_response('Queue entry not found.', 404)

        if action == 'call':
            if entry.status != WalkInQueue.Status.WAITING:
                return error_response('Only waiting guests can be called.', 400)
            if not table_id:
                return error_response('table_id is required to assign a table.', 400)

            available_ids = {t.id for t in get_available_tables_for_party(branch, entry.party_size)}
            if table_id not in available_ids:
                return error_response('Table is not available for this party size.', 400)

            table = Table.objects.select_for_update().get(pk=table_id, branch=branch)
            set_assigned_table_status(table, Table.Status.RESERVED, guest_count=entry.party_size)

            entry.status = WalkInQueue.Status.CALLED
            entry.assigned_table = table
            entry.called_at = timezone.now()
            entry.save(update_fields=['status', 'assigned_table', 'called_at'])
            renumber_waiting_queue(branch)

        elif action == 'merge_and_call':
            if entry.status != WalkInQueue.Status.WAITING:
                return error_response('Only waiting guests can be called.', 400)

            table_ids = serializer.validated_data['table_ids']
            primary_id = serializer.validated_data['primary_table_id']

            from rb.table_merge import apply_table_merge, lock_tables_for_merge

            try:
                tables = lock_tables_for_merge(branch, table_ids)
            except ValueError as exc:
                return error_response(str(exc), 400)

            if any(table.status != Table.Status.AVAILABLE for table in tables):
                return error_response('Only free tables can be merged for a walk-in guest.', 400)

            combined_capacity = sum(table.capacity for table in tables)
            combined_min = sum(table.min_capacity for table in tables)
            if combined_capacity < entry.party_size:
                return error_response(
                    f'Selected tables seat {combined_capacity}, but party needs {entry.party_size}.',
                    400,
                )
            if combined_min > entry.party_size:
                return error_response(
                    f'Selected tables require at least {combined_min} guests.',
                    400,
                )

            try:
                _merge_id, primary, _payload = apply_table_merge(
                    tables,
                    primary_id,
                    status=Table.Status.RESERVED,
                    guest_count=entry.party_size,
                )
            except ValueError as exc:
                return error_response(str(exc), 400)

            entry.status = WalkInQueue.Status.CALLED
            entry.assigned_table = primary
            entry.called_at = timezone.now()
            entry.save(update_fields=['status', 'assigned_table', 'called_at'])
            renumber_waiting_queue(branch)

        elif action == 'seat':
            if entry.status != WalkInQueue.Status.CALLED:
                return error_response('Guest must be called before seating.', 400)
            if entry.assigned_table_id is None:
                return error_response('No table assigned.', 400)

            table = Table.objects.select_for_update().get(pk=entry.assigned_table_id)
            set_assigned_table_status(table, Table.Status.OCCUPIED, guest_count=entry.party_size)

            entry.status = WalkInQueue.Status.SEATED
            entry.seated_at = timezone.now()
            entry.save(update_fields=['status', 'seated_at'])

        elif action == 'cancel':
            if entry.status not in (WalkInQueue.Status.WAITING, WalkInQueue.Status.CALLED):
                return error_response('Cannot cancel this entry.', 400)
            if entry.status == WalkInQueue.Status.CALLED:
                release_assigned_table(entry)
                entry.assigned_table = None
            entry.status = WalkInQueue.Status.CANCELLED
            entry.save(update_fields=['status', 'assigned_table'])
            renumber_waiting_queue(branch)

        elif action == 'no_show':
            if entry.status != WalkInQueue.Status.CALLED:
                return error_response('No-show only applies to called guests.', 400)
            release_assigned_table(entry)
            entry.assigned_table = None
            entry.status = WalkInQueue.Status.NO_SHOW
            entry.save(update_fields=['status', 'assigned_table'])

        entry = (
            WalkInQueue.objects.filter(pk=entry.pk)
            .select_related('assigned_table', 'assigned_table__floor', 'branch')
            .first()
        )
        return success_response(WalkInQueueSerializer(entry).data, message=f'Guest {action}.')


class BranchWalkInAvailableTablesView(APIView):
    """GET /api/restaurants/my/<rid>/branches/<bid>/walkin/available-tables/?party_size=N"""

    permission_classes = [IsAuthenticated, IsBranchStaffOrOwnerForTables]

    def get(self, request, restaurant_id, branch_id):
        branch = get_branch_for_user(request.user, restaurant_id, branch_id)
        try:
            party_size = int(request.query_params.get('party_size', 1))
        except (TypeError, ValueError):
            return error_response('Invalid party_size.', 400)

        from rb.walkin_serializers import _serialize_available_tables

        return success_response(_serialize_available_tables(branch, party_size))
