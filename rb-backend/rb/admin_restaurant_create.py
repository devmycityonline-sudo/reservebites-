"""Super-admin creates a live partner restaurant (ADM-07 full onboarding)."""

from __future__ import annotations

import json
import os
import re
from decimal import Decimal

from django.conf import settings
from django.core.files.storage import default_storage
from django.db import transaction
from django.utils import timezone
from django.utils.text import slugify
from rest_framework import serializers

from rb.area_admin_utils import get_area_admin_for_restaurant
from rb.models import Branch, Notification, Restaurant, User

WEEKDAY_UI_TO_BACKEND = {
    'mon': 'monday',
    'tue': 'tuesday',
    'wed': 'wednesday',
    'thu': 'thursday',
    'fri': 'friday',
    'sat': 'saturday',
    'sun': 'sunday',
    'monday': 'monday',
    'tuesday': 'tuesday',
    'wednesday': 'wednesday',
    'thursday': 'thursday',
    'friday': 'friday',
    'saturday': 'saturday',
    'sunday': 'sunday',
}

SERVICE_TYPE_ALIASES = {
    'delivery': 'delivery',
    'dine-in': 'dine_in',
    'dine_in': 'dine_in',
    'takeaway': 'takeaway',
    'drive-through': 'drive_through',
    'drive_through': 'drive_through',
}


def _normalize_phone(value: str) -> str:
    digits = re.sub(r'\D', '', value or '')
    if len(digits) != 10:
        raise serializers.ValidationError('Phone must be exactly 10 digits.')
    return digits


def _parse_json(value, field_name: str):
    if isinstance(value, (dict, list)):
        return value
    try:
        return json.loads(value)
    except (TypeError, json.JSONDecodeError) as exc:
        raise serializers.ValidationError({field_name: 'Must be valid JSON.'}) from exc


def _normalize_operating_hours(raw) -> dict:
    data = _parse_json(raw, 'operating_hours')
    if not isinstance(data, dict):
        raise serializers.ValidationError({'operating_hours': 'Must be a JSON object.'})

    normalized: dict = {}
    for key, hours in data.items():
        day = WEEKDAY_UI_TO_BACKEND.get(str(key).strip().lower())
        if not day:
            continue
        if not isinstance(hours, dict):
            continue

        is_24 = bool(hours.get('is_24_hours'))
        slots = hours.get('slots')
        if isinstance(slots, list) or is_24:
            day_payload = {
                'is_open': bool(hours.get('is_open', True)),
            }
            if 'is_24_hours' in hours:
                day_payload['is_24_hours'] = is_24
            if isinstance(slots, list):
                normalized_slots = []
                for slot in slots:
                    if not isinstance(slot, dict):
                        continue
                    entry = {
                        'open': str(slot.get('open', '10:00'))[:5],
                        'close': str(slot.get('close', '23:00'))[:5],
                    }
                    if slot.get('closes_next_day'):
                        entry['closes_next_day'] = True
                    normalized_slots.append(entry)
                day_payload['slots'] = normalized_slots
            if hours.get('open'):
                day_payload['open'] = str(hours.get('open'))[:5]
            if hours.get('close'):
                day_payload['close'] = str(hours.get('close'))[:5]
            normalized[day] = day_payload
            continue

        normalized[day] = {
            'is_open': bool(hours.get('is_open', True)),
            'open': str(hours.get('open', '10:00'))[:5],
            'close': str(hours.get('close', '23:00'))[:5],
        }

    if not any(day_hours.get('is_open') for day_hours in normalized.values()):
        raise serializers.ValidationError({'operating_hours': 'At least one day must be open.'})

    # Validate flexible payloads with the shared util (rejects invalid slots).
    if any(
        bool(day.get('is_24_hours')) or isinstance(day.get('slots'), list)
        for day in normalized.values()
    ):
        from rb.operating_hours_utils import validate_operating_hours_payload

        try:
            return validate_operating_hours_payload(normalized)
        except ValueError as exc:
            detail = exc.args[0] if exc.args else 'Invalid operating hours.'
            raise serializers.ValidationError({'operating_hours': detail}) from exc

    return normalized


