import re

from django.conf import settings
from rest_framework import serializers

from rb.models import Branch, Restaurant, User
from rb.reservation_utils import WEEKDAY_KEYS

SERVICE_MODE_KEYS = ('delivery', 'dine_in', 'takeaway', 'drive_through')
TIME_PATTERN = re.compile(r'^([01]\d|2[0-3]):[0-5]\d$')


def _format_restaurant_address(restaurant):
    parts = [
        restaurant.address_line1,
        restaurant.address_line2,
        restaurant.locality,
        restaurant.city,
        restaurant.state,
        restaurant.pincode,
    ]
    return ', '.join(part.strip() for part in parts if part and str(part).strip())


def _cuisine_types_to_string(cuisine_types):
    if not cuisine_types:
        return ''
    if isinstance(cuisine_types, list):
        return ', '.join(str(item).strip() for item in cuisine_types if str(item).strip())
    return str(cuisine_types)


def _string_to_cuisine_types(value):
    if not value:
        return []
    return [item.strip() for item in str(value).split(',') if item.strip()]


def _service_types_to_modes(service_types):
    types_set = set(service_types or [])
    return {mode: mode in types_set for mode in SERVICE_MODE_KEYS}


def _modes_to_service_types(modes):
    if not modes:
        return []
    return [mode for mode in SERVICE_MODE_KEYS if modes.get(mode)]


def _default_operating_hours():
    return {
        day: {'open': '10:00', 'close': '23:00', 'is_open': True}
        for day in WEEKDAY_KEYS
    }


def _normalize_operating_hours(hours):
    defaults = _default_operating_hours()
    if not hours:
        return defaults
    normalized = {}
    for day in WEEKDAY_KEYS:
        day_hours = hours.get(day) or {}
        normalized[day] = {
            'open': day_hours.get('open') or defaults[day]['open'],
            'close': day_hours.get('close') or defaults[day]['close'],
            'is_open': bool(day_hours.get('is_open', defaults[day]['is_open'])),
        }
    return normalized


class RestaurantSettingsSerializer(serializers.Serializer):
    id = serializers.IntegerField(read_only=True)
    name = serializers.CharField(max_length=200, required=False)
    cuisine_type = serializers.CharField(required=False, allow_blank=True)
    address = serializers.CharField(required=False, allow_blank=True)
    image = serializers.URLField(required=False, allow_blank=True, allow_null=True)
    operating_hours = serializers.DictField(required=False)
    service_modes = serializers.DictField(required=False)
    max_party_size = serializers.IntegerField(required=False, min_value=1)
    advance_booking_days = serializers.IntegerField(required=False, min_value=0)
    delivery_radius_km = serializers.IntegerField(required=False, allow_null=True, min_value=0)

    def to_representation(self, instance):
        return {
            'id': instance.id,
            'name': instance.name,
            'cuisine_type': _cuisine_types_to_string(instance.cuisine_types),
            'address': _format_restaurant_address(instance),
            'image': instance.logo or instance.banner or '',
            'operating_hours': _normalize_operating_hours(instance.operating_hours),
            'service_modes': _service_types_to_modes(instance.service_types),
            'max_party_size': instance.max_party_size,
            'advance_booking_days': instance.advance_booking_days,
            'delivery_radius_km': instance.delivery_radius_km,
        }

    def validate_operating_hours(self, value):
        if value is None:
            return value
        if not isinstance(value, dict):
            raise serializers.ValidationError('Operating hours must be an object.')
        errors = {}
        for day, day_hours in value.items():
            if day not in WEEKDAY_KEYS:
                errors[day] = 'Invalid day key.'
                continue
            if not isinstance(day_hours, dict):
                errors[day] = 'Day hours must be an object.'
                continue
            day_errors = {}
            for field in ('open', 'close'):
                if field in day_hours:
                    time_value = str(day_hours[field]).strip()
                    if not TIME_PATTERN.match(time_value):
                        day_errors[field] = 'Must be in HH:MM format.'
            if 'is_open' in day_hours and not isinstance(day_hours['is_open'], bool):
                day_errors['is_open'] = 'Must be a boolean.'
            if day_errors:
                errors[day] = day_errors
        if errors:
            raise serializers.ValidationError(errors)
        return value

    def validate_service_modes(self, value):
        if value is None:
            return value
        if not isinstance(value, dict):
            raise serializers.ValidationError('Service modes must be an object.')
        errors = {}
        for key, enabled in value.items():
            if key not in SERVICE_MODE_KEYS:
                errors[key] = 'Invalid service mode.'
                continue
            if not isinstance(enabled, bool):
                errors[key] = 'Must be a boolean.'
        if errors:
            raise serializers.ValidationError(errors)
        return value

    def update(self, instance, validated_data):
        if 'name' in validated_data:
            instance.name = validated_data['name'].strip()

        if 'cuisine_type' in validated_data:
            instance.cuisine_types = _string_to_cuisine_types(validated_data['cuisine_type'])

        if 'address' in validated_data:
            instance.address_line1 = validated_data['address'].strip()

        if 'image' in validated_data:
            instance.logo = validated_data['image'] or None

        if 'operating_hours' in validated_data:
            current = _normalize_operating_hours(instance.operating_hours)
            current.update(validated_data['operating_hours'])
            instance.operating_hours = current

        if 'service_modes' in validated_data:
            current_modes = _service_types_to_modes(instance.service_types)
            current_modes.update(validated_data['service_modes'])
            instance.service_types = _modes_to_service_types(current_modes)

        if 'max_party_size' in validated_data:
            instance.max_party_size = validated_data['max_party_size']

        if 'advance_booking_days' in validated_data:
            instance.advance_booking_days = validated_data['advance_booking_days']

        if 'delivery_radius_km' in validated_data:
            instance.delivery_radius_km = validated_data['delivery_radius_km']

        instance.save()
        return instance


