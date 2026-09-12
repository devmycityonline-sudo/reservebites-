import json
import logging
import re
import string

from decimal import Decimal

from django.conf import settings
from django.contrib.auth import authenticate, get_user_model
from django.core.files.storage import default_storage
from django.db import transaction
from django.utils import timezone
from django.utils.text import slugify
from rest_framework import serializers
from rest_framework.exceptions import AuthenticationFailed, PermissionDenied, ValidationError
from rest_framework_simplejwt.tokens import RefreshToken

from rb.auth_constants import ACCOUNT_SUSPENDED_MESSAGE, assert_user_account_active
from rb.auth_utils import (
    build_auth_user_response,
    check_owner_can_login,
    get_owner_primary_restaurant,
    owner_approval_payload,
)
from rb.area_admin_utils import get_area_admin_for_restaurant
from rb.email_service import send_branded_email
from rb.otp_delivery import deliver_otp_email, generate_otp_code
from rb.email_role_utils import (
    assert_user_matches_portal,
    email_registered_message,
    get_user_by_email,
    normalize_email,
    validate_admin_email,
    validate_email_available_for_role,
    validate_email_for_portal,
    validate_email_registered_for_portal,
)
from rb.models import AreaAdmin, Branch, CustomerAddress, CustomerProfile, OTP, Permission, Restaurant, Role, Notification
from rb.storage_paths import restaurant_folder

User = get_user_model()
logger = logging.getLogger(__name__)


def _normalize_otp(value):
    digits = re.sub(r'\D', '', str(value).strip())
    if len(digits) != 6:
        raise serializers.ValidationError('OTP must be exactly 6 digits.')
    return digits


def _find_valid_otp(email, otp_received):
    email = email.lower().strip()
    otp_received = _normalize_otp(otp_received)

    for candidate in OTP.objects.filter(email__iexact=email, is_used=False).order_by('-created_at'):
        if str(candidate.otp).strip() == otp_received:
            if candidate.expires_at < timezone.now():
                raise serializers.ValidationError({'otp': 'OTP has expired. Request a new code.'})
            return candidate

    if OTP.objects.filter(email__iexact=email, otp=otp_received, is_used=True).exists():
        raise serializers.ValidationError({
            'otp': 'This code was already used. Click Resend OTP for a new one.',
        })

    raise serializers.ValidationError({'otp': 'Invalid OTP.'})


def _lock_otp_for_use(otp_record):
    locked = OTP.objects.select_for_update().get(pk=otp_record.pk)
    if locked.is_used:
        raise ValidationError({'otp': 'This code was already used. Click Resend OTP for a new one.'})
    if locked.expires_at < timezone.now():
        raise ValidationError({'otp': 'OTP has expired. Request a new code.'})
    return locked


def verify_and_consume_owner_otp(email, otp):
    """Verify and consume an OTP without issuing JWT (e.g. view-token recovery)."""
    otp_record = _find_valid_otp(email, otp)
    with transaction.atomic():
        locked_otp = _lock_otp_for_use(otp_record)
        locked_otp.is_used = True
        locked_otp.save(update_fields=['is_used'])


def _customer_verify_is_new_user(user):
    """True only for accounts created within 24h that have not finished onboarding."""
    profile, _ = CustomerProfile.objects.get_or_create(user=user)
    grace = timezone.timedelta(hours=24)
    recently_created = (timezone.now() - user.created_at) <= grace
    cuisines = profile.cuisine_preferences or []
    onboarding_incomplete = not (profile.preferred_city or '').strip() or not cuisines
    return recently_created and onboarding_incomplete


def build_login_response(user, *, is_new_user=False):
    assert_user_account_active(user)
    refresh = RefreshToken.for_user(user)
    return {
        'access': str(refresh.access_token),
        'refresh': str(refresh),
        'user': build_auth_user_response(user),
        'is_new_user': is_new_user,
    }


class PermissionSerializer(serializers.ModelSerializer):
    class Meta:
        model = Permission
        fields = ['id', 'name', 'codename', 'description', 'applicable_panels', 'created_at']

    def validate_applicable_panels(self, value):
        from rb.access_control import PANEL_CHOICES, panels_for_codename
        if not value:
            codename = (self.initial_data.get('codename') or '').strip()
            if codename:
                return panels_for_codename(codename)
            return value
        invalid = [p for p in value if p not in PANEL_CHOICES]
        if invalid:
            raise ValidationError(f'Invalid panels: {", ".join(invalid)}')
        return value


class RoleSerializer(serializers.ModelSerializer):
    permissions = PermissionSerializer(many=True, read_only=True)
    permission_ids = serializers.PrimaryKeyRelatedField(
        many=True,
        write_only=True,
        source='permissions',
        queryset=Permission.objects.all(),
        required=False,
    )
    user_count = serializers.SerializerMethodField()

    class Meta:
        model = Role
        fields = [
            'id', 'name', 'slug', 'description', 'panel',
            'permissions', 'permission_ids', 'created_at', 'user_count',
        ]
        read_only_fields = ['slug']

    def get_user_count(self, obj):
        return User.objects.filter(role=obj.slug).count()

    def validate(self, attrs):
        from rb.access_control import validate_role_permissions

        panel = attrs.get('panel', getattr(self.instance, 'panel', None))
        permissions = attrs.get('permissions')
        if permissions is not None:
            validate_role_permissions(panel, permissions)
        return attrs


class BranchSerializer(serializers.ModelSerializer):
    class Meta:
        model = Branch
        fields = [
            'id', 'name', 'branch_code', 'address', 'city',
            'state', 'pincode', 'phone', 'is_active', 'created_at',
        ]


class CustomerRegisterSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ['full_name', 'email', 'phone']

    def validate_email(self, value):
        return validate_email_available_for_role(value, User.Role.CUSTOMER)

    def create(self, validated_data):
        email = validated_data['email']
        user = User.objects.create_user(
            username=email,
            email=email,
            full_name=validated_data['full_name'],
            phone=validated_data.get('phone'),
            role=User.Role.CUSTOMER,
            auth_provider=User.AuthProvider.EMAIL_OTP,
        )
        try:
            send_branded_email(
                subject=f'Welcome to ReserveBites, {user.full_name}!',
                template_name='welcome',
                context={
                    'recipient_name': user.full_name,
                    'recipient_email': user.email,
                },
                recipient_list=[email],
            )
        except Exception:
            pass
        return user