def _normalize_service_types(raw) -> list[str]:
    parsed = _parse_json(raw, 'service_types')
    if not isinstance(parsed, list):
        raise serializers.ValidationError({'service_types': 'Must be a JSON array.'})
    mapped = []
    for item in parsed:
        key = SERVICE_TYPE_ALIASES.get(str(item).strip().lower())
        if key and key not in mapped:
            mapped.append(key)
    if not mapped:
        raise serializers.ValidationError({'service_types': 'Select at least one service type.'})
    return mapped


def _unique_branch_code(name: str) -> str:
    base = slugify(name) or 'branch'
    code = base
    counter = 1
    while Branch.objects.filter(branch_code=code).exists():
        code = f'{base}-{counter}'
        counter += 1
    return code


def _save_restaurant_image(request, restaurant, upload, kind: str) -> str | None:
    if not upload:
        return None
    if not (upload.content_type or '').startswith('image/'):
        raise serializers.ValidationError({kind: 'File must be an image.'})
    ext = os.path.splitext(upload.name)[1].lower() or '.jpg'
    if ext not in {'.jpg', '.jpeg', '.png', '.webp', '.gif'}:
        ext = '.jpg'
    safe_name = slugify(os.path.splitext(upload.name)[0]) or kind
    slug = restaurant.slug or f'restaurant-{restaurant.id}'
    path = default_storage.save(
        f'restaurants/{restaurant.id}_{slug}/{kind}/{safe_name}{ext}',
        upload,
    )
    from rb.media_url_utils import save_media_storage_path

    return save_media_storage_path(path)


def _average_commission(commission_rates: dict | None, service_types: list[str]) -> Decimal:
    if not commission_rates:
        return Decimal('15.00')
    values = []
    for service in service_types:
        raw = commission_rates.get(service) or commission_rates.get(service.replace('_', '-'))
        if raw is None:
            continue
        try:
            values.append(Decimal(str(raw)))
        except Exception:
            continue
    if not values:
        return Decimal('15.00')
    return sum(values) / len(values)


