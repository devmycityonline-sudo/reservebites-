import re
from decimal import Decimal

from django.conf import settings
from django.utils import timezone
from rest_framework import serializers

from rb.media_url_utils import build_media_absolute_url, normalize_media_storage_path
from rb.models import Branch, Restaurant, Table, User
from rb.reservation_utils import WEEKDAY_KEYS

SERVICE_MODE_KEYS = ('delivery', 'dine_in', 'takeaway', 'drive_through')
TIME_PATTERN = re.compile(r'^([01]\d|2[0-3]):[0-5]\d$')
NOTIFICATION_PREF_KEYS = (
    'new_order_push',
    'kitchen_delay_alerts',
    'reservation_reminders',
    'daily_summary_email',
)


def default_owner_notification_preferences():
    return {
        'new_order_push': True,
        'kitchen_delay_alerts': True,
        'reservation_reminders': True,
        'daily_summary_email': False,
    }


def _mask_bank_account(value):
    raw = str(value or '').strip()
    if not raw:
        return ''
    if len(raw) <= 4:
        return '*' * len(raw)
    return '*' * (len(raw) - 4) + raw[-4:]


def _normalize_notification_preferences(value):
    defaults = default_owner_notification_preferences()
    if not value:
        return defaults
    normalized = {**defaults}
    for key in NOTIFICATION_PREF_KEYS:
        if key in value:
            normalized[key] = bool(value[key])
    return normalized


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


def _is_flexible_operating_day(day_hours):
    """True when a day uses multi-slot / 24h shape (must never be collapsed to legacy)."""
    if not isinstance(day_hours, dict):
        return False
    if bool(day_hours.get('is_24_hours')):
        return True
    return isinstance(day_hours.get('slots'), list)


def _normalize_flexible_operating_day(day_hours):
    """Preserve flexible day payload; never drop slots / is_24_hours / closes_next_day."""
    normalized = {
        'is_open': bool(day_hours.get('is_open', True)),
    }
    if 'is_24_hours' in day_hours:
        normalized['is_24_hours'] = bool(day_hours.get('is_24_hours'))

    slots = day_hours.get('slots')
    if isinstance(slots, list):
        normalized_slots = []
        for slot in slots:
            if not isinstance(slot, dict):
                continue
            entry = {
                'open': str(slot.get('open') or '')[:5],
                'close': str(slot.get('close') or '')[:5],
            }
            if slot.get('closes_next_day'):
                entry['closes_next_day'] = True
            normalized_slots.append(entry)
        normalized['slots'] = normalized_slots

    # Optional legacy display hints if present — do not invent them.
    if day_hours.get('open'):
        normalized['open'] = str(day_hours.get('open'))[:5]
    if day_hours.get('close'):
        normalized['close'] = str(day_hours.get('close'))[:5]
    return normalized


def _normalize_operating_hours(hours):
    """
    Normalize restaurant settings hours for read/write.

    Legacy single-range days stay legacy. Flexible multi-window days keep their
    slots array — never downgrade flexible → single open/close.
    """
    defaults = _default_operating_hours()
    if not hours:
        return defaults
    if not isinstance(hours, dict):
        return defaults
    normalized = {}
    for day in WEEKDAY_KEYS:
        day_hours = hours.get(day) or {}
        if not isinstance(day_hours, dict):
            day_hours = {}
        if _is_flexible_operating_day(day_hours):
            normalized[day] = _normalize_flexible_operating_day(day_hours)
        else:
            normalized[day] = {
                'open': day_hours.get('open') or defaults[day]['open'],
                'close': day_hours.get('close') or defaults[day]['close'],
                'is_open': bool(day_hours.get('is_open', defaults[day]['is_open'])),
            }
    return normalized