class SendOTPSerializer(serializers.Serializer):
    email = serializers.EmailField()

    def validate_email(self, value):
        email = normalize_email(value)
        portal_role = self.context.get('portal_role')
        if portal_role and self.context.get('require_existing_user'):
            return validate_email_registered_for_portal(
                email,
                portal_role,
                not_found_message=self.context.get('not_found_message'),
            )
        if portal_role:
            validate_email_for_portal(email, portal_role)
        return email

    def create(self, validated_data):
        email = validated_data['email'].lower().strip()
        otp_code = generate_otp_code()
        expires_at = timezone.now() + timezone.timedelta(minutes=10)

        # Invalidate older unused OTPs so only the latest email code is valid.
        OTP.objects.filter(email__iexact=email, is_used=False).update(is_used=True)

        otp_record = OTP.objects.create(
            email=email,
            otp=otp_code,
            expires_at=expires_at,
        )

        user = User.objects.filter(email__iexact=email).first()
        recipient_name = user.full_name if user else email.split('@')[0]

        try:
            deliver_otp_email(
                email=email,
                otp_code=otp_code,
                subject=f'{otp_code} is your ReserveBites verification code',
                recipient_name=recipient_name,
            )
        except Exception as exc:
            otp_record.delete()
            logger.exception('Failed to send OTP email to %s', email)
            raise serializers.ValidationError({
                'email': 'Failed to send OTP email. Please try again later.',
            }) from exc

        return {'detail': 'OTP sent to email'}


class VerifyOTPSerializer(serializers.Serializer):
    email = serializers.EmailField()
    otp = serializers.CharField(max_length=6, min_length=6)

    def validate_email(self, value):
        email = normalize_email(value)
        portal_role = self.context.get('portal_role')
        if portal_role and self.context.get('require_existing_user'):
            return validate_email_registered_for_portal(
                email,
                portal_role,
                not_found_message=self.context.get('not_found_message'),
            )
        if portal_role:
            validate_email_for_portal(email, portal_role)
        return email

    def validate_otp(self, value):
        return _normalize_otp(value)

    def validate(self, attrs):
        email = attrs['email']
        otp_record = _find_valid_otp(email, attrs['otp'])
        attrs['otp_record'] = otp_record
        attrs['email'] = email
        return attrs

    def create(self, validated_data):
        otp_record = validated_data['otp_record']
        email = validated_data['email']

        with transaction.atomic():
            locked_otp = _lock_otp_for_use(otp_record)

            user = get_user_by_email(email)
            if not user:
                if self.context.get('require_existing_user'):
                    from rb.auth_constants import ACCOUNT_NOT_FOUND_MESSAGE
                    raise ValidationError({'email': ACCOUNT_NOT_FOUND_MESSAGE})
                user = User.objects.create_user(
                    username=email,
                    email=email,
                    full_name=email.split('@')[0],
                    role=User.Role.CUSTOMER,
                    auth_provider=User.AuthProvider.EMAIL_OTP,
                )
                is_new_user = True
            elif self.context.get('portal_role') == User.Role.CUSTOMER:
                is_new_user = _customer_verify_is_new_user(user)
            else:
                is_new_user = False

            assert_user_matches_portal(user, User.Role.CUSTOMER)

            response = build_login_response(user, is_new_user=is_new_user)

            locked_otp.is_used = True
            locked_otp.save(update_fields=['is_used'])

        return response


class GoogleAuthSerializer(serializers.Serializer):
    code = serializers.CharField()
    code_verifier = serializers.CharField()
    redirect_uri = serializers.CharField(required=False, allow_blank=True)

    def validate(self, attrs):
        try:
            import requests
            from google.auth.transport import requests as google_requests
            from google.oauth2 import id_token as google_id_token
        except ImportError as exc:
            raise serializers.ValidationError({'code': 'Google auth is not configured.'}) from exc

        client_id = getattr(settings, 'GOOGLE_CLIENT_ID', '') or ''
        client_secret = getattr(settings, 'GOOGLE_CLIENT_SECRET', '') or ''
        if not client_id:
            raise serializers.ValidationError({'code': 'Google client ID is not configured.'})
        if not client_secret:
            raise serializers.ValidationError({'code': 'Google client secret is not configured.'})

        redirect_uri = (attrs.get('redirect_uri') or '').strip()
        if not redirect_uri:
            redirect_uri = (
                getattr(settings, 'GOOGLE_REDIRECT_URI', '')
                or f"{settings.FRONTEND_URL.rstrip('/')}/auth/google/callback"
            )

        try:
            token_response = requests.post(
                'https://oauth2.googleapis.com/token',
                data={
                    'code': attrs['code'],
                    'client_id': client_id,
                    'client_secret': client_secret,
                    'redirect_uri': redirect_uri,
                    'grant_type': 'authorization_code',
                    'code_verifier': attrs['code_verifier'],
                },
                timeout=15,
            )
        except requests.RequestException as exc:
            raise serializers.ValidationError(
                {'code': 'Failed to exchange Google authorization code.'}
            ) from exc

        if token_response.status_code != 200:
            raise serializers.ValidationError({'code': 'Invalid Google authorization code.'})

        id_token_str = token_response.json().get('id_token')
        if not id_token_str:
            raise serializers.ValidationError({'code': 'Google did not return an ID token.'})

        try:
            idinfo = google_id_token.verify_oauth2_token(
                id_token_str,
                google_requests.Request(),
                client_id,
            )
        except ValueError as exc:
            raise serializers.ValidationError({'code': 'Invalid Google ID token.'}) from exc

        if idinfo.get('email_verified') is not True:
            raise serializers.ValidationError(
                {'code': 'Google email address is not verified.'}
            )

        email = (idinfo.get('email') or '').lower()
        if not email:
            raise serializers.ValidationError({'code': 'Email not provided by Google.'})

        attrs['email'] = email
        attrs['full_name'] = idinfo.get('name', '') or ''
        attrs['google_id'] = idinfo.get('sub', '') or ''
        return attrs

    def create(self, validated_data):
        email = validated_data['email']

        user = get_user_by_email(email)
        is_new_user = user is None
        if user:
            if not user.google_id:
                user.google_id = validated_data['google_id']
                user.save(update_fields=['google_id'])
            try:
                assert_user_matches_portal(user, User.Role.CUSTOMER)
            except ValidationError as exc:
                detail = exc.detail.get('email') if isinstance(exc.detail, dict) else str(exc.detail)
                raise serializers.ValidationError({'code': detail}) from exc
        else:
            user = User.objects.create_user(
                username=email,
                email=email,
                full_name=validated_data['full_name'] or email.split('@')[0],
                role=User.Role.CUSTOMER,
                auth_provider=User.AuthProvider.GOOGLE,
                google_id=validated_data['google_id'],
            )

        return build_login_response(user, is_new_user=is_new_user)


class StaffLoginSerializer(serializers.Serializer):
    username = serializers.CharField()
    password = serializers.CharField(write_only=True)

    def validate(self, attrs):
        user = authenticate(
            username=attrs['username'],
            password=attrs['password'],
        )

        if not user:
            raise AuthenticationFailed('Invalid username or password.')

        if not user.is_active:
            raise AuthenticationFailed(ACCOUNT_SUSPENDED_MESSAGE)

        if user.role == User.Role.CUSTOMER:
            raise PermissionDenied(email_registered_message(user))

        allowed_roles = self.context.get('allowed_roles', [])
        if allowed_roles and user.role not in allowed_roles:
            raise PermissionDenied(email_registered_message(user))

        attrs['user'] = user
        return attrs

    def create(self, validated_data):
        return build_login_response(validated_data['user'])


