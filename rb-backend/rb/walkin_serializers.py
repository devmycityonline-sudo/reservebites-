from django.conf import settings
from rest_framework import serializers

from rb.models import Branch, WalkInQueue
from rb.reservation_services import normalize_guest_phone
from rb.walkin_services import get_available_tables_for_party, position_in_waiting_line

WALKIN_MAX_PARTY_SIZE = 50
WALKIN_MAX_NOTES_LENGTH = 300


class PublicWalkInJoinSerializer(serializers.ModelSerializer):
    guest_latitude = serializers.FloatField(required=True, write_only=True)
    guest_longitude = serializers.FloatField(required=True, write_only=True)
    guest_accuracy_m = serializers.FloatField(required=False, allow_null=True, write_only=True)

    class Meta:
        model = WalkInQueue
        fields = (
            'guest_name',
            'guest_phone',
            'party_size',
            'notes',
            'token',
            'queue_position',
            'status',
            'estimated_wait',
            'joined_at',
            'guest_latitude',
            'guest_longitude',
            'guest_accuracy_m',
        )
        read_only_fields = (
            'token',
            'queue_position',
            'status',
            'estimated_wait',
            'joined_at',
        )

    def validate_party_size(self, value):
        if value < 1:
            raise serializers.ValidationError('Party size must be at least 1.')
        if value > WALKIN_MAX_PARTY_SIZE:
            raise serializers.ValidationError(
                f'Party size cannot exceed {WALKIN_MAX_PARTY_SIZE}.'
            )
        return value

    def validate_guest_name(self, value):
        name = (value or '').strip()
        if len(name) < 2:
            raise serializers.ValidationError('Name must be at least 2 characters.')
        if len(name) > 100:
            raise serializers.ValidationError('Name cannot exceed 100 characters.')
        if not any(ch.isalpha() for ch in name):
            raise serializers.ValidationError(
                'Enter a valid name (letters required, not numbers/symbols only).'
            )
        return name

    def validate_guest_phone(self, value):
        # Shared length/digit normalize first, then walk-in-only mobile prefix rule.
        digits = normalize_guest_phone(value)
        if digits[0] not in '6789':
            raise serializers.ValidationError(
                'Enter a valid 10-digit Indian mobile number (starting with 6–9).'
            )
        return digits

    def validate_notes(self, value):
        notes = (value or '').strip()
        if len(notes) > WALKIN_MAX_NOTES_LENGTH:
            raise serializers.ValidationError(
                f'Notes cannot exceed {WALKIN_MAX_NOTES_LENGTH} characters.'
            )
        return notes

    def create(self, validated_data):
        validated_data.pop('guest_latitude', None)
        validated_data.pop('guest_longitude', None)
        validated_data.pop('guest_accuracy_m', None)
        return super().create(validated_data)


class WalkInAssignedTableSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    table_number = serializers.CharField()
    floor_name = serializers.CharField(allow_null=True)
    capacity = serializers.IntegerField()
    qr_token = serializers.UUIDField(allow_null=True, required=False)


class WalkInAvailableTableSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    table_number = serializers.CharField()
    capacity = serializers.IntegerField()
    min_capacity = serializers.IntegerField()
    floor_name = serializers.CharField(allow_null=True)


def _serialize_assigned_table(table):
    if table is None:
        return None
    return {
        'id': table.id,
        'table_number': table.table_number,
        'floor_name': table.floor.name if table.floor_id else None,
        'capacity': table.capacity,
        'qr_token': str(table.qr_token) if table.qr_token else None,
    }


def _serialize_available_tables(branch, party_size):
    tables = get_available_tables_for_party(branch, party_size)
    return [
        {
            'id': table.id,
            'table_number': table.table_number,
            'capacity': table.capacity,
            'min_capacity': table.min_capacity,
            'floor_name': table.floor.name if table.floor_id else None,
        }
        for table in tables
    ]