class AdminRestaurantCreateSerializer(serializers.Serializer):
    restaurant_name = serializers.CharField(max_length=200)
    cuisine_types = serializers.CharField()
    address = serializers.CharField(max_length=255)
    city = serializers.CharField(max_length=100)
    state = serializers.CharField(max_length=100, required=False, allow_blank=True, default='')
    pincode = serializers.CharField(max_length=10, required=False, allow_blank=True, default='')
    latitude = serializers.DecimalField(max_digits=10, decimal_places=7)
    longitude = serializers.DecimalField(max_digits=10, decimal_places=7)
    phone = serializers.CharField(max_length=20)
    owner_name = serializers.CharField(max_length=150)
    owner_email = serializers.EmailField()
    operating_hours = serializers.CharField()
    service_types = serializers.CharField()
    commission_rates = serializers.CharField(required=False, allow_blank=True, default='{}')
    logo = serializers.ImageField(required=False, allow_null=True)
    cover = serializers.ImageField(required=False, allow_null=True)

    def validate_phone(self, value):
        return _normalize_phone(value)

    def validate_owner_email(self, value):
        return value.strip().lower()

    def validate(self, attrs):
        cuisines = _parse_json(attrs['cuisine_types'], 'cuisine_types')
        if not isinstance(cuisines, list) or not cuisines:
            raise serializers.ValidationError({'cuisine_types': 'Select at least one cuisine.'})
        attrs['cuisine_types'] = [str(c).strip() for c in cuisines if str(c).strip()]

        attrs['operating_hours'] = _normalize_operating_hours(attrs['operating_hours'])
        attrs['service_types'] = _normalize_service_types(attrs['service_types'])

        commission_raw = attrs.get('commission_rates') or '{}'
        commission = _parse_json(commission_raw, 'commission_rates')
        if not isinstance(commission, dict):
            raise serializers.ValidationError({'commission_rates': 'Must be a JSON object.'})
        attrs['commission_rates'] = commission
        from rb.branch_coords import branch_has_valid_coords

        class _Probe:
            latitude = attrs.get('latitude')
            longitude = attrs.get('longitude')

        if not branch_has_valid_coords(_Probe()):
            raise serializers.ValidationError({
                'latitude': 'Latitude and longitude are required for the branch map pin.',
            })
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        request = self.context['request']
        admin_user = request.user
        email = validated_data['owner_email']

        existing_user = User.objects.filter(email__iexact=email).first()
        if existing_user and existing_user.role != User.Role.RESTAURANT_OWNER:
            raise serializers.ValidationError(
                {'owner_email': 'Email is already registered for a different account type.'}
            )

        if existing_user:
            owner = existing_user
            owner.full_name = validated_data['owner_name']
            owner.phone = validated_data['phone']
            owner.is_active = True
            owner.save(update_fields=['full_name', 'phone', 'is_active'])
        else:
            owner = User.objects.create_user(
                username=email,
                email=email,
                full_name=validated_data['owner_name'],
                phone=validated_data['phone'],
                role=User.Role.RESTAURANT_OWNER,
                auth_provider=User.AuthProvider.EMAIL_OTP,
                is_active=True,
            )

        commission_rate = _average_commission(
            validated_data.get('commission_rates'),
            validated_data['service_types'],
        )
        now = timezone.now()

        restaurant = Restaurant.objects.create(
            owner=owner,
            name=validated_data['restaurant_name'],
            cuisine_types=validated_data['cuisine_types'],
            service_types=validated_data['service_types'],
            operating_hours=validated_data['operating_hours'],
            address_line1=validated_data['address'],
            city=validated_data['city'],
            state=validated_data.get('state') or '',
            pincode=validated_data.get('pincode') or '000000',
            commission_rate=commission_rate,
            approval_status=Restaurant.ApprovalStatus.APPROVED,
            is_active=True,
            submitted_at=now,
            approved_at=now,
            approved_by=admin_user,
        )

        logo_url = _save_restaurant_image(request, restaurant, validated_data.get('logo'), 'logo')
        cover_url = _save_restaurant_image(request, restaurant, validated_data.get('cover'), 'banner')
        update_fields = []
        if logo_url:
            restaurant.logo = logo_url
            update_fields.append('logo')
        if cover_url:
            restaurant.banner = cover_url
            update_fields.append('banner')
        if update_fields:
            restaurant.save(update_fields=update_fields)

        branch = Branch.objects.create(
            restaurant=restaurant,
            branch_code=_unique_branch_code(f"{restaurant.name} Main"),
            name=f'{restaurant.name} — Main Branch',
            address=validated_data['address'],
            address_line1=validated_data['address'],
            city=validated_data['city'],
            state=validated_data.get('state') or '',
            pincode=validated_data.get('pincode') or '000000',
            phone=validated_data['phone'],
            email=owner.email,
            latitude=validated_data['latitude'],
            longitude=validated_data['longitude'],
            operating_hours=validated_data['operating_hours'],
            is_primary=True,
            is_active=True,
        )

        from rb.device_provisioning_services import provision_new_branch

        provision_new_branch(branch, log_adjustments=True)

        from rb.saas_billing_services import create_trial_subscription

        create_trial_subscription(restaurant)

        area_admin = get_area_admin_for_restaurant(restaurant)
        if area_admin:
            restaurant.assigned_area_admin = area_admin
            restaurant.save(update_fields=['assigned_area_admin'])

        Notification.objects.create(
            user=owner,
            type=Notification.NotificationType.APPLICATION_APPROVED,
            title='Your restaurant is live!',
            message=f'{restaurant.name} was created by ReserveBites admin and is ready to use.',
            redirect_url='/restaurant-panel/dashboard',
        )

        return {
            'restaurant_id': restaurant.id,
            'branch_id': branch.id,
            'owner_id': owner.id,
            'approval_status': restaurant.approval_status,
            'name': restaurant.name,
        }
