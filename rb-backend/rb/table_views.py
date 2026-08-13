from django.conf import settings
from django.db import transaction
from django.db.models import Count, F, Q, Sum
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.views import APIView

from rb.models import Floor, RestaurantStaff, Table
from rb.restaurant_permissions import (
    IsBranchOwnerTableStructure,
    IsBranchStaffOrOwnerForTables,
    deny_unless_can_service_table,
    deny_unless_floor_manager,
    get_branch_for_user,
    get_branch_table_or_404,
    get_owner_branch_or_404,
    staff_is_assignable_as_table_waiter,
    user_owns_branch,
)
from rb.table_serializers import (
    BranchStaffMemberSerializer,
    PublicTableOrderCreateSerializer,
    PublicTableSerializer,
    TableAssignWaiterSerializer,
    TableBulkCreateSerializer,
    TableGuestCountSerializer,
    TableMergeSerializer,
    TableSerializer,
    TableStatusSerializer,
    TableWriteSerializer,
)
from rb.utils import error_response, success_list_response, success_response, validation_error_response

# Normal flow: available -> reserved -> occupied -> cleaning -> available
# No-show/cancel: reserved -> available
# Manual overrides: any -> inactive, inactive -> available
STATUS_TRANSITIONS = {
    Table.Status.AVAILABLE: {Table.Status.RESERVED, Table.Status.OCCUPIED, Table.Status.INACTIVE},
    Table.Status.RESERVED: {Table.Status.OCCUPIED, Table.Status.AVAILABLE, Table.Status.INACTIVE},
    Table.Status.OCCUPIED: {Table.Status.CLEANING, Table.Status.AVAILABLE, Table.Status.INACTIVE},
    Table.Status.CLEANING: {Table.Status.AVAILABLE, Table.Status.INACTIVE},
    Table.Status.INACTIVE: {Table.Status.AVAILABLE},
}


def get_owner_table_or_404(user, restaurant_id, branch_id, table_id):
    return get_branch_table_or_404(user, restaurant_id, branch_id, table_id)


def _table_queryset(branch):
    return Table.objects.filter(branch=branch, is_active=True).select_related(
        'floor',
        'assigned_waiter__user',
    )


def _format_table_numbers(starting_number, count):
    numbers = []
    if isinstance(starting_number, int):
        for offset in range(count):
            numbers.append(str(starting_number + offset))
    else:
        prefix = starting_number
        for offset in range(count):
            numbers.append(f'{prefix}{offset + 1}')
    return numbers


def _table_has_active_dependencies(table):
    # TODO: return True when Order or Reservation models reference this table with active status.
    return False


def _merge_group_label(tables):
    from rb.table_merge import merge_group_label

    return merge_group_label(tables)


def _merge_group_status_error(table, branch):
    if not table.merge_group_id:
        return None
    return (
        f'Table {table.table_number} is part of a merged group. '
        'Use the split endpoint first to change status individually.'
    )


def _can_merge_table(table):
    from rb.table_merge import can_merge_table

    return can_merge_table(table)


def _build_merge_response_payload(merge_group_id, primary, tables):
    from rb.table_merge import merge_group_label

    return {
        'merge_id': str(merge_group_id),
        'primary_table_id': primary.id,
        'table_ids': [table.id for table in tables],
        'combined_capacity': sum(table.capacity for table in tables),
        'label': merge_group_label(tables),
    }


def _build_merge_group_stats(tables):
    groups = {}
    by_group = {}
    for table in tables:
        if not table.merge_group_id:
            continue
        by_group.setdefault(table.merge_group_id, []).append(table)
    for group_id, members in by_group.items():
        groups[group_id] = {
            'merged_group_capacity': sum(member.capacity for member in members),
            'merged_group_min_capacity': sum(member.min_capacity for member in members),
            'merged_table_numbers': sorted(member.table_number for member in members),
        }
    return groups