class WalkInQueueSerializer(serializers.ModelSerializer):
    assigned_table = serializers.SerializerMethodField()
    available_tables = serializers.SerializerMethodField()
    position_in_line = serializers.SerializerMethodField()
    wait_minutes = serializers.SerializerMethodField()

    class Meta:
        model = WalkInQueue
        fields = (
            'id',
            'guest_name',
            'guest_phone',
            'party_size',
            'queue_position',
            'position_in_line',
            'status',
            'token',
            'notes',
            'assigned_table',
            'available_tables',
            'estimated_wait',
            'wait_minutes',
            'joined_at',
            'called_at',
            'seated_at',
        )

    def get_assigned_table(self, obj):
        return _serialize_assigned_table(obj.assigned_table)

    def get_available_tables(self, obj):
        if obj.status not in (WalkInQueue.Status.WAITING, WalkInQueue.Status.CALLED):
            return []
        return _serialize_available_tables(obj.branch, obj.party_size)

    def get_position_in_line(self, obj):
        return position_in_waiting_line(obj)

    def get_wait_minutes(self, obj):
        from django.utils import timezone

        if obj.status != WalkInQueue.Status.WAITING:
            return None
        delta = timezone.now() - obj.joined_at
        return max(0, int(delta.total_seconds() // 60))


class WalkInStatusSerializer(serializers.ModelSerializer):
    assigned_table = serializers.SerializerMethodField()
    position_in_line = serializers.SerializerMethodField()
    branch_walkin_token = serializers.SerializerMethodField()
    restaurant_name = serializers.SerializerMethodField()
    restaurant_slug = serializers.SerializerMethodField()
    branch_name = serializers.SerializerMethodField()
    latitude = serializers.SerializerMethodField()
    longitude = serializers.SerializerMethodField()
    restaurant_radius_m = serializers.SerializerMethodField()
    delivery_radius_km = serializers.SerializerMethodField()
    geofence_ready = serializers.SerializerMethodField()

    class Meta:
        model = WalkInQueue
        fields = (
            'token',
            'guest_name',
            'guest_phone',
            'party_size',
            'queue_position',
            'position_in_line',
            'status',
            'estimated_wait',
            'assigned_table',
            'joined_at',
            'called_at',
            'branch',
            'branch_walkin_token',
            'restaurant_name',
            'restaurant_slug',
            'branch_name',
            'latitude',
            'longitude',
            'restaurant_radius_m',
            'delivery_radius_km',
            'geofence_ready',
        )

    def get_assigned_table(self, obj):
        table = obj.assigned_table
        if table is None:
            return None
        return {
            'table_number': table.table_number,
            'floor_name': table.floor.name if table.floor_id else None,
            'qr_token': str(table.qr_token) if table.qr_token else None,
        }

    def get_position_in_line(self, obj):
        return position_in_waiting_line(obj)

    def get_branch_walkin_token(self, obj):
        return str(obj.branch.walkin_qr_token)

    def get_restaurant_name(self, obj):
        return obj.branch.restaurant.name

    def get_restaurant_slug(self, obj):
        return obj.branch.restaurant.slug

    def get_branch_name(self, obj):
        return obj.branch.name

    def _geofence(self, obj):
        from rb.delivery_zone_services import walkin_geofence_payload

        return walkin_geofence_payload(obj.branch, obj.branch.restaurant)

    def get_latitude(self, obj):
        return self._geofence(obj)['latitude']

    def get_longitude(self, obj):
        return self._geofence(obj)['longitude']

    def get_restaurant_radius_m(self, obj):
        return self._geofence(obj)['restaurant_radius_m']

    def get_delivery_radius_km(self, obj):
        return self._geofence(obj)['delivery_radius_km']

    def get_geofence_ready(self, obj):
        return self._geofence(obj)['geofence_ready']


class WalkInQueueActionSerializer(serializers.Serializer):
    action = serializers.ChoiceField(
        choices=['call', 'seat', 'cancel', 'no_show', 'merge_and_call'],
    )
    table_id = serializers.IntegerField(required=False)
    table_ids = serializers.ListField(
        child=serializers.IntegerField(),
        required=False,
        min_length=2,
        max_length=10,
    )
    primary_table_id = serializers.IntegerField(required=False)

    def validate(self, attrs):
        action = attrs['action']
        if action == 'call' and not attrs.get('table_id'):
            raise serializers.ValidationError({'table_id': 'table_id is required to assign a table.'})
        if action == 'merge_and_call':
            table_ids = attrs.get('table_ids') or []
            primary_id = attrs.get('primary_table_id')
            if len(table_ids) < 2:
                raise serializers.ValidationError({'table_ids': 'Select at least 2 tables to merge.'})
            if not primary_id:
                raise serializers.ValidationError({'primary_table_id': 'Primary table is required.'})
            if primary_id not in table_ids:
                raise serializers.ValidationError(
                    {'primary_table_id': 'Primary table must be included in table_ids.'}
                )
        return attrs


class PublicWalkInBranchSerializer(serializers.ModelSerializer):
    restaurant_name = serializers.CharField(source='restaurant.name', read_only=True)
    restaurant_slug = serializers.CharField(source='restaurant.slug', read_only=True)
    walkin_url = serializers.SerializerMethodField()
    latitude = serializers.SerializerMethodField()
    longitude = serializers.SerializerMethodField()
    restaurant_radius_m = serializers.SerializerMethodField()
    delivery_radius_km = serializers.SerializerMethodField()
    geofence_ready = serializers.SerializerMethodField()

    class Meta:
        model = Branch
        fields = (
            'id',
            'name',
            'restaurant_name',
            'restaurant_slug',
            'walkin_url',
            'walkin_qr_token',
            'latitude',
            'longitude',
            'restaurant_radius_m',
            'delivery_radius_km',
            'geofence_ready',
        )

    def get_walkin_url(self, obj):
        base = getattr(settings, 'FRONTEND_URL', 'http://localhost:8080').rstrip('/')
        return f'{base}/walkin/{obj.walkin_qr_token}'

    def _geofence(self, obj):
        from rb.delivery_zone_services import walkin_geofence_payload

        return walkin_geofence_payload(obj, obj.restaurant)

    def get_latitude(self, obj):
        return self._geofence(obj)['latitude']

    def get_longitude(self, obj):
        return self._geofence(obj)['longitude']

    def get_restaurant_radius_m(self, obj):
        return self._geofence(obj)['restaurant_radius_m']

    def get_delivery_radius_km(self, obj):
        return self._geofence(obj)['delivery_radius_km']

    def get_geofence_ready(self, obj):
        return self._geofence(obj)['geofence_ready']


def get_branch_walkin_url(branch):
    base = getattr(settings, 'FRONTEND_URL', 'http://localhost:8080').rstrip('/')
    return f'{base}/walkin/{branch.walkin_qr_token}'