class CustomerAddressSerializer(serializers.ModelSerializer):
    full_address = serializers.ReadOnlyField()

    class Meta:
        model = CustomerAddress
        fields = [
            'id', 'label', 'nickname', 'house_no', 'floor', 'building',
            'landmark', 'area', 'city', 'state', 'pincode',
            'latitude', 'longitude', 'is_default',
            'full_address', 'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at', 'full_address']

    def _round_coordinate(self, value, min_value, max_value, field_name):
        if value in (None, ''):
            return None
        from decimal import Decimal, ROUND_HALF_UP

        rounded = Decimal(str(value)).quantize(Decimal('0.0000001'), rounding=ROUND_HALF_UP)
        if rounded < Decimal(str(min_value)) or rounded > Decimal(str(max_value)):
            raise serializers.ValidationError(f'Invalid {field_name}.')
        return rounded

    def validate_latitude(self, value):
        return self._round_coordinate(value, -90, 90, 'latitude')

    def validate_longitude(self, value):
        return self._round_coordinate(value, -180, 180, 'longitude')

    def validate_house_no(self, value):
        from rb.address_validation import clean_required_text

        try:
            return clean_required_text(
                value,
                field_label='House / flat number',
                min_length=1,
                max_length=100,
            )
        except ValueError as exc:
            raise serializers.ValidationError(str(exc)) from exc

    def validate_building(self, value):
        from rb.address_validation import clean_required_text

        try:
            return clean_required_text(
                value,
                field_label='Building / street',
                min_length=2,
                max_length=200,
            )
        except ValueError as exc:
            raise serializers.ValidationError(str(exc)) from exc

    def validate_area(self, value):
        from rb.address_validation import clean_required_text

        try:
            return clean_required_text(
                value,
                field_label='Area / locality',
                min_length=2,
                max_length=200,
            )
        except ValueError as exc:
            raise serializers.ValidationError(str(exc)) from exc

    def validate_city(self, value):
        from rb.address_validation import clean_required_text

        try:
            return clean_required_text(
                value,
                field_label='City',
                min_length=2,
                max_length=100,
                require_letter=True,
            )
        except ValueError as exc:
            raise serializers.ValidationError(str(exc)) from exc

    def validate_state(self, value):
        from rb.address_validation import clean_required_text

        try:
            return clean_required_text(
                value,
                field_label='State',
                min_length=2,
                max_length=100,
                require_letter=True,
            )
        except ValueError as exc:
            raise serializers.ValidationError(str(exc)) from exc

    def validate_floor(self, value):
        from rb.address_validation import clean_optional_text

        try:
            return clean_optional_text(value, max_length=50, field_label='Floor')
        except ValueError as exc:
            raise serializers.ValidationError(str(exc)) from exc

    def validate_landmark(self, value):
        from rb.address_validation import clean_optional_text

        try:
            return clean_optional_text(value, max_length=200, field_label='Landmark')
        except ValueError as exc:
            raise serializers.ValidationError(str(exc)) from exc

    def validate_pincode(self, value):
        from rb.address_validation import clean_pincode

        try:
            return clean_pincode(value)
        except ValueError as exc:
            raise serializers.ValidationError(str(exc)) from exc

    def validate_label(self, value):
        allowed = {choice[0] for choice in CustomerAddress.ADDRESS_TYPES}
        if value not in allowed:
            raise serializers.ValidationError('Label must be home, work, or other.')
        return value

    def validate_nickname(self, value):
        from rb.address_validation import clean_optional_text

        if value in (None, ''):
            return ''
        try:
            return clean_optional_text(value, max_length=50, field_label='Address nickname')
        except ValueError as exc:
            raise serializers.ValidationError(str(exc)) from exc

    def validate(self, attrs):
        """Cross-field required check for create + partial update."""
        instance = self.instance

        def field_value(name):
            if name in attrs:
                return attrs[name]
            if instance is not None:
                return getattr(instance, name)
            return ''

        required_fields = {
            'house_no': 'House / flat number is required.',
            'building': 'Building / street is required.',
            'area': 'Area / locality is required.',
            'city': 'City is required.',
            'state': 'State is required.',
            'pincode': 'Pincode is required.',
        }
        errors = {}
        for field, message in required_fields.items():
            if not str(field_value(field)).strip():
                errors[field] = message

        label = str(field_value('label') or 'home').strip().lower()
        nickname = str(field_value('nickname') or '').strip()

        if label == 'other':
            if len(nickname) < 2:
                errors['nickname'] = 'Enter a nickname for this address (e.g. Mom\'s House).'
            elif len(nickname) > 50:
                errors['nickname'] = 'Address nickname cannot exceed 50 characters.'
            else:
                attrs['nickname'] = nickname
        else:
            # Home/Work do not use nicknames.
            attrs['nickname'] = ''

        request = self.context.get('request')
        user = getattr(request, 'user', None) if request else None
        if user and getattr(user, 'is_authenticated', False) and label in ('home', 'work'):
            qs = CustomerAddress.objects.filter(user=user, label=label)
            if instance is not None:
                qs = qs.exclude(pk=instance.pk)
            # Grandfather: allow editing an existing Home/Work even if duplicates already exist.
            # Only block creating a new one, or switching another address into Home/Work.
            changing_into_type = instance is None or instance.label != label
            if changing_into_type and qs.exists():
                pretty = 'Home' if label == 'home' else 'Work'
                errors['label'] = (
                    f'You already have a {pretty} address. Edit that one instead of adding another.'
                )

        if errors:
            raise serializers.ValidationError(errors)
        return attrs