class OwnerRestaurantListSerializer(serializers.ModelSerializer):
    branch_count = serializers.SerializerMethodField()

    class Meta:
        model = Restaurant
        fields = (
            'id',
            'name',
            'slug',
            'logo',
            'banner',
            'description',
            'approval_status',
            'cuisine_types',
            'service_types',
            'is_active',
            'city',
            'state',
            'branch_count',
        )

    def get_branch_count(self, obj):
        return obj.branches.count()


class OwnerRestaurantDetailSerializer(serializers.ModelSerializer):
    approved_by_name = serializers.SerializerMethodField()
    branch_count = serializers.SerializerMethodField()

    class Meta:
        model = Restaurant
        fields = (
            'id',
            'name',
            'slug',
            'logo',
            'banner',
            'description',
            'approval_status',
            'approved_at',
            'approved_by',
            'approved_by_name',
            'rejection_reason',
            'fssai_number',
            'gst_number',
            'pan_number',
            'cuisine_types',
            'service_types',
            'is_active',
            'city',
            'state',
            'avg_cost_for_two',
            'price_range',
            'operating_hours',
            'seating_capacity',
            'seating_type',
            'delivery_radius_km',
            'delivery_type',
            'google_maps_link',
            'restaurant_gallery',
            'food_gallery',
            'branch_count',
            'created_at',
        )
        read_only_fields = (
            'id',
            'name',
            'slug',
            'approval_status',
            'approved_at',
            'approved_by',
            'approved_by_name',
            'rejection_reason',
            'fssai_number',
            'gst_number',
            'pan_number',
            'branch_count',
            'created_at',
        )

    def get_approved_by_name(self, obj):
        if obj.approved_by_id:
            return obj.approved_by.full_name or obj.approved_by.username
        return None

    def get_branch_count(self, obj):
        return obj.branches.count()


class OwnerRestaurantUpdateSerializer(serializers.ModelSerializer):
    VALID_SERVICE_TYPES = frozenset({'delivery', 'dine_in', 'takeaway', 'drive_through'})

    class Meta:
        model = Restaurant
        fields = (
            'description',
            'logo',
            'banner',
            'cuisine_types',
            'service_types',
            'avg_cost_for_two',
            'price_range',
            'operating_hours',
            'seating_capacity',
            'seating_type',
            'delivery_radius_km',
            'delivery_type',
            'google_maps_link',
            'restaurant_gallery',
            'food_gallery',
        )

    def validate_service_types(self, value):
        if not value:
            raise serializers.ValidationError('Select at least one service type.')
        invalid = set(value) - self.VALID_SERVICE_TYPES
        if invalid:
            raise serializers.ValidationError(
                f'Invalid service types: {", ".join(sorted(invalid))}'
            )
        return value


class OwnerBranchSerializer(serializers.ModelSerializer):
    walkin_url = serializers.SerializerMethodField()

    class Meta:
        model = Branch
        fields = (
            'id',
            'name',
            'branch_code',
            'address_line1',
            'address_line2',
            'city',
            'state',
            'pincode',
            'phone',
            'email',
            'google_maps_link',
            'operating_hours',
            'is_primary',
            'is_active',
            'accepts_takeaway',
            'kiosk_upi_vpa',
            'walkin_qr_token',
            'walkin_url',
            'created_at',
        )
        read_only_fields = ('walkin_qr_token', 'walkin_url', 'created_at')

    def get_walkin_url(self, obj):
        base = getattr(settings, 'FRONTEND_URL', 'http://localhost:8080').rstrip('/')
        return f'{base}/walkin/{obj.walkin_qr_token}'


class OwnerBranchWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = Branch
        fields = (
            'name',
            'address_line1',
            'address_line2',
            'city',
            'state',
            'pincode',
            'phone',
            'email',
            'google_maps_link',
            'operating_hours',
            'is_active',
            'kiosk_upi_vpa',
        )

    def validate_name(self, value):
        name = (value or '').strip()
        if not name:
            raise serializers.ValidationError('Branch name is required.')
        return name
