import datetime

from django.utils import timezone
from rest_framework import serializers

from rb.models import Branch, Reservation, Table, TimeSlot
from rb.reservation_services import (
    MIN_BOOKING_LEAD_MINUTES,
    assert_slot_has_capacity,
    assert_valid_status_transition,
    normalize_guest_phone,
    validate_reservation_booking_allowed,
)


class ReservationTableSerializer(serializers.ModelSerializer):
    floor = serializers.CharField(source='floor.name', read_only=True, allow_null=True, default=None)
    floor_id = serializers.IntegerField(source='floor.id', read_only=True, allow_null=True)
    min_capacity = serializers.IntegerField(read_only=True)
    display_label = serializers.SerializerMethodField()
    effective_capacity = serializers.SerializerMethodField()
    effective_min_capacity = serializers.SerializerMethodField()
    is_merged_group = serializers.SerializerMethodField()

    class Meta:
        model = Table
        fields = (
            'id',
            'table_number',
            'floor',
            'floor_id',
            'capacity',
            'min_capacity',
            'effective_capacity',
            'effective_min_capacity',
            'display_label',
            'is_merged_group',
            'shape',
            'status',
            'is_active',
            'position_x',
            'position_y',
        )

    def _group_members(self, obj):
        if not obj.merge_group_id:
            return [obj]
        return list(
            Table.objects.filter(merge_group_id=obj.merge_group_id, is_active=True).order_by(
                'table_number'
            )
        )

    def get_is_merged_group(self, obj):
        return bool(obj.merge_group_id)

    def get_effective_capacity(self, obj):
        members = self._group_members(obj)
        return sum(member.capacity for member in members)

    def get_effective_min_capacity(self, obj):
        members = self._group_members(obj)
        return sum(member.min_capacity for member in members)

    def get_display_label(self, obj):
        members = self._group_members(obj)
        if len(members) <= 1:
            return obj.table_number
        numbers = ' + '.join(member.table_number for member in members)
        return f'{numbers} (merged)'


class TimeSlotSerializer(serializers.ModelSerializer):
    day_name = serializers.SerializerMethodField()

    class Meta:
        model = TimeSlot
        fields = (
            'id',
            'day_of_week',
            'day_name',
            'start_time',
            'end_time',
            'closes_next_day',
            'slot_duration_minutes',
            'max_capacity',
            'is_active',
        )

    def get_day_name(self, obj):
        return obj.get_day_of_week_display()

    def validate(self, attrs):
        start = attrs.get('start_time', getattr(self.instance, 'start_time', None))
        end = attrs.get('end_time', getattr(self.instance, 'end_time', None))
        closes_next = attrs.get(
            'closes_next_day',
            getattr(self.instance, 'closes_next_day', False),
        )
        if start and end and not closes_next and start >= end:
            raise serializers.ValidationError(
                {
                    'end_time': (
                        'End time must be after start time on the same day, '
                        'or enable closes_next_day for overnight windows.'
                    )
                }
            )
        return attrs


class ReservationSerializer(serializers.ModelSerializer):
    can_cancel = serializers.SerializerMethodField()
    branch_name = serializers.SerializerMethodField()
    restaurant_name = serializers.SerializerMethodField()
    table_number = serializers.SerializerMethodField()

    class Meta:
        model = Reservation
        fields = (
            'id',
            'reservation_number',
            'confirmation_code',
            'guest_name',
            'guest_phone',
            'guest_email',
            'party_size',
            'reservation_date',
            'reservation_time',
            'duration_minutes',
            'special_requests',
            'status',
            'source',
            'rejection_reason',
            'internal_notes',
            'branch',
            'branch_name',
            'restaurant_name',
            'table',
            'table_number',
            'can_cancel',
            'created_at',
            'confirmed_at',
            'cancelled_at',
            'seated_at',
        )
        read_only_fields = (
            'reservation_number',
            'confirmation_code',
            'confirmed_at',
            'cancelled_at',
            'seated_at',
            'created_at',
        )

    def get_can_cancel(self, obj):
        return obj.can_cancel

    def get_branch_name(self, obj):
        return obj.branch.name if obj.branch else None

    def get_restaurant_name(self, obj):
        if obj.branch and obj.branch.restaurant:
            return obj.branch.restaurant.name
        return None

    def get_table_number(self, obj):
        return _table_display_label(obj.table)