def _matching_merge_group_ids(queryset, party_size):
    branch_ids = queryset.values_list('branch_id', flat=True).distinct()
    return (
        Table.objects.filter(
            branch_id__in=branch_ids,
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


def _apply_table_list_filters(queryset, request, *, branch=None):
    floor_id = request.query_params.get('floor_id')
    if floor_id is not None:
        if floor_id in ('none', 'null', ''):
            queryset = queryset.filter(floor__isnull=True)
        else:
            queryset = queryset.filter(floor_id=floor_id)

    assigned_to_me = request.query_params.get('assigned_to_me')
    if assigned_to_me is not None and str(assigned_to_me).lower() in ('1', 'true', 'yes'):
        # Resolve RestaurantStaff from JWT user — never trust a client staff_id.
        staff = None
        user = getattr(request, 'user', None)
        user_id = getattr(user, 'pk', None) or getattr(user, 'id', None)
        if (
            branch is not None
            and user is not None
            and getattr(user, 'is_authenticated', False)
            and user_id is not None
        ):
            staff = (
                RestaurantStaff.objects.filter(
                    user_id=user_id,
                    restaurant_id=branch.restaurant_id,
                    is_active=True,
                )
                .order_by('id')
                .first()
            )
        if staff is None:
            queryset = queryset.none()
        else:
            # Include full merge groups when the waiter is assigned to any member
            # (ANY-member service rule — same as deny_unless_can_service_table).
            merge_group_ids = (
                queryset.filter(
                    assigned_waiter_id=staff.id,
                    merge_group_id__isnull=False,
                )
                .values_list('merge_group_id', flat=True)
                .distinct()
            )
            queryset = queryset.filter(
                Q(assigned_waiter_id=staff.id) | Q(merge_group_id__in=merge_group_ids)
            )

    available_for = request.query_params.get('available_for')
    if available_for is not None:
        try:
            party_size = int(available_for)
        except (TypeError, ValueError):
            return queryset.none()

        individual_match = Q(
            status=Table.Status.AVAILABLE,
            merge_group_id__isnull=True,
            capacity__gte=party_size,
            min_capacity__lte=party_size,
        )
        merged_group_ids = _matching_merge_group_ids(queryset, party_size)
        merged_match = Q(
            status=Table.Status.AVAILABLE,
            merge_group_id__in=merged_group_ids,
        )
        return queryset.filter(individual_match | merged_match)
    return queryset


def _create_or_reactivate_table(branch, validated_data):
    """Create a new table, or reactivate a soft-deleted row with the same number."""
    table_number = validated_data['table_number']
    inactive = Table.objects.filter(
        branch=branch,
        table_number=table_number,
        is_active=False,
    ).first()
    if inactive is not None:
        for field, value in validated_data.items():
            setattr(inactive, field, value)
        inactive.is_active = True
        inactive.status = Table.Status.AVAILABLE
        inactive.merge_group_id = None
        inactive.is_merge_primary = False
        inactive.version = 0
        if inactive.min_capacity is None or inactive.min_capacity < 1:
            inactive.min_capacity = 1
        inactive.save()
        return inactive
    return Table.objects.create(branch=branch, **validated_data)


class TableListCreateView(APIView):
    def get_permissions(self):
        if self.request.method == 'GET':
            return [IsAuthenticated(), IsBranchStaffOrOwnerForTables()]
        return [IsAuthenticated(), IsBranchOwnerTableStructure()]

    def get(self, request, restaurant_id, branch_id):
        branch = get_branch_for_user(request.user, restaurant_id, branch_id)
        # Keep persisted status aligned with active dine-in POS orders so API == DB == POS UI.
        from rb.pos_services import sync_branch_table_statuses_from_pos_orders

        sync_branch_table_statuses_from_pos_orders(branch)
        from rb.pos_services import active_pos_orders_by_table_number

        tables_qs = _table_queryset(branch)
        tables_qs = _apply_table_list_filters(tables_qs, request, branch=branch).order_by(
            'table_number'
        )
        table_list = list(tables_qs)
        serializer = TableSerializer(
            table_list,
            many=True,
            context={
                'request': request,
                'merge_group_stats': _build_merge_group_stats(table_list),
                'active_orders_by_table': active_pos_orders_by_table_number(branch),
            },
        )
        return success_list_response(serializer.data)

    def post(self, request, restaurant_id, branch_id):
        branch = get_owner_branch_or_404(request.user, restaurant_id, branch_id)
        serializer = TableWriteSerializer(data=request.data, context={'branch': branch})
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        table = _create_or_reactivate_table(branch, serializer.validated_data)
        return success_response(
            TableSerializer(table, context={'request': request}).data,
            message='Table created successfully',
            status=status.HTTP_201_CREATED,
        )


class TableDetailView(APIView):
    def get_permissions(self):
        if self.request.method == 'GET':
            return [IsAuthenticated(), IsBranchStaffOrOwnerForTables()]
        if self.request.method == 'PATCH':
            # Staff may reposition tables on the floor plan; structure edits stay owner-only.
            return [IsAuthenticated(), IsBranchStaffOrOwnerForTables()]
        return [IsAuthenticated(), IsBranchOwnerTableStructure()]

    def get(self, request, restaurant_id, branch_id, pk):
        table = get_branch_table_or_404(request.user, restaurant_id, branch_id, pk)
        return success_response(TableSerializer(table, context={'request': request}).data)

    def patch(self, request, restaurant_id, branch_id, pk):
        branch = get_branch_for_user(request.user, restaurant_id, branch_id)
        table = get_object_or_404(Table, id=pk, branch=branch, is_active=True)

        is_owner = user_owns_branch(request.user, restaurant_id, branch_id)
        if not is_owner:
            manager_deny = deny_unless_floor_manager(
                request.user,
                restaurant_id,
                branch_id,
                action='reposition tables on the floor plan',
            )
            if manager_deny:
                return error_response(manager_deny, status=status.HTTP_403_FORBIDDEN)
            allowed_keys = {'position_x', 'position_y'}
            extra = set(request.data.keys()) - allowed_keys
            if extra:
                return error_response(
                    'Staff can only reposition tables on the floor plan.',
                    status=status.HTTP_403_FORBIDDEN,
                )
            if not set(request.data.keys()) & allowed_keys:
                return error_response(
                    'position_x or position_y is required.',
                    status=status.HTTP_400_BAD_REQUEST,
                )

        serializer = TableWriteSerializer(
            table,
            data=request.data,
            partial=True,
            context={'branch': branch},
        )
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        table = serializer.save()
        return success_response(
            TableSerializer(table, context={'request': request}).data,
            message='Table updated successfully',
        )

    def delete(self, request, restaurant_id, branch_id, pk):
        branch = get_owner_branch_or_404(request.user, restaurant_id, branch_id)
        table = get_object_or_404(Table, id=pk, branch=branch, is_active=True)
        if _table_has_active_dependencies(table):
            return error_response(
                'This table has an active order or reservation and cannot be removed.',
                status=status.HTTP_409_CONFLICT,
            )
        if table.merge_group_id:
            Table.objects.filter(merge_group_id=table.merge_group_id).update(
                merge_group_id=None,
                is_merge_primary=False,
            )
        table.is_active = False
        table.save(update_fields=['is_active', 'updated_at'])
        return success_response({'id': table.id}, message='Table removed successfully')


class TableStatusUpdateView(APIView):
    permission_classes = [IsAuthenticated, IsBranchStaffOrOwnerForTables]

    @transaction.atomic
    def patch(self, request, restaurant_id, branch_id, pk):
        branch = get_branch_for_user(request.user, restaurant_id, branch_id)
        table = (
            Table.objects.select_for_update()
            .filter(id=pk, branch=branch, is_active=True)
            .first()
        )
        if table is None:
            return error_response('Table not found.', status=status.HTTP_404_NOT_FOUND)

        serializer = TableStatusSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        submitted_version = serializer.validated_data['version']
        new_status = serializer.validated_data['status']

        if submitted_version != table.version:
            return error_response(
                'This table was just updated by someone else. Please refresh.',
                status=status.HTTP_409_CONFLICT,
            )

        is_owner = user_owns_branch(request.user, restaurant_id, branch_id)
        if new_status == Table.Status.INACTIVE or (
            table.status == Table.Status.INACTIVE and new_status == Table.Status.AVAILABLE
        ):
            if not is_owner:
                return error_response(
                    'Only the owner can mark a table inactive or reactivate it.',
                    status=status.HTTP_403_FORBIDDEN,
                )

        service_deny = deny_unless_can_service_table(
            request.user, restaurant_id, branch_id, table
        )
        if service_deny:
            return error_response(service_deny, status=status.HTTP_403_FORBIDDEN)

        allowed = STATUS_TRANSITIONS.get(table.status, set())
        if new_status not in allowed:
            return error_response(
                f'Cannot move table from \'{table.status}\' to \'{new_status}\'.',
                status=status.HTTP_400_BAD_REQUEST,
            )

        if new_status in {Table.Status.AVAILABLE, Table.Status.CLEANING}:
            from rb.pos_services import _table_has_active_pos_order

            numbers = {table.table_number}
            if table.merge_group_id:
                numbers.update(
                    Table.objects.filter(
                        merge_group_id=table.merge_group_id,
                        branch=branch,
                        is_active=True,
                    ).values_list('table_number', flat=True)
                )
            blocked = [
                number
                for number in sorted(numbers)
                if _table_has_active_pos_order(branch.id, number)
            ]
            if blocked:
                joined = ', '.join(blocked)
                return error_response(
                    f'Cannot free table(s) {joined} while an unpaid dine-in order is still open. '
                    'Complete, cancel, or hold the order first.',
                    status=status.HTTP_400_BAD_REQUEST,
                )

        # Apply status to the whole merge group so staff can manage merged tables as one unit.
        targets = [table]
        if table.merge_group_id:
            targets = list(
                Table.objects.select_for_update().filter(
                    merge_group_id=table.merge_group_id,
                    branch=branch,
                    is_active=True,
                )
            )

        for row in targets:
            row.status = new_status
            row.version += 1
            if new_status == Table.Status.AVAILABLE:
                row.guest_count = 0
            row.save(update_fields=['status', 'version', 'guest_count', 'updated_at'])

        table.refresh_from_db()
        return success_response(
            TableSerializer(table, context={'request': request}).data,
            message='Table status updated successfully',
        )


class TableBulkCreateView(APIView):
    permission_classes = [IsAuthenticated, IsBranchOwnerTableStructure]

    @transaction.atomic
    def post(self, request, restaurant_id, branch_id):
        branch = get_owner_branch_or_404(request.user, restaurant_id, branch_id)
        serializer = TableBulkCreateSerializer(data=request.data, context={'branch': branch})
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        count = serializer.validated_data['count']
        starting_number = serializer.validated_data['starting_number']
        capacity = serializer.validated_data['capacity']
        min_capacity = serializer.validated_data.get('min_capacity', 1)
        zone = serializer.validated_data.get('zone', '')
        shape = serializer.validated_data.get('shape', Table.Shape.SQUARE)
        floor_id = serializer.validated_data.get('floor')
        floor = None
        if floor_id is not None:
            floor = get_object_or_404(Floor, id=floor_id, branch=branch, is_active=True)

        table_numbers = _format_table_numbers(starting_number, count)
        active_existing = set(
            Table.objects.filter(
                branch=branch,
                table_number__in=table_numbers,
                is_active=True,
            ).values_list('table_number', flat=True)
        )
        if active_existing:
            collision = ', '.join(sorted(active_existing))
            return validation_error_response(
                {
                    'table_number': (
                        f'The following table numbers already exist in this branch: {collision}'
                    )
                },
                message='Table number collision',
            )

        created_tables = []
        for number in table_numbers:
            inactive = Table.objects.filter(
                branch=branch,
                table_number=number,
                is_active=False,
            ).first()
            if inactive is not None:
                inactive.capacity = capacity
                inactive.min_capacity = min_capacity
                inactive.zone = zone
                inactive.shape = shape
                inactive.floor = floor
                inactive.is_active = True
                inactive.status = Table.Status.AVAILABLE
                inactive.merge_group_id = None
                inactive.is_merge_primary = False
                inactive.version = 0
                inactive.save()
                created_tables.append(inactive)
            else:
                created_tables.append(
                    Table.objects.create(
                        branch=branch,
                        table_number=number,
                        capacity=capacity,
                        min_capacity=min_capacity,
                        zone=zone,
                        shape=shape,
                        floor=floor,
                    )
                )

        created_tables.sort(key=lambda row: row.table_number)
        return success_response(
            TableSerializer(created_tables, many=True, context={'request': request}).data,
            message=f'{count} tables created successfully',
            status=status.HTTP_201_CREATED,
        )


class TableQrView(APIView):
    permission_classes = [IsAuthenticated, IsBranchOwnerTableStructure]

    def get(self, request, restaurant_id, branch_id, pk):
        table = get_owner_table_or_404(request.user, restaurant_id, branch_id, pk)
        frontend_base = getattr(settings, 'FRONTEND_URL', '').rstrip('/')
        return success_response(
            {
                'qr_token': str(table.qr_token),
                'qr_url': f'{frontend_base}/table/{table.qr_token}',
                'api_url': f'/api/table/{table.qr_token}/',
            }
        )


class TableMergeView(APIView):
    permission_classes = [IsAuthenticated, IsBranchStaffOrOwnerForTables]

    @transaction.atomic
    def post(self, request, restaurant_id, branch_id):
        branch = get_branch_for_user(request.user, restaurant_id, branch_id)
        manager_deny = deny_unless_floor_manager(
            request.user, restaurant_id, branch_id, action='merge tables'
        )
        if manager_deny:
            return error_response(manager_deny, status=status.HTTP_403_FORBIDDEN)
        serializer = TableMergeSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        table_ids = serializer.validated_data['table_ids']
        primary_id = serializer.validated_data['primary_table_id']

        from rb.table_merge import apply_table_merge, lock_tables_for_merge

        try:
            tables = lock_tables_for_merge(branch, table_ids)
            # Manual merge only links tables; stay available until a booking/order
            # is attached. Preserve reserved if any member was already reserved.
            # Walk-in merge_and_call passes its own status (RESERVED) and is unchanged.
            merge_status = (
                Table.Status.RESERVED
                if any(table.status == Table.Status.RESERVED for table in tables)
                else Table.Status.AVAILABLE
            )
            _merge_group_id, primary, payload = apply_table_merge(
                tables,
                primary_id,
                status=merge_status,
            )
        except ValueError as exc:
            return error_response(str(exc), status=status.HTTP_400_BAD_REQUEST)

        return success_response(
            payload,
            message='Tables merged successfully',
        )


class TableSplitView(APIView):
    permission_classes = [IsAuthenticated, IsBranchStaffOrOwnerForTables]

    @transaction.atomic
    def post(self, request, restaurant_id, branch_id, pk):
        branch = get_branch_for_user(request.user, restaurant_id, branch_id)
        manager_deny = deny_unless_floor_manager(
            request.user, restaurant_id, branch_id, action='split merged tables'
        )
        if manager_deny:
            return error_response(manager_deny, status=status.HTTP_403_FORBIDDEN)
        table = get_object_or_404(Table, id=pk, branch=branch, is_active=True)
        if not table.merge_group_id:
            return error_response('This table is not part of a merge group.', status=400)

        # TODO: validate no active merged order before splitting.
        group_id = table.merge_group_id
        group_tables = Table.objects.select_for_update().filter(
            merge_group_id=group_id,
            branch=branch,
            is_active=True,
        )
        updated = []
        for row in group_tables:
            row.merge_group_id = None
            row.is_merge_primary = False
            row.status = Table.Status.CLEANING
            row.version += 1
            row.save(
                update_fields=[
                    'merge_group_id',
                    'is_merge_primary',
                    'status',
                    'version',
                    'updated_at',
                ]
            )
            updated.append(row)

        return success_response(
            {
                'split_tables': [
                    {
                        'id': row.id,
                        'table_number': row.table_number,
                        'status': row.status,
                        'version': row.version,
                    }
                    for row in updated
                ]
            },
            message='Tables split successfully',
        )


class TableAssignWaiterView(APIView):
    permission_classes = [IsAuthenticated, IsBranchStaffOrOwnerForTables]

    def patch(self, request, restaurant_id, branch_id, pk):
        branch = get_branch_for_user(request.user, restaurant_id, branch_id)
        manager_deny = deny_unless_floor_manager(
            request.user, restaurant_id, branch_id, action='assign waiters to tables'
        )
        if manager_deny:
            return error_response(manager_deny, status=status.HTTP_403_FORBIDDEN)
        table = get_object_or_404(Table, id=pk, branch=branch, is_active=True)
        serializer = TableAssignWaiterSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        waiter_id = serializer.validated_data['waiter_id']
        if waiter_id is None:
            table.assigned_waiter = None
        else:
            waiter = RestaurantStaff.objects.filter(
                id=waiter_id,
                branch=branch,
                is_active=True,
            ).select_related('user').first()
            if waiter is None:
                return error_response(
                    'This staff member does not belong to this branch.',
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if not staff_is_assignable_as_table_waiter(waiter):
                return error_response(
                    'Only waiter-level staff can be assigned to a table.',
                    status=status.HTTP_400_BAD_REQUEST,
                )
            table.assigned_waiter = waiter
        table.save(update_fields=['assigned_waiter', 'updated_at'])
        return success_response(
            TableSerializer(table, context={'request': request}).data,
            message='Waiter assignment updated successfully',
        )


class TableGuestCountView(APIView):
    permission_classes = [IsAuthenticated, IsBranchStaffOrOwnerForTables]

    def patch(self, request, restaurant_id, branch_id, pk):
        branch = get_branch_for_user(request.user, restaurant_id, branch_id)
        table = get_object_or_404(Table, id=pk, branch=branch, is_active=True)
        service_deny = deny_unless_can_service_table(
            request.user, restaurant_id, branch_id, table
        )
        if service_deny:
            return error_response(service_deny, status=status.HTTP_403_FORBIDDEN)
        serializer = TableGuestCountSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        guest_count = serializer.validated_data['guest_count']
        max_capacity = table.capacity
        if table.merge_group_id:
            max_capacity = (
                Table.objects.filter(
                    merge_group_id=table.merge_group_id,
                    branch=branch,
                    is_active=True,
                ).aggregate(total=Sum('capacity'))['total']
                or table.capacity
            )
        if guest_count > max_capacity:
            return error_response(
                f'Guest count cannot exceed capacity ({max_capacity}).',
                status=status.HTTP_400_BAD_REQUEST,
            )
        table.guest_count = guest_count
        table.save(update_fields=['guest_count', 'updated_at'])
        return success_response(
            TableSerializer(table, context={'request': request}).data,
            message='Guest count updated successfully',
        )


class BranchStaffListView(APIView):
    permission_classes = [IsAuthenticated, IsBranchStaffOrOwnerForTables]

    def get(self, request, restaurant_id, branch_id):
        branch = get_branch_for_user(request.user, restaurant_id, branch_id)
        staff_members = (
            RestaurantStaff.objects.filter(branch=branch, is_active=True)
            .select_related('user')
            .order_by('user__full_name', 'user__username')
        )
        payload = [
            {
                'id': member.id,
                'waiter_id': member.id,
                'name': member.user.full_name or member.user.username,
                'role': member.role,
            }
            for member in staff_members
            if staff_is_assignable_as_table_waiter(member)
        ]
        return success_list_response(BranchStaffMemberSerializer(payload, many=True).data)


class PublicTableResolveView(APIView):
    permission_classes = [AllowAny]

    def get(self, request, token):
        table = (
            Table.objects.select_related('floor', 'branch', 'branch__restaurant')
            .filter(qr_token=token, is_active=True)
            .first()
        )
        if table is None:
            return error_response('Table not found.', status=status.HTTP_404_NOT_FOUND)
        if table.merge_group_id and not table.is_merge_primary:
            primary = (
                Table.objects.select_related('floor', 'branch', 'branch__restaurant')
                .filter(
                    merge_group_id=table.merge_group_id,
                    is_merge_primary=True,
                    is_active=True,
                )
                .first()
            )
            if primary:
                table = primary
        return success_response(PublicTableSerializer(table).data)


def _resolve_active_table_for_token(token):
    table = (
        Table.objects.select_related('floor', 'branch', 'branch__restaurant')
        .filter(qr_token=token, is_active=True)
        .first()
    )
    if table is None:
        return None
    if table.merge_group_id and not table.is_merge_primary:
        primary = (
            Table.objects.select_related('floor', 'branch', 'branch__restaurant')
            .filter(
                merge_group_id=table.merge_group_id,
                is_merge_primary=True,
                is_active=True,
            )
            .first()
        )
        if primary:
            return primary
    return table


class PublicTableCallWaiterView(APIView):
    """POST /api/table/<uuid:token>/call-waiter/ — guest requests assistance."""

    permission_classes = [AllowAny]

    def post(self, request, token):
        from rest_framework.response import Response

        from rb.call_waiter_services import (
            CALL_WAITER_COOLDOWN_SECONDS,
            call_waiter_for_table,
            cooldown_remaining_seconds,
            resolve_public_table_for_token,
        )

        table = resolve_public_table_for_token(token)
        if table is None:
            return error_response('Table not found.', status=status.HTTP_404_NOT_FOUND)

        remaining = cooldown_remaining_seconds(table.id)
        if remaining > 0:
            message = (
                f'Waiter was already called. Please wait {remaining} seconds before calling again.'
            )
            return Response(
                {
                    'success': False,
                    'error': message,
                    'message': message,
                    'data': {
                        'retry_after_seconds': remaining,
                        'cooldown_seconds': CALL_WAITER_COOLDOWN_SECONDS,
                    },
                },
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )

        payload = call_waiter_for_table(table)
        return success_response(payload, message='Waiter has been called')


class PublicTableOrderCreateView(APIView):
    """Place a dine-in order from a table QR scan without customer login."""

    permission_classes = [AllowAny]

    def post(self, request, token):
        table = _resolve_active_table_for_token(token)
        if table is None:
            return error_response('Table not found.', status=status.HTTP_404_NOT_FOUND)
        if table.status == Table.Status.INACTIVE:
            return error_response('This table is not available.', status=status.HTTP_400_BAD_REQUEST)

        serializer = PublicTableOrderCreateSerializer(
            data=request.data,
            context={'table': table, 'request': request},
        )
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        data = serializer.validated_data
        if data.get('existing_order'):
            order = data['existing_order']
            return success_response(
                {
                    'order_number': order.order_number,
                    'status': order.status,
                    'table_number': order.table_number,
                    'total_amount': str(order.total_amount),
                },
                message='Order already placed.',
            )

        from rb.table_order_services import create_table_qr_order

        try:
            order = create_table_qr_order(table, data)
        except Exception as exc:
            return error_response(str(exc) or 'Could not place order.', status=status.HTTP_400_BAD_REQUEST)

        return success_response(
            {
                'order_number': order.order_number,
                'status': order.status,
                'table_number': order.table_number,
                'total_amount': str(order.total_amount),
            },
            message='Order placed.',
            status=status.HTTP_201_CREATED,
        )


class PublicTableOrderStatusView(APIView):
    """
    GET /api/table/<uuid:token>/orders/<order_number>/

    Table-QR guests track status without customer login. Access requires the
    unguessable table QR token and a matching *active* dine-in order for that
    table — not bare order-number enumeration.

    Residual risk (documented): `Table.qr_token` is a static UUID printed on
    the physical table QR. Possession of that token can track any *in-progress*
    order at that table until it reaches a terminal status. Historical /
    completed orders are intentionally not returned.
    """

    permission_classes = [AllowAny]

    # Past parties must not remain readable via the printed QR after the meal ends.
    _TRACKABLE_STATUSES = (
        'pending',
        'accepted',
        'confirmed',
        'preparing',
        'ready',
        'ready_for_pickup',
    )

    def get(self, request, token, order_number):
        from rb.order_models import Order
        from rb.takeaway_serializers import OrderTrackSerializer

        table = _resolve_active_table_for_token(token)
        if table is None:
            return error_response('Table not found.', status=status.HTTP_404_NOT_FOUND)

        order = (
            Order.objects.filter(
                order_number=order_number,
                branch_id=table.branch_id,
                service_type=Order.ServiceType.DINE_IN,
                table_number=str(table.table_number),
                status__in=self._TRACKABLE_STATUSES,
            )
            .select_related('branch', 'restaurant', 'delivery_address', 'delivery_agent')
            .prefetch_related('items', 'status_logs')
            .first()
        )
        if order is None:
            return error_response('Order not found.', status=status.HTTP_404_NOT_FOUND)
        return success_response(OrderTrackSerializer(order).data)
