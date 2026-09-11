from rest_framework import serializers

from rb.models import Floor, RestaurantStaff, Table


def active_table_number_exists(branch, table_number, exclude_pk=None):
    qs = Table.objects.filter(branch=branch, table_number=table_number, is_active=True)
    if exclude_pk is not None:
        qs = qs.exclude(pk=exclude_pk)
    return qs.exists()


def _validate_capacity_bounds(attrs, instance=None):
    capacity = attrs.get('capacity')
    min_capacity = attrs.get('min_capacity')
    if capacity is None and instance is not None:
        capacity = instance.capacity
    if min_capacity is None and instance is not None:
        min_capacity = instance.min_capacity
    if capacity is not None and min_capacity is not None and min_capacity > capacity:
        raise serializers.ValidationError(
            {'min_capacity': 'Minimum capacity cannot exceed maximum capacity.'}
        )


def _restaurant_max_seats(branch) -> int | None:
    if branch is None:
        return None
    restaurant = getattr(branch, 'restaurant', None)
    if restaurant is None:
        return None
    return max(1, int(restaurant.max_seats_per_table or 12))


def _validate_against_restaurant_max(attrs, *, branch, instance=None):
    """Reject capacity / min_capacity above the owner's restaurant max_seats_per_table."""
    max_seats = _restaurant_max_seats(branch)
    if max_seats is None:
        return

    capacity = attrs.get('capacity')
    if capacity is None and instance is not None:
        capacity = instance.capacity
    min_capacity = attrs.get('min_capacity')
    if min_capacity is None and instance is not None:
        min_capacity = instance.min_capacity

    errors = {}
    if capacity is not None and capacity > max_seats:
        errors['capacity'] = (
            f'Capacity cannot exceed {max_seats} seats per table '
            f'(your restaurant maximum). Change this under Settings → Reservations.'
        )
    if min_capacity is not None and min_capacity > max_seats:
        errors['min_capacity'] = (
            f'Minimum capacity cannot exceed {max_seats} seats per table '
            f'(your restaurant maximum). Change this under Settings → Reservations.'
        )
    if errors:
        raise serializers.ValidationError(errors)


def _validate_floor_branch(branch, floor_id):
    if floor_id is None:
        return
    if not Floor.objects.filter(id=floor_id, branch=branch, is_active=True).exists():
        raise serializers.ValidationError({'floor': 'Floor not found in this branch.'})


class TableSerializer(serializers.ModelSerializer):
    floor_name = serializers.CharField(source='floor.name', read_only=True, default=None)
    qr_url = serializers.SerializerMethodField()
    merged_table_ids = serializers.SerializerMethodField()
    merged_table_numbers = serializers.SerializerMethodField()
    merged_group_capacity = serializers.SerializerMethodField()
    merged_group_min_capacity = serializers.SerializerMethodField()
    qr_code_url = serializers.SerializerMethodField()
    waiter_id = serializers.IntegerField(source='assigned_waiter_id', read_only=True, allow_null=True)
    waiter_name = serializers.SerializerMethodField()
    merge_group = serializers.SerializerMethodField()
    active_order = serializers.SerializerMethodField()
    display_status = serializers.SerializerMethodField()

    class Meta:
        model = Table
        fields = (
            'id',
            'branch',
            'floor',
            'floor_name',
            'table_number',
            'capacity',
            'min_capacity',
            'zone',
            'shape',
            'position_x',
            'position_y',
            'status',
            'display_status',
            'guest_count',
            'waiter_id',
            'waiter_name',
            'notes',
            'qr_token',
            'qr_url',
            'qr_code_url',
            'merge_group_id',
            'is_merge_primary',
            'merged_table_ids',
            'merged_table_numbers',
            'merged_group_capacity',
            'merged_group_min_capacity',
            'merge_group',
            'active_order',
            'is_active',
            'version',
            'created_at',
            'updated_at',
        )
        read_only_fields = (
            'id',
            'branch',
            'status',
            'display_status',
            'guest_count',
            'waiter_id',
            'waiter_name',
            'qr_token',
            'qr_url',
            'qr_code_url',
            'merge_group_id',
            'is_merge_primary',
            'merged_table_ids',
            'merged_table_numbers',
            'merged_group_capacity',
            'merged_group_min_capacity',
            'merge_group',
            'active_order',
            'is_active',
            'version',
            'created_at',
            'updated_at',
        )

    def _group_stats(self, obj):
        if not obj.merge_group_id:
            return None
        stats_map = self.context.get('merge_group_stats')
        if stats_map is not None:
            return stats_map.get(obj.merge_group_id)
        members = Table.objects.filter(merge_group_id=obj.merge_group_id, is_active=True)
        return {
            'merged_group_capacity': sum(member.capacity for member in members),
            'merged_group_min_capacity': sum(member.min_capacity for member in members),
            'merged_table_numbers': sorted(member.table_number for member in members),
        }

    def get_merged_table_numbers(self, obj):
        stats = self._group_stats(obj)
        if not stats:
            return []
        return [number for number in stats['merged_table_numbers'] if number != obj.table_number]

    def get_merged_group_capacity(self, obj):
        stats = self._group_stats(obj)
        return stats['merged_group_capacity'] if stats else None

    def get_merged_group_min_capacity(self, obj):
        stats = self._group_stats(obj)
        return stats['merged_group_min_capacity'] if stats else None

    def get_qr_url(self, obj):
        return self.get_qr_code_url(obj)

    def get_qr_code_url(self, obj):
        request = self.context.get('request')
        if request is None:
            return None
        from django.conf import settings

        base = getattr(settings, 'FRONTEND_URL', '').rstrip('/')
        return f'{base}/table/{obj.qr_token}'

    def get_waiter_name(self, obj):
        if not obj.assigned_waiter_id:
            return None
        user = obj.assigned_waiter.user
        return user.full_name or user.username

    def get_merge_group(self, obj):
        if not obj.merge_group_id:
            return None
        stats = self._group_stats(obj)
        members = list(Table.objects.filter(merge_group_id=obj.merge_group_id, is_active=True))
        if not members:
            return None
        primary = next((member for member in members if member.is_merge_primary), members[0])
        return {
            'id': str(obj.merge_group_id),
            'label': '+'.join(sorted(member.table_number for member in members)),
            'primary_table_id': primary.id,
            'table_ids': [member.id for member in members],
            'combined_capacity': stats['merged_group_capacity'] if stats else obj.capacity,
        }

    def get_merged_table_ids(self, obj):
        if not obj.merge_group_id:
            return []
        return list(
            Table.objects.filter(
                merge_group_id=obj.merge_group_id,
                is_active=True,
            )
            .exclude(pk=obj.pk)
            .values_list('id', flat=True)
        )

    def _active_order_for(self, obj):
        orders_map = self.context.get('active_orders_by_table')
        if orders_map is not None:
            return orders_map.get(obj.table_number)
        from rb.pos_services import active_pos_orders_by_table_number

        branch = getattr(obj, 'branch', None)
        if branch is None:
            return None
        return active_pos_orders_by_table_number(branch).get(obj.table_number)

    def get_active_order(self, obj):
        order = self._active_order_for(obj)
        if order is None:
            return None
        from rb.pos_services import serialize_table_active_order

        return serialize_table_active_order(order)

    def get_display_status(self, obj):
        from rb.pos_services import table_display_status_from_db

        return table_display_status_from_db(obj, self._active_order_for(obj))