def _merge_operating_hours(current, incoming):
    """
    Merge a settings PATCH into existing hours without downgrading flexible days.

    If the DB already has multi-window slots for a day and the incoming payload is
    legacy-only (typical of the current Settings UI), keep the existing flexible day.
    """
    merged = _normalize_operating_hours(current)
    if not isinstance(incoming, dict):
        return merged

    defaults = _default_operating_hours()
    for day, day_hours in incoming.items():
        if day not in WEEKDAY_KEYS or not isinstance(day_hours, dict):
            continue
        existing = merged.get(day) or {}
        incoming_flexible = _is_flexible_operating_day(day_hours)
        existing_flexible = _is_flexible_operating_day(existing)

        if existing_flexible and not incoming_flexible:
            # Never destroy multi-window data via a legacy single-range write.
            continue

        if incoming_flexible:
            merged[day] = _normalize_flexible_operating_day(day_hours)
        else:
            merged[day] = {
                'open': day_hours.get('open') or existing.get('open') or defaults[day]['open'],
                'close': day_hours.get('close') or existing.get('close') or defaults[day]['close'],
                'is_open': bool(day_hours.get('is_open', existing.get('is_open', True))),
            }
    return merged


class RestaurantSettingsSerializer(serializers.Serializer):
    id = serializers.IntegerField(read_only=True)
    name = serializers.CharField(max_length=200, required=False)
    cuisine_type = serializers.CharField(required=False, allow_blank=True)
    address = serializers.CharField(required=False, allow_blank=True, max_length=255)
    image = serializers.CharField(required=False, allow_blank=True, allow_null=True)
    operating_hours = serializers.DictField(required=False)
    service_modes = serializers.DictField(required=False)
    max_party_size = serializers.IntegerField(required=False, min_value=1)
    advance_booking_days = serializers.IntegerField(required=False, min_value=0)
    max_seats_per_table = serializers.IntegerField(required=False, min_value=1)
    tables_over_max_seats_count = serializers.IntegerField(read_only=True)
    delivery_radius_km = serializers.DecimalField(
        required=False,
        allow_null=True,
        max_digits=5,
        decimal_places=2,
        min_value=Decimal('0.01'),
        max_value=Decimal('50'),
    )
    restaurant_radius_m = serializers.IntegerField(
        required=False,
        allow_null=True,
        min_value=1,
        max_value=50000,
    )
    minimum_order_amount = serializers.DecimalField(
        required=False, max_digits=10, decimal_places=2, min_value=0
    )
    is_temporarily_closed = serializers.BooleanField(required=False)
    temporarily_closed_until = serializers.DateTimeField(required=False, allow_null=True)
    payout_details = serializers.DictField(required=False)
    notification_preferences = serializers.DictField(required=False)

    def to_representation(self, instance):
        request = self.context.get('request')
        image_source = instance.logo or instance.banner or ''
        from rb.restaurant_closure_utils import clear_expired_temporary_closure

        clear_expired_temporary_closure(instance)
        return {
            'id': instance.id,
            'name': instance.name,
            'cuisine_type': _cuisine_types_to_string(instance.cuisine_types),
            'address': (instance.address_line1 or '').strip(),
            'image': build_media_absolute_url(request, image_source) if image_source else '',
            'operating_hours': _normalize_operating_hours(instance.operating_hours),
            'service_modes': _service_types_to_modes(instance.service_types),
            'is_temporarily_closed': instance.is_temporarily_closed,
            'temporarily_closed_until': instance.temporarily_closed_until,
            'max_party_size': instance.max_party_size,
            'advance_booking_days': instance.advance_booking_days,
            'max_seats_per_table': instance.max_seats_per_table,
            'tables_over_max_seats_count': (
                Table.objects.filter(
                    branch__restaurant=instance,
                    is_active=True,
                    capacity__gt=instance.max_seats_per_table,
                ).count()
            ),
            'delivery_radius_km': (
                float(instance.delivery_radius_km)
                if instance.delivery_radius_km is not None
                else None
            ),
            'restaurant_radius_m': instance.restaurant_radius_m,
            'minimum_order_amount': instance.minimum_order_amount,
            'payout_details': {
                'bank_account_number_masked': _mask_bank_account(instance.bank_account_number),
                'bank_account_number': instance.bank_account_number or '',
                'ifsc_code': instance.ifsc_code or '',
                'account_holder_name': instance.account_holder_name or '',
                'pan_number': instance.pan_number or '',
                'bank_name': instance.bank_name or '',
            },
            'notification_preferences': _normalize_notification_preferences(
                instance.owner_notification_preferences
            ),
        }

    def validate_operating_hours(self, value):
        if value is None:
            return value
        if not isinstance(value, dict):
            raise serializers.ValidationError('Operating hours must be an object.')

        # Flexible multi-window / overnight / 24h payloads use the shared validator.
        if any(_is_flexible_operating_day(day) for day in value.values()):
            from rb.operating_hours_utils import validate_operating_hours_payload

            try:
                return validate_operating_hours_payload(value)
            except ValueError as exc:
                detail = exc.args[0] if exc.args else 'Invalid operating hours.'
                raise serializers.ValidationError(detail) from exc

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
            if day_hours.get('is_open', True):
                open_t = str(day_hours.get('open') or '').strip()
                close_t = str(day_hours.get('close') or '').strip()
                if open_t and close_t and close_t <= open_t:
                    day_errors['close'] = (
                        f'{day}: closing time must be after opening time.'
                    )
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

    def validate_notification_preferences(self, value):
        if value is None:
            return value
        if not isinstance(value, dict):
            raise serializers.ValidationError('Notification preferences must be an object.')
        errors = {}
        for key, enabled in value.items():
            if key not in NOTIFICATION_PREF_KEYS:
                errors[key] = 'Invalid notification preference.'
                continue
            if not isinstance(enabled, bool):
                errors[key] = 'Must be a boolean.'
        if errors:
            raise serializers.ValidationError(errors)
        return value

    def validate_payout_details(self, value):
        if value is None:
            return value
        if not isinstance(value, dict):
            raise serializers.ValidationError('Payout details must be an object.')
        allowed = {
            'bank_account_number',
            'ifsc_code',
            'account_holder_name',
            'pan_number',
            'bank_name',
        }
        errors = {}
        for key in value:
            if key not in allowed:
                errors[key] = 'Invalid payout field.'
        if errors:
            raise serializers.ValidationError(errors)
        return value

    def validate(self, attrs):
        is_closed = attrs.get('is_temporarily_closed')
        until = attrs.get('temporarily_closed_until')
        if is_closed and until and until <= timezone.now():
            raise serializers.ValidationError(
                {'temporarily_closed_until': 'Reopen time must be in the future.'}
            )
        if is_closed is False:
            attrs['temporarily_closed_until'] = None

        instance = self.instance
        modes = _service_types_to_modes(instance.service_types if instance else [])
        if 'service_modes' in attrs and isinstance(attrs['service_modes'], dict):
            modes.update(attrs['service_modes'])
        radius = attrs['delivery_radius_km'] if 'delivery_radius_km' in attrs else (
            instance.delivery_radius_km if instance else None
        )
        # Delivery is on but radius missing — default instead of blocking Save Settings.
        if modes.get('delivery') and (radius is None or float(radius) < 0.01):
            attrs['delivery_radius_km'] = Decimal('7.00')
        return attrs

    def update(self, instance, validated_data):
        sync_service_flags = False
        sync_delivery_radius = False
        sync_primary_branch_hours = False

        if 'name' in validated_data:
            instance.name = validated_data['name']

        if 'cuisine_type' in validated_data:
            instance.cuisine_types = _string_to_cuisine_types(validated_data['cuisine_type'])

        if 'address' in validated_data:
            new_address = (validated_data['address'] or '').strip()
            # Ignore legacy clients re-posting the old formatted full address string.
            if new_address != _format_restaurant_address(instance):
                instance.address_line1 = new_address

        if 'image' in validated_data:
            image_value = validated_data['image'] or None
            if isinstance(image_value, str):
                image_value = image_value.strip()
                # Accept absolute URLs or /media/... paths from the settings GET payload.
                if image_value.startswith('/media/'):
                    image_value = image_value[len('/media/'):]
                elif image_value.startswith('media/'):
                    image_value = image_value[len('media/'):]
            instance.logo = normalize_media_storage_path(image_value) if image_value else None

        if 'operating_hours' in validated_data:
            incoming_hours = validated_data['operating_hours']
            instance.operating_hours = _merge_operating_hours(
                instance.operating_hours,
                incoming_hours,
            )
            # Sync primary only for flexible writes (new Settings UI). Never push a
            # legacy single-range attempt that was blocked by the no-downgrade merge.
            sync_primary_branch_hours = isinstance(incoming_hours, dict) and any(
                _is_flexible_operating_day(day)
                for day in incoming_hours.values()
                if isinstance(day, dict)
            )

        if 'service_modes' in validated_data:
            current_modes = _service_types_to_modes(instance.service_types)
            current_modes.update(validated_data['service_modes'])
            instance.service_types = _modes_to_service_types(current_modes)
            sync_service_flags = True

        if 'max_party_size' in validated_data:
            instance.max_party_size = validated_data['max_party_size']

        if 'advance_booking_days' in validated_data:
            instance.advance_booking_days = validated_data['advance_booking_days']

        if 'max_seats_per_table' in validated_data:
            instance.max_seats_per_table = validated_data['max_seats_per_table']

        if 'delivery_radius_km' in validated_data:
            instance.delivery_radius_km = validated_data['delivery_radius_km']
            sync_delivery_radius = validated_data['delivery_radius_km'] is not None

        if 'restaurant_radius_m' in validated_data:
            instance.restaurant_radius_m = validated_data['restaurant_radius_m']

        if 'minimum_order_amount' in validated_data:
            instance.minimum_order_amount = validated_data['minimum_order_amount']

        if 'is_temporarily_closed' in validated_data:
            instance.is_temporarily_closed = validated_data['is_temporarily_closed']

        if 'temporarily_closed_until' in validated_data:
            instance.temporarily_closed_until = validated_data['temporarily_closed_until']

        payout_details = validated_data.get('payout_details')
        if payout_details:
            if 'bank_account_number' in payout_details:
                instance.bank_account_number = str(payout_details['bank_account_number']).strip()
            if 'ifsc_code' in payout_details:
                instance.ifsc_code = str(payout_details['ifsc_code']).strip().upper()
            if 'account_holder_name' in payout_details:
                instance.account_holder_name = str(payout_details['account_holder_name']).strip()
            if 'pan_number' in payout_details:
                instance.pan_number = str(payout_details['pan_number']).strip().upper()
            if 'bank_name' in payout_details:
                instance.bank_name = str(payout_details['bank_name']).strip()

        notification_preferences = validated_data.get('notification_preferences')
        if notification_preferences is not None:
            current = _normalize_notification_preferences(instance.owner_notification_preferences)
            current.update(notification_preferences)
            instance.owner_notification_preferences = current

        instance.save()

        if sync_primary_branch_hours:
            # Settings hours are restaurant-wide defaults: push to every branch so
            # "Import from operating hours" on any branch matches what the owner set.
            instance.branches.filter(is_warehouse=False).update(
                operating_hours=instance.operating_hours,
            )

        if sync_service_flags:
            from rb.restaurant_service_sync import sync_branch_service_flags

            sync_branch_service_flags(instance)

        if sync_delivery_radius:
            # Keep branch geofence in sync so checkout uses the restaurant radius.
            instance.branches.update(delivery_radius_km=instance.delivery_radius_km)

        return instance