class CustomerVehicleSerializer(serializers.ModelSerializer):
    class Meta:
        from rb.order_models import CustomerVehicle

        model = CustomerVehicle
        fields = [
            'id',
            'vehicle_type',
            'vehicle_number',
            'color',
            'nickname',
            'is_default',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']

    def validate_vehicle_number(self, value):
        cleaned = (value or '').strip().upper()
        if not cleaned:
            raise serializers.ValidationError('Vehicle number is required.')
        return cleaned

    def validate_vehicle_type(self, value):
        cleaned = (value or '').strip().lower()
        if not cleaned:
            raise serializers.ValidationError('Vehicle type is required.')
        return cleaned

    def create(self, validated_data):
        user = validated_data.pop('user')
        Vehicle = self.Meta.model
        if validated_data.get('is_default') or not Vehicle.objects.filter(user=user).exists():
            Vehicle.objects.filter(user=user).update(is_default=False)
            validated_data['is_default'] = True
        return Vehicle.objects.create(user=user, **validated_data)

    def update(self, instance, validated_data):
        if validated_data.get('is_default'):
            self.Meta.model.objects.filter(user=instance.user).exclude(pk=instance.pk).update(
                is_default=False
            )
        return super().update(instance, validated_data)


class ProfileUpdateSerializer(serializers.Serializer):
    full_name = serializers.CharField(required=False, max_length=150)
    phone = serializers.CharField(required=False, allow_blank=True, allow_null=True, max_length=20)
    preferred_city = serializers.CharField(required=False, allow_blank=True, max_length=100)
    date_of_birth = serializers.DateField(required=False, allow_null=True)
    cuisine_preferences = serializers.ListField(
        child=serializers.CharField(max_length=100),
        required=False,
    )

    def validate_full_name(self, value):
        name = (value or '').strip()
        if len(name) < 2:
            raise serializers.ValidationError('Full name must be at least 2 characters.')
        if len(name) > 150:
            raise serializers.ValidationError('Full name cannot exceed 150 characters.')
        if not any(ch.isalpha() for ch in name):
            raise serializers.ValidationError(
                'Enter a valid name (letters required, not numbers/symbols only).'
            )
        return name

    def validate_phone(self, value):
        if value is None:
            return ''
        digits = re.sub(r'\D', '', str(value))
        if not digits:
            return ''
        # Signup may store +91XXXXXXXXXX — normalize to local 10 digits.
        if len(digits) > 10:
            digits = digits[-10:]
        if len(digits) != 10 or digits[0] not in '6789':
            raise serializers.ValidationError(
                'Enter a valid 10-digit Indian mobile number (starting with 6–9).'
            )
        return digits

    def validate_date_of_birth(self, value):
        if value is None:
            return None
        from datetime import date

        today = timezone.localdate()
        if value > today:
            raise serializers.ValidationError('Date of birth cannot be in the future.')
        try:
            earliest = date(today.year - 120, today.month, today.day)
        except ValueError:
            earliest = date(today.year - 120, 2, 28)
        if value < earliest:
            raise serializers.ValidationError('Enter a realistic date of birth.')
        return value

    def save(self, **kwargs):
        user = kwargs['user']
        validated_data = getattr(self, 'validated_data', {})

        user_updates = []
        if 'full_name' in validated_data:
            user.full_name = validated_data['full_name']
            user_updates.append('full_name')
        if 'phone' in validated_data:
            user.phone = validated_data['phone']
            user_updates.append('phone')
        if user_updates:
            user.save(update_fields=user_updates)

        profile_updates = []
        profile, _ = CustomerProfile.objects.get_or_create(user=user)
        if 'preferred_city' in validated_data:
            profile.preferred_city = validated_data['preferred_city']
            profile_updates.append('preferred_city')
        if 'date_of_birth' in validated_data:
            profile.date_of_birth = validated_data['date_of_birth']
            profile_updates.append('date_of_birth')
        if 'cuisine_preferences' in validated_data:
            profile.cuisine_preferences = validated_data['cuisine_preferences']
            profile_updates.append('cuisine_preferences')
        if profile_updates:
            profile.save(update_fields=[*profile_updates, 'updated_at'])

        return user


class ProfileSerializer(serializers.Serializer):
    user = serializers.SerializerMethodField()
    loyalty = serializers.SerializerMethodField()
    addresses = serializers.SerializerMethodField()
    preferred_city = serializers.SerializerMethodField()
    cuisine_preferences = serializers.SerializerMethodField()
    date_of_birth = serializers.SerializerMethodField()
    profile_photo_url = serializers.SerializerMethodField()

    def get_user(self, obj):
        return build_auth_user_response(obj['user'])

    def get_preferred_city(self, obj):
        return obj['profile'].preferred_city or ''

    def get_cuisine_preferences(self, obj):
        return obj['profile'].cuisine_preferences or []

    def get_date_of_birth(self, obj):
        dob = obj['profile'].date_of_birth
        return dob.isoformat() if dob else None

    def get_profile_photo_url(self, obj):
        from rb.media_url_utils import build_media_absolute_url_from_field

        profile = obj['profile']
        url = build_media_absolute_url_from_field(self.context.get('request'), profile.profile_photo)
        if not url:
            return None
        updated = getattr(profile, 'updated_at', None)
        if updated:
            ts = int(updated.timestamp())
            sep = '&' if '?' in url else '?'
            return f'{url}{sep}v={ts}'
        return url

    def get_loyalty(self, obj):
        from rb.loyalty_services import resolve_tier_for_lifetime_points

        profile = obj['profile']
        tier = profile.loyalty_tier
        tier_config = resolve_tier_for_lifetime_points(profile.lifetime_points_earned)
        return {
            'points': profile.loyalty_points,
            'lifetime_points_earned': profile.lifetime_points_earned,
            'tier': tier.value if hasattr(tier, 'value') else str(tier),
            'tier_label': tier.label if hasattr(tier, 'label') else str(tier),
            'tier_perks': tier_config.perks if tier_config else [],
        }

    def get_addresses(self, obj):
        return CustomerAddressSerializer(obj['addresses'], many=True).data


def build_owner_token_response(user, *, is_new_user):
    assert_user_account_active(user)
    refresh = RefreshToken.for_user(user)
    restaurant = get_owner_primary_restaurant(user)
    needs_registration = (
        restaurant is None
        or restaurant.approval_status == Restaurant.ApprovalStatus.REJECTED
    )
    payload = {
        'access': str(refresh.access_token),
        'refresh': str(refresh),
        'user_id': user.id,
        'is_new_user': is_new_user,
        'needs_registration': needs_registration,
        'user': build_auth_user_response(user),
    }
    if not is_new_user:
        payload.update(owner_approval_payload(user))
    return payload


class OwnerVerifyOTPSerializer(serializers.Serializer):
    email = serializers.EmailField()
    otp = serializers.CharField(max_length=6, min_length=6)

    def validate_email(self, value):
        email = normalize_email(value)
        portal_role = self.context.get('portal_role')
        if portal_role:
            validate_email_for_portal(email, portal_role)
        return email

    def validate_otp(self, value):
        return _normalize_otp(value)

    def validate(self, attrs):
        email = attrs['email']
        attrs['otp_record'] = _find_valid_otp(email, attrs['otp'])
        attrs['email'] = email
        return attrs

    def create(self, validated_data):
        otp_record = validated_data['otp_record']
        email = validated_data['email']
        enforce_approval = self.context.get('enforce_approval_for_login', False)

        with transaction.atomic():
            locked_otp = _lock_otp_for_use(otp_record)

            user = get_user_by_email(email)
            is_new_user = user is None

            if not user:
                user = User.objects.create_user(
                    username=email,
                    email=email,
                    full_name=email.split('@')[0],
                    role=User.Role.RESTAURANT_OWNER,
                    auth_provider=User.AuthProvider.EMAIL_OTP,
                )
            else:
                assert_user_matches_portal(user, User.Role.RESTAURANT_OWNER)

            if enforce_approval and not is_new_user:
                blocked = check_owner_can_login(user)
                if blocked:
                    raise PermissionDenied(blocked)

            response = build_owner_token_response(user, is_new_user=is_new_user)

            locked_otp.is_used = True
            locked_otp.save(update_fields=['is_used'])

        return response


class AdminSendOTPSerializer(serializers.Serializer):
    email = serializers.EmailField()

    def validate_email(self, value):
        return validate_admin_email(value)

    def create(self, validated_data):
        return SendOTPSerializer().create(validated_data)


class AdminVerifyOTPSerializer(serializers.Serializer):
    email = serializers.EmailField()
    otp = serializers.CharField(max_length=6, min_length=6)

    def validate_email(self, value):
        return validate_admin_email(value)

    def validate_otp(self, value):
        return _normalize_otp(value)

    def validate(self, attrs):
        attrs['otp_record'] = _find_valid_otp(attrs['email'], attrs['otp'])
        return attrs

    def create(self, validated_data):
        otp_record = validated_data['otp_record']
        email = validated_data['email']

        with transaction.atomic():
            locked_otp = _lock_otp_for_use(otp_record)
            user = User.objects.get(email__iexact=email)
            if user.role not in (User.Role.SUPER_ADMIN, User.Role.AREA_ADMIN):
                raise ValidationError({
                    'email': email_registered_message(user, User.Role.SUPER_ADMIN),
                })

            response = build_login_response(user)

            locked_otp.is_used = True
            locked_otp.save(update_fields=['is_used'])

        return response


class OwnerRegisterSerializer(serializers.Serializer):
    full_name = serializers.CharField(max_length=150)
    phone = serializers.CharField(max_length=20)
    name = serializers.CharField(max_length=200, required=False)
    restaurant_name = serializers.CharField(max_length=200, required=False)
    description = serializers.CharField(required=False, allow_blank=True, default='')
    outlet_type = serializers.CharField(required=False, allow_blank=True, default='')
    number_of_outlets = serializers.IntegerField(required=False, min_value=1, max_value=10, default=1)
    cuisine_types = serializers.CharField()
    service_types = serializers.CharField()
    avg_cost_for_two = serializers.IntegerField(required=False, allow_null=True)
    price_range = serializers.CharField(required=False, allow_blank=True, default='')
    operating_hours = serializers.CharField()
    seating_capacity = serializers.IntegerField(required=False, allow_null=True)
    seating_type = serializers.CharField(required=False, allow_blank=True, default='')
    delivery_radius_km = serializers.DecimalField(
        required=False,
        allow_null=True,
        max_digits=5,
        decimal_places=2,
        min_value=Decimal('0.01'),
        max_value=Decimal('50'),
    )
    delivery_type = serializers.CharField(required=False, allow_blank=True, default='')
    latitude = serializers.DecimalField(
        required=False, allow_null=True, max_digits=10, decimal_places=7,
    )
    longitude = serializers.DecimalField(
        required=False, allow_null=True, max_digits=10, decimal_places=7,
    )
    address_line1 = serializers.CharField(required=False, allow_blank=True, default='')
    address_line2 = serializers.CharField(required=False, allow_blank=True, default='')
    locality = serializers.CharField(required=False, allow_blank=True, default='')
    city = serializers.CharField(required=False, allow_blank=True, default='')
    state = serializers.CharField(required=False, allow_blank=True, default='')
    pincode = serializers.CharField(required=False, allow_blank=True, default='')
    google_maps_link = serializers.CharField(required=False, allow_blank=True, default='')
    maps_link = serializers.CharField(required=False, allow_blank=True, default='')
    fssai_number = serializers.CharField(required=False, allow_blank=True, default='')
    fssai_expiry = serializers.DateField(required=False, allow_null=True)
    fssai_document = serializers.FileField(required=False, allow_null=True)
    aadhar_number = serializers.CharField(max_length=12)
    aadhar_document = serializers.FileField()
    gst_number = serializers.CharField(required=False, allow_blank=True, default='')
    gst_document = serializers.FileField(required=False, allow_null=True)
    pan_number = serializers.CharField(max_length=10)
    owner_name_on_pan = serializers.CharField(required=False, allow_blank=True, default='')
    pan_document = serializers.FileField()
    business_type = serializers.CharField(required=False, allow_blank=True, default='')
    bank_account_number = serializers.CharField()
    ifsc_code = serializers.CharField(max_length=11)
    account_holder_name = serializers.CharField(max_length=100)
    account_type = serializers.CharField(required=False, allow_blank=True, default='')
    bank_name = serializers.CharField(required=False, allow_blank=True, default='')
    cancelled_cheque = serializers.FileField(required=False, allow_null=True)
    cancelled_cheque_document = serializers.FileField(required=False, allow_null=True)
    branches = serializers.CharField(required=False, allow_blank=True, default='')
    wants_premium_listing = serializers.BooleanField(required=False, default=False)

    @staticmethod
    def validate_address_text(value, field_name):
        if value and not re.match(r'^[a-zA-Z0-9\s\-,\.\/]+$', value):
            raise serializers.ValidationError(f'{field_name} contains invalid characters.')
        return value

    def validate_address_line1(self, value):
        return self.validate_address_text(value, 'Address line 1')

    def validate_address_line2(self, value):
        return self.validate_address_text(value, 'Address line 2')

    def validate_city(self, value):
        return self.validate_address_text(value, 'City')

    def validate_pincode(self, value):
        if value and not re.match(r'^\d{6}$', value):
            raise serializers.ValidationError('Pincode must be exactly 6 digits.')
        return value

    def validate_fssai_expiry(self, value):
        from django.utils import timezone
        if value and value < timezone.localdate():
            raise serializers.ValidationError(
                'FSSAI license expiry date must be today or in the future.'
            )
        return value

    def validate_gst_number(self, value):
        if value and not re.match(
            r'^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$',
            value,
        ):
            raise serializers.ValidationError('Enter a valid 15-character GST number.')
        return value

    def validate_bank_account_number(self, value):
        if value and not re.match(r'^\d{9,18}$', value):
            raise serializers.ValidationError('Account number must be 9–18 digits.')
        return value

    def validate_ifsc_code(self, value):
        if value and not re.match(r'^[A-Z]{4}0[A-Z0-9]{6}$', value):
            raise serializers.ValidationError('Enter a valid 11-character IFSC code.')
        return value

    def validate_phone(self, value):
        digits = re.sub(r'\D', '', value or '')
        if digits.startswith('91') and len(digits) > 10:
            digits = digits[2:]
        if not re.match(r'^[6-9]\d{9}$', digits):
            raise serializers.ValidationError(
                'Enter a valid Indian mobile number starting with 6, 7, 8, or 9.'
            )
        return digits

    def _parse_json_list(self, value, field_name):
        try:
            parsed = json.loads(value)
        except (TypeError, json.JSONDecodeError) as exc:
            raise serializers.ValidationError({field_name: 'Must be valid JSON.'}) from exc
        if not isinstance(parsed, list):
            raise serializers.ValidationError({field_name: 'Must be a JSON array.'})
        return parsed

    def _parse_json_dict(self, value, field_name):
        try:
            parsed = json.loads(value)
        except (TypeError, json.JSONDecodeError) as exc:
            raise serializers.ValidationError({field_name: 'Must be valid JSON.'}) from exc
        if not isinstance(parsed, dict):
            raise serializers.ValidationError({field_name: 'Must be a JSON object.'})
        return parsed

    def _validate_flexible_operating_hours(self, hours):
        """Reject invalid close/open, overlaps; allow overnight when closes_next_day is set."""
        if not isinstance(hours, dict):
            return

        def _slot_key(open_t, close_t, closes_next):
            return (open_t, close_t, bool(closes_next))

        def _overlaps(a_open, a_close, a_next, b_open, b_close, b_next):
            # Absolute minutes on a shared synthetic day index 0 / 1 for overnight.
            def bounds(open_t, close_t, closes_next):
                start = sum(int(p) * m for p, m in zip(open_t.split(':'), (60, 1)))
                close_m = sum(int(p) * m for p, m in zip(close_t.split(':'), (60, 1)))
                end = (24 * 60 + close_m) if closes_next else close_m
                return start, end

            a_start, a_end = bounds(a_open, a_close, a_next)
            b_start, b_end = bounds(b_open, b_close, b_next)
            return a_start < b_end and a_end > b_start

        for day_name, day_data in hours.items():
            if not isinstance(day_data, dict):
                continue
            if not day_data.get('is_open', False):
                continue

            if day_data.get('is_24_hours') in (True, 'true', 'True', 1, '1'):
                continue

            slots = day_data.get('slots')
            if isinstance(slots, list) and slots:
                normalized = []
                for index, slot in enumerate(slots):
                    if not isinstance(slot, dict):
                        continue
                    open_t = str(slot.get('open') or '').strip()
                    close_t = str(slot.get('close') or '').strip()
                    closes_next = bool(slot.get('closes_next_day'))
                    if not open_t or not close_t:
                        raise serializers.ValidationError({
                            'operating_hours': (
                                f'{day_name}: slot {index + 1} is missing open or close time.'
                            ),
                        })
                    if not closes_next and close_t <= open_t:
                        raise serializers.ValidationError({
                            'operating_hours': (
                                f'{day_name}: closing time must be after opening time '
                                f'({open_t}–{close_t}), or set closes_next_day for overnight.'
                            ),
                        })
                    open_parts = [int(p) for p in open_t.split(':')[:2]]
                    close_parts = [int(p) for p in close_t.split(':')[:2]]
                    open_m = open_parts[0] * 60 + open_parts[1]
                    close_m = close_parts[0] * 60 + close_parts[1]
                    duration = (24 * 60 - open_m + close_m) if closes_next else (close_m - open_m)
                    if duration < 15:
                        raise serializers.ValidationError({
                            'operating_hours': (
                                f'{day_name}: each slot must be at least 15 minutes.'
                            ),
                        })
                    if closes_next and duration >= 24 * 60:
                        raise serializers.ValidationError({
                            'operating_hours': (
                                f'{day_name}: overnight slots must be shorter than 24 hours '
                                f'(use is_24_hours for a full day).'
                            ),
                        })
                    normalized.append((open_t, close_t, closes_next))

                for i, (a_open, a_close, a_next) in enumerate(normalized):
                    for b_open, b_close, b_next in normalized[i + 1 :]:
                        if _slot_key(a_open, a_close, a_next) == _slot_key(b_open, b_close, b_next):
                            raise serializers.ValidationError({
                                'operating_hours': (
                                    f'{day_name}: duplicate time slots are not allowed '
                                    f'({a_open}–{a_close}).'
                                ),
                            })
                        if _overlaps(a_open, a_close, a_next, b_open, b_close, b_next):
                            raise serializers.ValidationError({
                                'operating_hours': (
                                    f'{day_name}: time slots overlap '
                                    f'({a_open}–{a_close} and {b_open}–{b_close}).'
                                ),
                            })
                continue

            open_t = str(day_data.get('open') or '').strip()
            close_t = str(day_data.get('close') or '').strip()
            # Legacy single-window: same-day only.
            if open_t and close_t and close_t <= open_t:
                raise serializers.ValidationError({
                    'operating_hours': (
                        f'{day_name}: closing time must be after opening time '
                        f'({open_t}–{close_t}).'
                    ),
                })

    def validate(self, attrs):
        restaurant_name = attrs.get('restaurant_name') or attrs.get('name')
        if not restaurant_name:
            raise serializers.ValidationError({'restaurant_name': 'Restaurant name is required.'})
        attrs['name'] = restaurant_name

        maps = attrs.get('google_maps_link') or attrs.get('maps_link') or ''
        attrs['google_maps_link'] = maps

        cheque = attrs.get('cancelled_cheque') or attrs.get('cancelled_cheque_document')
        if not cheque:
            raise serializers.ValidationError({'cancelled_cheque': 'Cancelled cheque is required.'})
        attrs['cancelled_cheque_document'] = cheque

        attrs['cuisine_types'] = self._parse_json_list(attrs['cuisine_types'], 'cuisine_types')
        attrs['service_types'] = self._parse_json_list(attrs['service_types'], 'service_types')
        attrs['operating_hours'] = self._parse_json_dict(attrs['operating_hours'], 'operating_hours')
        self._validate_flexible_operating_hours(attrs['operating_hours'])

        if not str(attrs.get('address_line1', '')).strip():
            attrs['address_line1'] = str(attrs.get('locality', '')).strip()

        branches_raw = attrs.get('branches', '')
        if branches_raw:
            attrs['branches'] = self._parse_json_list(branches_raw, 'branches')
        else:
            attrs['branches'] = [{
                'name': f"{restaurant_name} — Main Branch",
                'address_line1': (
                    attrs.get('address_line1', '').strip()
                    or attrs.get('locality', '').strip()
                ),
                'address_line2': attrs.get('address_line2', ''),
                'city': attrs.get('city', ''),
                'state': attrs.get('state', ''),
                'pincode': attrs.get('pincode', ''),
                'phone': attrs.get('phone', ''),
                'email': '',
                'google_maps_link': maps,
                'same_as_restaurant_hours': True,
            }]

        if not attrs['cuisine_types']:
            raise serializers.ValidationError({'cuisine_types': 'Select at least one cuisine type.'})
        if not attrs['service_types']:
            raise serializers.ValidationError({'service_types': 'Select at least one service type.'})

        aadhar_digits = re.sub(r'\D', '', attrs.get('aadhar_number', '') or '')
        if len(aadhar_digits) != 12:
            raise serializers.ValidationError({'aadhar_number': 'Aadhar must be exactly 12 digits.'})
        attrs['aadhar_number'] = aadhar_digits

        if not attrs.get('aadhar_document'):
            raise serializers.ValidationError({'aadhar_document': 'Aadhar document is required.'})

        open_days = [
            day
            for day, hours in attrs['operating_hours'].items()
            if hours.get('is_open')
        ]
        if not open_days:
            raise serializers.ValidationError({'operating_hours': 'At least one day must be open.'})

        if len(attrs['branches']) > 10:
            raise serializers.ValidationError({'branches': 'Maximum 10 branches allowed.'})

        number_of_outlets = attrs.get('number_of_outlets', 1)
        if number_of_outlets < 1:
            raise serializers.ValidationError({'number_of_outlets': 'Must be at least 1.'})
        if len(attrs['branches']) > number_of_outlets:
            raise serializers.ValidationError(
                {
                    'number_of_outlets': (
                        'Must be at least the number of branch locations provided.'
                    )
                }
            )
        attrs['number_of_outlets'] = number_of_outlets

        request = self.context.get('request')
        if request is not None:
            menu_uploads = list(request.FILES.getlist('menu_images'))
            menu_uploads.extend(request.FILES.getlist('dining_menu_images'))
            self._validate_menu_image_uploads(menu_uploads)

        branch_errors = []
        for index, branch in enumerate(attrs['branches']):
            errors = {}
            for field in ('name', 'address_line1', 'city', 'state', 'pincode'):
                if not str(branch.get(field, '')).strip():
                    errors[field] = 'This field is required.'
            if errors:
                branch_errors.append({'index': index, 'errors': errors})
        if branch_errors:
            raise serializers.ValidationError({'branches': branch_errors})

        from rb.branch_coords import branch_has_valid_coords, parse_coords_from_maps_link

        top_lat = attrs.get('latitude')
        top_lng = attrs.get('longitude')
        maps_coords = parse_coords_from_maps_link(attrs.get('google_maps_link') or attrs.get('maps_link') or '')

        class _CoordProbe:
            latitude = top_lat if top_lat is not None else (maps_coords[0] if maps_coords else None)
            longitude = top_lng if top_lng is not None else (maps_coords[1] if maps_coords else None)

        if not branch_has_valid_coords(_CoordProbe()):
            raise serializers.ValidationError({
                'latitude': 'Drop a map pin for your restaurant location before submitting.',
            })

        attrs['_registration_coords'] = (
            float(_CoordProbe.latitude),
            float(_CoordProbe.longitude),
        )

        return attrs

    def _unique_branch_code(self, name):
        base = slugify(name) or 'branch'
        code = base
        counter = 1
        while Branch.objects.filter(branch_code=code).exists():
            code = f'{base}-{counter}'
            counter += 1
        return code

    def _validate_menu_image_uploads(self, files):
        MAX_MENU_IMAGES = 15
        MAX_FILE_SIZE_MB = 5
        allowed_types = {'image/jpeg', 'image/png', 'image/jpg'}
        uploads = [f for f in files if f]
        if len(uploads) > MAX_MENU_IMAGES:
            raise serializers.ValidationError({
                'menu_images': f'Maximum {MAX_MENU_IMAGES} menu images allowed.',
            })
        for upload in uploads:
            if upload.size > MAX_FILE_SIZE_MB * 1024 * 1024:
                raise serializers.ValidationError({
                    'menu_images': f'{upload.name} exceeds the 5MB size limit.',
                })
            content_type = (getattr(upload, 'content_type', None) or '').lower()
            if content_type not in allowed_types:
                raise serializers.ValidationError({
                    'menu_images': f'{upload.name} is not a valid image type.',
                })

    def _save_upload_list(self, uploads, restaurant, category):
        if category == 'menu':
            self._validate_menu_image_uploads(uploads)
        saved = []
        folder = restaurant_folder(restaurant)
        for upload in uploads:
            if not upload:
                continue
            path = default_storage.save(f'{folder}/gallery/{category}/{upload.name}', upload)
            saved.append(path)
        return saved

    def create(self, validated_data):
        request = self.context['request']
        user = request.user
        existing = self.context.get('existing_restaurant')

        from rb.owner_application_tokens import issue_application_view_token
        from rb.upload_utils import normalize_document_upload

        for field, stem in (
            ('fssai_document', 'fssai'),
            ('aadhar_document', 'aadhar'),
            ('pan_document', 'pan'),
            ('gst_document', 'gst'),
            ('cancelled_cheque_document', 'cancelled_cheque'),
        ):
            if validated_data.get(field):
                validated_data[field] = normalize_document_upload(validated_data[field], stem)

        # NOTE: FileField/default_storage writes inside this block are NOT rolled back by
        # transaction.atomic() if a later DB step fails. Orphaned media files are possible.
        with transaction.atomic():
            user.full_name = validated_data['full_name']
            user.phone = validated_data['phone']
            user.save(update_fields=['full_name', 'phone'])

            restaurant_fields = {
                'name': validated_data['name'],
                'description': validated_data.get('description', ''),
                'outlet_type': validated_data.get('outlet_type', ''),
                'number_of_outlets': validated_data.get('number_of_outlets', 1),
                'cuisine_types': validated_data['cuisine_types'],
                'service_types': validated_data['service_types'],
                'avg_cost_for_two': validated_data.get('avg_cost_for_two'),
                'price_range': validated_data.get('price_range', ''),
                'operating_hours': validated_data['operating_hours'],
                'seating_capacity': validated_data.get('seating_capacity'),
                'seating_type': validated_data.get('seating_type', ''),
                'delivery_radius_km': validated_data.get('delivery_radius_km'),
                'delivery_type': validated_data.get('delivery_type', ''),
                'address_line1': validated_data.get('address_line1', ''),
                'address_line2': validated_data.get('address_line2', ''),
                'locality': validated_data.get('locality', ''),
                'city': validated_data.get('city', ''),
                'state': validated_data.get('state', ''),
                'pincode': validated_data.get('pincode', ''),
                'google_maps_link': validated_data.get('google_maps_link', ''),
                'fssai_number': validated_data.get('fssai_number', ''),
                'fssai_expiry': validated_data.get('fssai_expiry'),
                'fssai_document': validated_data.get('fssai_document'),
                'aadhar_number': validated_data['aadhar_number'],
                'aadhar_document': validated_data['aadhar_document'],
                'gst_number': validated_data.get('gst_number', ''),
                'gst_document': validated_data.get('gst_document'),
                'pan_number': validated_data['pan_number'],
                'owner_name_on_pan': validated_data.get('owner_name_on_pan', ''),
                'pan_document': validated_data['pan_document'],
                'business_type': validated_data.get('business_type', ''),
                'bank_account_number': validated_data.get('bank_account_number', ''),
                'ifsc_code': validated_data.get('ifsc_code', ''),
                'account_holder_name': validated_data.get('account_holder_name', ''),
                'account_type': validated_data.get('account_type', ''),
                'bank_name': validated_data.get('bank_name', ''),
                'cancelled_cheque_document': validated_data['cancelled_cheque_document'],
                'approval_status': Restaurant.ApprovalStatus.PENDING,
                'is_active': False,
                'submitted_at': timezone.now(),
                'rejection_reason': None,
                'premium_listing_requested': bool(validated_data.get('wants_premium_listing')),
                'listing_tier': Restaurant.ListingTier.STANDARD,
                'listing_boost_until': None,
            }

            if existing and existing.approval_status == Restaurant.ApprovalStatus.REJECTED:
                restaurant = existing
                for key, value in restaurant_fields.items():
                    setattr(restaurant, key, value)
                restaurant.owner = user
                restaurant.save()
                restaurant.branches.all().delete()
            else:
                restaurant = Restaurant.objects.create(owner=user, **restaurant_fields)

            restaurant_uploads = list(request.FILES.getlist('restaurant_images'))
            profile_image = request.FILES.get('profile_image')
            if profile_image:
                restaurant_uploads.insert(0, profile_image)
            menu_uploads = list(request.FILES.getlist('menu_images'))
            menu_uploads.extend(request.FILES.getlist('dining_menu_images'))
            restaurant.restaurant_gallery = self._save_upload_list(
                restaurant_uploads,
                restaurant,
                'restaurant',
            )
            restaurant.food_gallery = self._save_upload_list(
                request.FILES.getlist('food_images'),
                restaurant,
                'food',
            )
            restaurant.menu_gallery = self._save_upload_list(
                menu_uploads,
                restaurant,
                'menu',
            )
            restaurant.save(update_fields=['restaurant_gallery', 'food_gallery', 'menu_gallery'])

            for index, branch_data in enumerate(validated_data['branches']):
                hours = validated_data['operating_hours']
                if not branch_data.get('same_as_restaurant_hours', True):
                    hours = branch_data.get('operating_hours') or validated_data['operating_hours']

                line1 = branch_data.get('address_line1', '')
                line2 = branch_data.get('address_line2', '')
                address = ', '.join(part for part in (line1, line2) if part)

                reg_lat, reg_lng = validated_data.get('_registration_coords', (None, None))
                from rb.branch_coords import decimal_coords

                branch = Branch.objects.create(
                    restaurant=restaurant,
                    branch_code=self._unique_branch_code(branch_data['name']),
                    name=branch_data['name'],
                    address=address,
                    address_line1=line1,
                    address_line2=line2 or '',
                    city=branch_data.get('city', ''),
                    state=branch_data.get('state', ''),
                    pincode=branch_data.get('pincode', ''),
                    phone=branch_data.get('phone', '') or validated_data['phone'],
                    email=branch_data.get('email', '') or user.email,
                    google_maps_link=branch_data.get('google_maps_link', ''),
                    latitude=decimal_coords(reg_lat, reg_lng)[0] if index == 0 and reg_lat is not None else None,
                    longitude=decimal_coords(reg_lat, reg_lng)[1] if index == 0 and reg_lng is not None else None,
                    operating_hours=hours,
                    is_primary=index == 0,
                    is_active=False,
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
                    user=area_admin.user,
                    type='new_restaurant_application',
                    title='New Restaurant Application',
                    message=f'New application from {restaurant.city or restaurant.state}: {restaurant.name}',
                    redirect_url='/admin/restaurants/pending',
                )
            else:
                restaurant.assigned_area_admin = None
                restaurant.save(update_fields=['assigned_area_admin'])

            for su in User.objects.filter(role=User.Role.SUPER_ADMIN).exclude(email=''):
                Notification.objects.create(
                    user=su,
                    type='new_restaurant_application',
                    title='New Restaurant Application',
                    message=f'New application from {restaurant.city}: {restaurant.name}',
                    redirect_url='/admin/restaurants/pending',
                )

            issue_application_view_token(restaurant)
            restaurant_id = restaurant.id

        transaction.on_commit(lambda rid=restaurant_id: _send_registration_submitted_emails_by_id(rid))

        return restaurant




def _send_registration_submitted_emails_by_id(restaurant_id):
    try:
        restaurant = Restaurant.objects.select_related('owner').get(pk=restaurant_id)
    except Restaurant.DoesNotExist:
        logger.error('Registration email skipped: restaurant %s not found', restaurant_id)
        return
    _send_registration_submitted_emails(restaurant, restaurant.owner)


def _admin_notification_emails(restaurant=None):
    """
    Returns list of admin emails to notify.
    Always includes superadmins.
    If restaurant provided, also includes matched area admin.
    """
    emails = list(
        User.objects.filter(role=User.Role.SUPER_ADMIN)
        .exclude(email__isnull=True).exclude(email='')
        .values_list('email', flat=True)
        .distinct()
    )
    notify = (getattr(settings, 'ADMIN_NOTIFY_EMAIL', '') or '').strip()
    if notify and notify not in emails:
        emails.append(notify)

    if restaurant:
        area_admin = get_area_admin_for_restaurant(restaurant)
        if area_admin and area_admin.user.email and area_admin.user.email not in emails:
            emails.append(area_admin.user.email)

    if not emails and settings.DEFAULT_FROM_EMAIL:
        emails = [settings.DEFAULT_FROM_EMAIL]
    return emails


def _send_registration_submitted_emails(restaurant, owner):
    frontend = settings.FRONTEND_URL.rstrip('/')
    owner_email = (owner.email or '').strip()
    if owner_email:
        try:
            send_branded_email(
                subject=f'Application received — {restaurant.name}',
                template_name='restaurant_application_submitted',
                context={
                    'recipient_name': owner.full_name or owner_email.split('@')[0],
                    'restaurant_name': restaurant.name,
                    'status_url': f'{frontend}/restaurant/application',
                },
                recipient_list=[owner_email],
            )
        except Exception:
            logger.exception(
                'Failed to send owner registration email for restaurant %s (%s)',
                restaurant.id,
                owner_email,
            )

    admin_emails = _admin_notification_emails(restaurant=restaurant)
    if admin_emails:
        try:
            send_branded_email(
                subject=f'[Action required] New restaurant application: {restaurant.name}',
                template_name='admin_new_restaurant_application',
                context={
                    'restaurant_name': restaurant.name,
                    'owner_name': owner.full_name or owner.email,
                    'owner_email': owner.email,
                    'owner_phone': owner.phone or '',
                    'fssai_number': restaurant.fssai_number or '',
                    'admin_panel_url': f'{frontend}/admin/restaurants/pending',
                },
                recipient_list=admin_emails,
            )
        except Exception:
            logger.exception(
                'Failed to send admin notification email for restaurant %s to %s',
                restaurant.id,
                admin_emails,
            )
    else:
        logger.warning(
            'No admin notification emails configured for restaurant %s application',
            restaurant.id,
        )


class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = ['id', 'type', 'title', 'message', 'is_read', 'redirect_url', 'created_at']