class TableWriteSerializer(serializers.ModelSerializer):
    floor = serializers.PrimaryKeyRelatedField(
        queryset=Floor.objects.all(),
        required=False,
        allow_null=True,
    )

    class Meta:
        model = Table
        fields = (
            'table_number',
            'capacity',
            'min_capacity',
            'zone',
            'shape',
            'floor',
            'position_x',
            'position_y',
            'notes',
        )

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        branch = self.context.get('branch')
        if branch is not None:
            self.fields['floor'].queryset = Floor.objects.filter(branch=branch, is_active=True)

    def validate_capacity(self, value):
        if value <= 0:
            raise serializers.ValidationError('Capacity must be greater than 0.')
        return value

    def validate_min_capacity(self, value):
        if value <= 0:
            raise serializers.ValidationError('Minimum capacity must be greater than 0.')
        return value

    def validate_table_number(self, value):
        trimmed = (value or '').strip()
        if not trimmed:
            raise serializers.ValidationError('Table number is required.')
        return trimmed

    def validate(self, attrs):
        branch = self.context.get('branch')
        table_number = attrs.get('table_number')
        if table_number is None and self.instance is not None:
            table_number = self.instance.table_number
        if branch and table_number:
            if active_table_number_exists(branch, table_number, exclude_pk=getattr(self.instance, 'pk', None)):
                raise serializers.ValidationError(
                    {'table_number': 'A table with this number already exists in this branch.'}
                )
        _validate_capacity_bounds(attrs, self.instance)
        _validate_against_restaurant_max(attrs, branch=branch, instance=self.instance)
        floor = attrs.get('floor')
        if floor is not None and branch is not None:
            _validate_floor_branch(branch, floor.id)
        return attrs


class TableStatusSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=Table.Status.choices)
    version = serializers.IntegerField(min_value=0)


class TableBulkCreateSerializer(serializers.Serializer):
    count = serializers.IntegerField(min_value=1, max_value=100)
    starting_number = serializers.JSONField()
    capacity = serializers.IntegerField(min_value=1)
    min_capacity = serializers.IntegerField(min_value=1, required=False, default=1)
    zone = serializers.CharField(max_length=100, required=False, allow_blank=True, default='')
    floor = serializers.IntegerField(required=False, allow_null=True)
    shape = serializers.ChoiceField(choices=Table.Shape.choices, required=False, default=Table.Shape.SQUARE)

    def validate_starting_number(self, value):
        if isinstance(value, bool):
            raise serializers.ValidationError('starting_number must be an integer or string prefix.')
        if isinstance(value, int):
            if value < 0:
                raise serializers.ValidationError('starting_number must be non-negative.')
            return value
        if isinstance(value, str):
            trimmed = value.strip()
            if not trimmed:
                raise serializers.ValidationError('starting_number prefix cannot be empty.')
            return trimmed
        raise serializers.ValidationError('starting_number must be an integer or string prefix.')

    def validate(self, attrs):
        min_capacity = attrs.get('min_capacity', 1)
        capacity = attrs.get('capacity')
        if min_capacity > capacity:
            raise serializers.ValidationError(
                {'min_capacity': 'Minimum capacity cannot exceed maximum capacity.'}
            )
        branch = self.context.get('branch')
        _validate_against_restaurant_max(attrs, branch=branch)
        floor_id = attrs.get('floor')
        if branch is not None and floor_id is not None:
            _validate_floor_branch(branch, floor_id)
        return attrs