class OwnerRestaurantListSerializer(serializers.ModelSerializer):
    branch_count = serializers.SerializerMethodField()
    logo = serializers.SerializerMethodField()
    banner = serializers.SerializerMethodField()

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

    def get_logo(self, obj):
        return build_media_absolute_url(self.context.get('request'), obj.logo) or ''

    def get_banner(self, obj):
        return build_media_absolute_url(self.context.get('request'), obj.banner) or ''


class OwnerRestaurantDetailSerializer(serializers.ModelSerializer):
    approved_by_name = serializers.SerializerMethodField()
    branch_count = serializers.SerializerMethodField()
    logo = serializers.SerializerMethodField()
    banner = serializers.SerializerMethodField()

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

    def get_logo(self, obj):
        return build_media_absolute_url(self.context.get('request'), obj.logo) or ''

    def get_banner(self, obj):
        return build_media_absolute_url(self.context.get('request'), obj.banner) or ''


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

    def validate_logo(self, value):
        if not value:
            return value
        return normalize_media_storage_path(value)

    def validate_banner(self, value):
        if not value:
            return value
        return normalize_media_storage_path(value)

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
    menu_url = serializers.SerializerMethodField()
    kiosk_qty = serializers.SerializerMethodField()
    pos_qty = serializers.SerializerMethodField()
    kds_qty = serializers.SerializerMethodField()
    monthly_device_cost = serializers.SerializerMethodField()

    class Meta:
        model = Branch
        fields = (
            'id',
            'name',
            'branch_code',
            'address_line1',
            'address_line2',
            'locality',
            'city',
            'state',
            'pincode',
            'phone',
            'email',
            'google_maps_link',
            'latitude',
            'longitude',
            'delivery_radius_km',
            'operating_hours',
            'is_primary',
            'is_active',
            'is_warehouse',
            'accepts_takeaway',
            'kiosk_upi_vpa',
            'walkin_qr_token',
            'walkin_url',
            'menu_url',
            'kiosk_qty',
            'pos_qty',
            'kds_qty',
            'monthly_device_cost',
            'created_at',
        )
        read_only_fields = ('walkin_qr_token', 'walkin_url', 'menu_url', 'created_at')

    def get_walkin_url(self, obj):
        base = getattr(settings, 'FRONTEND_URL', 'http://localhost:8080').rstrip('/')
        return f'{base}/walkin/{obj.walkin_qr_token}'

    def get_menu_url(self, obj):
        base = getattr(settings, 'FRONTEND_URL', 'http://localhost:8080').rstrip('/')
        slug = getattr(obj.restaurant, 'slug', None) or str(obj.restaurant_id)
        return f'{base}/digital-menu/{slug}?branch={obj.id}'

    def _device_summary(self, obj):
        # Per-request dedup only (same branch, multiple SerializerMethodFields).
        # Cost is computed live from get_solo() + allocations — not persisted on Branch.
        cached = getattr(obj, '_device_summary_cache', None)
        if cached is not None:
            return cached
        from rb.device_provisioning_serializers import serialize_branch_device_summary

        summary = serialize_branch_device_summary(obj)
        obj._device_summary_cache = summary
        return summary

    def get_kiosk_qty(self, obj):
        return self._device_summary(obj)['kiosk_qty']

    def get_pos_qty(self, obj):
        return self._device_summary(obj)['pos_qty']

    def get_kds_qty(self, obj):
        return self._device_summary(obj)['kds_qty']

    def get_monthly_device_cost(self, obj):
        return self._device_summary(obj)['monthly_cost']