def _reservation_overlaps(existing, reservation_date, reservation_time, duration_minutes):
    existing_start = datetime.datetime.combine(existing.reservation_date, existing.reservation_time)
    existing_end = existing_start + datetime.timedelta(minutes=existing.duration_minutes)
    new_start = datetime.datetime.combine(reservation_date, reservation_time)
    new_end = new_start + datetime.timedelta(minutes=duration_minutes)
    return not (new_end <= existing_start or new_start >= existing_end)


def _table_capacity_bounds(table):
    if not table.merge_group_id:
        return table.capacity, table.min_capacity
    members = Table.objects.filter(merge_group_id=table.merge_group_id, is_active=True)
    return sum(member.capacity for member in members), sum(member.min_capacity for member in members)


def _table_display_label(table):
    if not table:
        return None
    if not table.merge_group_id:
        return table.table_number
    members = list(
        Table.objects.filter(merge_group_id=table.merge_group_id, is_active=True).order_by(
            'table_number'
        )
    )
    if len(members) <= 1:
        return table.table_number
    numbers = ' + '.join(member.table_number for member in members)
    return f'{numbers} (merged)'


class ReservationCreateSerializer(serializers.ModelSerializer):
    guest_name = serializers.CharField(
        max_length=100,
        min_length=2,
        error_messages={'min_length': 'Please enter your full name.'},
    )
    special_requests = serializers.CharField(
        allow_blank=True,
        max_length=500,
        required=False,
    )

    class Meta:
        model = Reservation
        fields = (
            'branch',
            'table',
            'guest_name',
            'guest_phone',
            'guest_email',
            'party_size',
            'reservation_date',
            'reservation_time',
            'duration_minutes',
            'special_requests',
        )

    def validate_guest_phone(self, value):
        return normalize_guest_phone(value)

    def validate_branch(self, branch):
        branch = Branch.objects.select_related('restaurant').get(pk=branch.pk)
        if not branch.is_active:
            raise serializers.ValidationError('Branch is not accepting reservations.')
        return branch

    def validate(self, data):
        branch = data['branch']
        validate_reservation_booking_allowed(
            branch,
            data['reservation_date'],
            data['reservation_time'],
            min_lead_minutes=getattr(self, 'min_lead_minutes', 30),
            enforce_advance_booking_limit=getattr(
                self, 'enforce_advance_booking_limit', True
            ),
        )
        table = data.get('table')
        party_size = data['party_size']
        duration = data.get('duration_minutes', 60)

        assert_slot_has_capacity(
            branch,
            data['reservation_date'],
            data['reservation_time'],
            party_size=party_size,
            duration_minutes=duration,
            table=table,
            allow_without_tables=getattr(self, 'allow_without_tables', False),
        )

        if table:
            if table.branch_id != data['branch'].id:
                raise serializers.ValidationError({'table': 'Table does not belong to this branch.'})
            if not table.is_active:
                raise serializers.ValidationError({'table': 'Table is not available.'})
            max_cap, min_cap = _table_capacity_bounds(table)
            if party_size > max_cap:
                raise serializers.ValidationError(
                    f'Party size {party_size} exceeds table capacity {max_cap}.'
                )
            if party_size < min_cap:
                raise serializers.ValidationError(
                    f'Party size {party_size} is below minimum {min_cap} for this table.'
                )

            conflict_table_ids = [table.id]
            if table.merge_group_id:
                conflict_table_ids = list(
                    Table.objects.filter(merge_group_id=table.merge_group_id).values_list(
                        'id', flat=True
                    )
                )

            conflicts = Reservation.objects.filter(
                table_id__in=conflict_table_ids,
                reservation_date=data['reservation_date'],
                status__in=(
                    Reservation.Status.PENDING,
                    Reservation.Status.CONFIRMED,
                    Reservation.Status.SEATED,
                ),
            )
            if self.instance:
                conflicts = conflicts.exclude(pk=self.instance.pk)

            for reservation in conflicts:
                if _reservation_overlaps(
                    reservation,
                    data['reservation_date'],
                    data['reservation_time'],
                    duration,
                ):
                    raise serializers.ValidationError(
                        f'Table {table.table_number} is already booked at that time.'
                    )

        return data