class TableMergeSerializer(serializers.Serializer):
    table_ids = serializers.ListField(child=serializers.IntegerField(), min_length=2, max_length=10)
    primary_table_id = serializers.IntegerField()

    def validate(self, attrs):
        if attrs['primary_table_id'] not in attrs['table_ids']:
            raise serializers.ValidationError(
                {'primary_table_id': 'Primary table must be included in table_ids.'}
            )
        return attrs


class PublicTableSerializer(serializers.ModelSerializer):
    floor_name = serializers.CharField(source='floor.name', read_only=True, default=None)
    branch_name = serializers.CharField(source='branch.name', read_only=True)
    restaurant_name = serializers.CharField(source='branch.restaurant.name', read_only=True)
    branch_id = serializers.IntegerField(source='branch.id', read_only=True)
    restaurant_slug = serializers.CharField(source='branch.restaurant.slug', read_only=True)
    is_merged = serializers.SerializerMethodField()

    class Meta:
        model = Table
        fields = (
            'id',
            'table_number',
            'capacity',
            'min_capacity',
            'status',
            'shape',
            'floor_name',
            'branch_name',
            'restaurant_name',
            'branch_id',
            'restaurant_slug',
            'is_merged',
            'is_merge_primary',
        )

    def get_is_merged(self, obj):
        return obj.merge_group_id is not None


class PublicTableOrderItemSerializer(serializers.Serializer):
    menu_item_id = serializers.IntegerField()
    variant_id = serializers.IntegerField(required=False, allow_null=True)
    addon_ids = serializers.ListField(
        child=serializers.IntegerField(),
        required=False,
        default=list,
    )
    quantity = serializers.IntegerField(min_value=1)
    special_instructions = serializers.CharField(required=False, allow_blank=True, default='')


class PublicTableOrderCreateSerializer(serializers.Serializer):
    guest_name = serializers.CharField(max_length=120)
    guest_phone = serializers.RegexField(
        regex=r'^[6-9]\d{9}$',
        error_messages={'invalid': 'Enter a valid 10-digit Indian mobile number.'},
    )
    special_instructions = serializers.CharField(
        required=False,
        allow_blank=True,
        default='',
        max_length=500,
    )
    idempotency_key = serializers.CharField(max_length=64)
    items = PublicTableOrderItemSerializer(many=True)
    number_of_guests = serializers.IntegerField(required=False, min_value=1, max_value=50, default=1)
    payment_method = serializers.ChoiceField(
        choices=['cash'],
        default='cash',
        required=False,
    )

    def validate_guest_name(self, value):
        name = (value or '').strip()
        if len(name) < 2:
            raise serializers.ValidationError('Name must be at least 2 characters.')
        return name

    def validate_items(self, value):
        if not value:
            raise serializers.ValidationError('At least one item is required.')
        return value

    def validate(self, attrs):
        table = self.context['table']
        branch = table.branch
        from rb.branch_querysets import validate_branch_allows_orders
        from rb.saas_billing_guards import validate_branch_live_ops_for_customer_order
        from rb.kiosk_services import build_kiosk_line_items
        from rb.order_models import Order

        validate_branch_allows_orders(branch, field='branch')
        validate_branch_live_ops_for_customer_order(branch)

        from rb.ordering_availability import assert_branch_accepting_customer_orders

        assert_branch_accepting_customer_orders(branch, field='branch')

        existing = Order.objects.filter(idempotency_key=attrs['idempotency_key']).first()
        if existing:
            attrs['existing_order'] = existing
            return attrs

        try:
            attrs['line_items'] = build_kiosk_line_items(branch.id, attrs['items'])
        except ValueError as exc:
            payload = exc.args[0] if exc.args else str(exc)
            if isinstance(payload, dict):
                raise serializers.ValidationError(payload) from exc
            raise serializers.ValidationError({'items': str(payload)}) from exc

        attrs['special_instructions'] = (attrs.get('special_instructions') or '').strip()
        return attrs


class TableAssignWaiterSerializer(serializers.Serializer):
    waiter_id = serializers.IntegerField(allow_null=True)


class TableGuestCountSerializer(serializers.Serializer):
    guest_count = serializers.IntegerField(min_value=0)


class BranchStaffMemberSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    waiter_id = serializers.IntegerField()
    name = serializers.CharField()
    role = serializers.CharField()