class OwnerBranchWriteSerializer(serializers.ModelSerializer):
    kiosk_qty = serializers.IntegerField(required=False, min_value=1, write_only=True)
    pos_qty = serializers.IntegerField(required=False, min_value=1, write_only=True)
    kds_qty = serializers.IntegerField(required=False, min_value=1, write_only=True)
    locality = serializers.CharField(
        required=True,
        allow_blank=True,
        max_length=100,
        error_messages={'required': 'Area / locality is required.'},
    )

    class Meta:
        model = Branch
        fields = (
            'name',
            'address_line1',
            'address_line2',
            'locality',
            'city',
            'state',
            'pincode',
            'phone',
            'email',
            'google_maps_link',
            'latitude',
            'longitude',
            'delivery_radius_km',
            'operating_hours',
            'is_active',
            'is_warehouse',
            'kiosk_upi_vpa',
            'kiosk_qty',
            'pos_qty',
            'kds_qty',
        )

    def validate_name(self, value):
        name = (value or '').strip()
        if not name:
            raise serializers.ValidationError('Branch name is required.')
        return name

    def validate_locality(self, value):
        locality = (value or '').strip()
        if not locality:
            raise serializers.ValidationError('Area / locality is required.')
        if not re.match(r'^[a-zA-Z0-9\s\-,\.]+$', locality):
            raise serializers.ValidationError(
                'Area / locality may only contain letters, numbers, spaces, hyphens, commas, and periods.',
            )
        return locality

    def validate_phone(self, value):
        """Optional outlet phone — when provided, must be a valid 10-digit Indian mobile."""
        raw = (value or '').strip()
        if not raw:
            return ''
        from rb.reservation_services import normalize_guest_phone

        return normalize_guest_phone(raw)

    def validate_is_warehouse(self, value):
        if not value:
            return False
        return value

    def validate(self, attrs):
        lat = attrs.get('latitude', getattr(self.instance, 'latitude', None) if self.instance else None)
        lng = attrs.get('longitude', getattr(self.instance, 'longitude', None) if self.instance else None)
        if (lat is None) ^ (lng is None):
            raise serializers.ValidationError(
                'Both latitude and longitude are required when setting branch coordinates.',
            )
        if lat is not None and lng is not None:
            try:
                lat_f = float(lat)
                lng_f = float(lng)
            except (TypeError, ValueError):
                lat_f = None
                lng_f = None
            # Catch duplicated-latitude pins (common laptop Wi‑Fi glitch in India).
            if (
                lat_f is not None
                and lng_f is not None
                and 6 <= lat_f <= 38
                and 6 <= lng_f <= 38
                and abs(lat_f - lng_f) < 2
            ):
                raise serializers.ValidationError(
                    {
                        'longitude': (
                            'Longitude looks invalid (almost the same as latitude). '
                            'For Ahmedabad it should be around 72.x — set location on a phone with GPS.'
                        )
                    }
                )
        is_warehouse = attrs.get(
            'is_warehouse',
            getattr(self.instance, 'is_warehouse', False) if self.instance else False,
        )
        if is_warehouse and attrs.get('is_primary', getattr(self.instance, 'is_primary', False) if self.instance else False):
            raise serializers.ValidationError(
                {'is_warehouse': 'A warehouse branch cannot be the primary customer-facing branch.'},
            )

        from rb.india_pincode_lookup import assert_branch_address_geo_or_raise

        assert_branch_address_geo_or_raise(attrs, self.instance)

        is_warehouse = attrs.get(
            'is_warehouse',
            getattr(self.instance, 'is_warehouse', False) if self.instance else False,
        )
        if not is_warehouse:
            from rb.branch_coords import branch_has_valid_coords

            class _Probe:
                pass

            probe = _Probe()
            probe.latitude = lat
            probe.longitude = lng
            if not branch_has_valid_coords(probe):
                raise serializers.ValidationError({
                    'latitude': 'Set the branch location on the map before saving.',
                })
        return attrs

    def validate_operating_hours(self, value):
        if value is None:
            return value
        from rb.operating_hours_utils import validate_operating_hours_payload

        try:
            return validate_operating_hours_payload(value)
        except ValueError as exc:
            detail = exc.args[0] if exc.args else 'Invalid operating hours.'
            raise serializers.ValidationError(detail) from exc