class StaffReservationCreateSerializer(ReservationCreateSerializer):
    """Staff/phone/walk-in bookings may use the current slot (no customer lead buffer)."""

    min_lead_minutes = 0
    # Phone/staff may book VIP dates beyond the online advance window.
    enforce_advance_booking_limit = False
    # Phone/staff may book even when Table Management has no rows yet.
    allow_without_tables = True

    source = serializers.ChoiceField(
        choices=[
            Reservation.Source.PHONE,
            Reservation.Source.WALK_IN,
            Reservation.Source.STAFF,
        ],
        default=Reservation.Source.STAFF,
    )

    class Meta(ReservationCreateSerializer.Meta):
        fields = ReservationCreateSerializer.Meta.fields + ('source',)


class OwnerReservationUpdateSerializer(serializers.ModelSerializer):
    EDITABLE_DETAIL_STATUSES = {
        Reservation.Status.PENDING,
        Reservation.Status.CONFIRMED,
    }

    class Meta:
        model = Reservation
        fields = (
            'status',
            'table',
            'internal_notes',
            'rejection_reason',
            'guest_name',
            'guest_phone',
            'guest_email',
            'party_size',
            'reservation_date',
            'reservation_time',
            'special_requests',
        )

    def validate_status(self, value):
        if self.instance:
            assert_valid_status_transition(self.instance.status, value)
        return value

    def validate_guest_phone(self, value):
        if value in (None, serializers.empty):
            return value
        return normalize_guest_phone(value)

    def validate_table(self, table):
        if table is None:
            return table
        reservation = self.instance
        if reservation and table.branch_id != reservation.branch_id:
            raise serializers.ValidationError('Table does not belong to this branch.')
        if not table.is_active:
            raise serializers.ValidationError('Table is not active.')
        return table

    def validate(self, attrs):
        instance = self.instance
        if instance is None:
            return attrs

        detail_fields = {
            'guest_name',
            'guest_phone',
            'guest_email',
            'party_size',
            'reservation_date',
            'reservation_time',
            'special_requests',
        }
        changing_details = any(field in attrs for field in detail_fields)
        if changing_details and instance.status not in self.EDITABLE_DETAIL_STATUSES:
            raise serializers.ValidationError(
                'Cannot edit booking details for reservations that are already seated or completed.'
            )

        new_date = attrs.get('reservation_date', instance.reservation_date)
        new_time = attrs.get('reservation_time', instance.reservation_time)
        schedule_changed = (
            'reservation_date' in attrs or 'reservation_time' in attrs
        ) and (new_date != instance.reservation_date or new_time != instance.reservation_time)

        if schedule_changed:
            branch = instance.branch
            is_staff_action = self.context.get('is_staff_action', False)
            validate_reservation_booking_allowed(
                branch,
                new_date,
                new_time,
                min_lead_minutes=(
                    0 if is_staff_action else MIN_BOOKING_LEAD_MINUTES
                ),
                enforce_advance_booking_limit=not is_staff_action,
            )
            assert_slot_has_capacity(
                branch,
                new_date,
                new_time,
                party_size=attrs.get('party_size', instance.party_size),
                duration_minutes=attrs.get('duration_minutes', instance.duration_minutes),
                exclude_id=instance.pk,
                table=attrs.get('table', instance.table),
                allow_without_tables=True,
            )

        table = attrs['table'] if 'table' in attrs else instance.table
        party_size = attrs.get('party_size', instance.party_size)
        if table is not None and party_size is not None:
            max_cap, min_cap = _table_capacity_bounds(table)
            if party_size > max_cap:
                raise serializers.ValidationError(
                    {
                        'table': (
                            f'Table {table.table_number} cannot accommodate '
                            f'{party_size} guests (max {max_cap}).'
                        )
                    }
                )
            if party_size < min_cap:
                raise serializers.ValidationError(
                    {
                        'table': (
                            f'Table {table.table_number} requires a minimum '
                            f'of {min_cap} guests.'
                        )
                    }
                )

        return attrs
