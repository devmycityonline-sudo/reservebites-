import json
import random
import re
import string

from django.core.cache import cache
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework import serializers
from rest_framework.exceptions import ValidationError

from rb.delivery_agent_notifications import (
    schedule_delivery_agent_registration_notifications,
    schedule_delivery_agent_resubmit_notifications,
)
from rb.delivery_agent_utils import sync_delivery_agent_profile
from rb.email_service import send_branded_email
from rb.models import OTP, User
from rb.order_models import DeliveryAgent, DeliveryAgentEmailVerification
from rb.serializers import (
    _find_valid_otp,
    _lock_otp_for_use,
    _normalize_otp,
    build_login_response,
)

EMAIL_VERIFIED_CACHE_PREFIX = 'delivery_agent_email_verified:'
EMAIL_VERIFIED_CACHE_TTL = 1800

MULTIPART_FILE_KEYS = frozenset({
    'profile_photo',
    'aadhar_document',
    'pan_document',
    'driving_license_document',
    'id_proof',
    'rc_document',
    'insurance_document',
})


def merge_multipart_request_data(request):
    """Combine POST fields and uploaded files for DRF serializer binding."""
    payload = {
        key: request.data[key]
        for key in request.data
        if key not in MULTIPART_FILE_KEYS
    }
    for key in MULTIPART_FILE_KEYS:
        upload = request.FILES.get(key)
        if upload is not None:
            payload[key] = upload
    return payload


def _email_verified_cache_key(email: str) -> str:
    return f'{EMAIL_VERIFIED_CACHE_PREFIX}{email.strip().lower()}'


def _mark_email_verified(email: str) -> None:
    email = email.strip().lower()
    expires_at = timezone.now() + timezone.timedelta(seconds=EMAIL_VERIFIED_CACHE_TTL)
    DeliveryAgentEmailVerification.objects.update_or_create(
        email=email,
        defaults={'expires_at': expires_at},
    )
    cache.set(_email_verified_cache_key(email), True, EMAIL_VERIFIED_CACHE_TTL)


def _is_email_verified(email: str) -> bool:
    email = email.strip().lower()
    if cache.get(_email_verified_cache_key(email)):
        return True
    return DeliveryAgentEmailVerification.objects.filter(
        email__iexact=email,
        expires_at__gt=timezone.now(),
    ).exists()


def _clear_email_verified(email: str) -> None:
    email = email.strip().lower()
    cache.delete(_email_verified_cache_key(email))
    DeliveryAgentEmailVerification.objects.filter(email__iexact=email).delete()


def _link_delivery_agent_user(agent: DeliveryAgent) -> User:
    if agent.user_id:
        return agent.user

    email = agent.email.strip().lower()
    existing = User.objects.filter(
        Q(email__iexact=email) | Q(username__iexact=email),
    ).first()

    if existing:
        if existing.role != User.Role.DELIVERY_AGENT:
            raise ValidationError({'email': 'This email is already in use.'})
        if DeliveryAgent.objects.filter(user=existing).exclude(pk=agent.pk).exists():
            raise ValidationError({'email': 'This email is already linked to another delivery partner account.'})
        user = existing
        user.full_name = agent.name
        user.phone = agent.phone
        user.save(update_fields=['full_name', 'phone'])
    else:
        user = User.objects.create_user(
            username=email,
            email=email,
            full_name=agent.name,
            phone=agent.phone,
            role=User.Role.DELIVERY_AGENT,
            auth_provider=User.AuthProvider.EMAIL_OTP,
            is_active=True,
        )

    agent.user = user
    agent.save(update_fields=['user'])
    return user


class DeliveryAgentRegisterEmailOTPSerializer(serializers.Serializer):
    email = serializers.EmailField()

    def validate_email(self, value):
        email = value.strip().lower()
        if DeliveryAgent.objects.filter(email__iexact=email).exists():
            raise serializers.ValidationError('This email is already registered.')
        if User.objects.filter(
            Q(email__iexact=email) | Q(username__iexact=email),
        ).exclude(role=User.Role.DELIVERY_AGENT).exists():
            raise serializers.ValidationError('This email is already in use.')
        return email

    def create(self, validated_data):
        email = validated_data['email']
        OTP.objects.filter(email__iexact=email, is_used=False).update(is_used=True)

        otp_code = ''.join(random.choices(string.digits, k=6))
        expires_at = timezone.now() + timezone.timedelta(minutes=10)
        OTP.objects.create(email=email, otp=otp_code, expires_at=expires_at)

        try:
            send_branded_email(
                subject=f'{otp_code} — verify your email for ReserveBites delivery partner',
                template_name='otp',
                context={
                    'otp_code': otp_code,
                    'expiry_minutes': 10,
                    'recipient_name': email.split('@')[0],
                },
                recipient_list=[email],
            )
        except Exception as exc:
            raise serializers.ValidationError({
                'email': f'Failed to send verification email. ({exc})',
            }) from exc

        return {'detail': 'Verification OTP sent to your email.'}


class DeliveryAgentRegisterVerifyEmailSerializer(serializers.Serializer):
    email = serializers.EmailField()
    otp = serializers.CharField(max_length=6, min_length=6)

    def validate_email(self, value):
        return value.strip().lower()

    def validate_otp(self, value):
        return _normalize_otp(value)

    def validate(self, attrs):
        email = attrs['email']
        if DeliveryAgent.objects.filter(email__iexact=email).exists():
            raise ValidationError({'email': 'This email is already registered.'})
        return attrs

    def create(self, validated_data):
        email = validated_data['email']
        otp_record = _find_valid_otp(email, validated_data['otp'])

        with transaction.atomic():
            locked = _lock_otp_for_use(otp_record)
            locked.is_used = True
            locked.save(update_fields=['is_used'])

        _mark_email_verified(email)
        return {'detail': 'Email verified successfully.', 'email': email}


class DeliveryAgentRegisterSerializer(serializers.ModelSerializer):
    preferred_areas = serializers.CharField(required=False, allow_blank=True, default='[]')
    profile_photo = serializers.ImageField(required=False, allow_null=True)
    aadhar_document = serializers.ImageField(required=False, allow_null=True)
    pan_document = serializers.ImageField(required=False, allow_null=True)
    driving_license_document = serializers.ImageField(required=False, allow_null=True)
    rc_document = serializers.ImageField(required=False, allow_null=True)

    class Meta:
        model = DeliveryAgent
        fields = [
            'name', 'email', 'phone', 'alternate_phone', 'date_of_birth', 'gender', 'profile_photo',
            'city', 'area', 'address_line', 'pincode', 'preferred_areas', 'availability_type',
            'aadhar_number', 'aadhar_document', 'pan_number', 'pan_document',
            'driving_license_number', 'driving_license_document', 'id_proof',
            'vehicle_type', 'vehicle_number', 'rc_document',
            'account_holder_name', 'account_number', 'ifsc_code', 'bank_name',
            'emergency_contact_name', 'emergency_contact_phone',
        ]

    def validate_email(self, value):
        email = value.strip().lower()
        if DeliveryAgent.objects.filter(email__iexact=email).exists():
            raise serializers.ValidationError('This email is already registered.')
        if User.objects.filter(
            Q(email__iexact=email) | Q(username__iexact=email),
        ).exclude(role=User.Role.DELIVERY_AGENT).exists():
            raise serializers.ValidationError('This email is already in use.')
        return email

    def validate_aadhar_number(self, value):
        if not value.isdigit() or len(value) != 12:
            raise serializers.ValidationError('Aadhar must be exactly 12 digits.')
        return value

    def validate_pan_number(self, value):
        if not re.match(r'^[A-Z]{5}[0-9]{4}[A-Z]$', value.upper()):
            raise serializers.ValidationError('Invalid PAN format (e.g. ABCDE1234F).')
        return value.upper()

    def validate_preferred_areas(self, value):
        if isinstance(value, list):
            return value
        if not value:
            return []
        try:
            parsed = json.loads(value)
        except (TypeError, json.JSONDecodeError):
            parsed = [part.strip() for part in value.split(',') if part.strip()]
        if not isinstance(parsed, list):
            raise serializers.ValidationError('Preferred areas must be a list.')
        return parsed

    def validate(self, attrs):
        request = self.context.get('request')
        files = request.FILES if request else {}

        required_docs = {
            'aadhar_document': 'Aadhar document',
            'pan_document': 'PAN document',
            'driving_license_document': 'Driving license document',
        }
        for field, label in required_docs.items():
            if not attrs.get(field) and field not in files:
                raise serializers.ValidationError({field: f'{label} is required.'})

        if not attrs.get('aadhar_number'):
            raise serializers.ValidationError({'aadhar_number': 'Aadhar number is required.'})
        if not attrs.get('pan_number'):
            raise serializers.ValidationError({'pan_number': 'PAN number is required.'})
        if not attrs.get('driving_license_number'):
            raise serializers.ValidationError({'driving_license_number': 'Driving license number is required.'})
        if not attrs.get('vehicle_number'):
            raise serializers.ValidationError({'vehicle_number': 'Vehicle number is required.'})
        if not attrs.get('account_holder_name') or not attrs.get('account_number') or not attrs.get('ifsc_code') or not attrs.get('bank_name'):
            raise serializers.ValidationError({'bank_name': 'Complete bank details are required.'})
        if not attrs.get('emergency_contact_name') or not attrs.get('emergency_contact_phone'):
            raise serializers.ValidationError({'emergency_contact_phone': 'Emergency contact is required.'})

        email = attrs.get('email', '').strip().lower()
        if not _is_email_verified(email):
            raise serializers.ValidationError({
                'email': 'Please verify your email with OTP before submitting.',
            })
        return attrs

    def create(self, validated_data):
        preferred_areas = validated_data.pop('preferred_areas', [])
        email = validated_data.pop('email', '').strip().lower()

        with transaction.atomic():
            agent = DeliveryAgent.objects.create(
                **validated_data,
                email=email,
                email_verified=True,
                preferred_areas=preferred_areas,
                status=DeliveryAgent.Status.PENDING,
            )
            _link_delivery_agent_user(agent)
            _clear_email_verified(email)

        schedule_delivery_agent_registration_notifications(agent)
        return agent


class DeliveryAgentSerializer(serializers.ModelSerializer):
    class Meta:
        model = DeliveryAgent
        fields = [
            'id', 'name', 'email', 'email_verified', 'phone', 'alternate_phone', 'date_of_birth', 'gender',
            'profile_photo', 'city', 'area', 'address_line', 'pincode', 'preferred_areas',
            'availability_type', 'aadhar_number', 'pan_number', 'driving_license_number',
            'vehicle_type', 'vehicle_number', 'account_holder_name', 'bank_name',
            'emergency_contact_name', 'emergency_contact_phone',
            'status', 'rejection_reason', 'is_available', 'created_at', 'updated_at',
        ]
        read_only_fields = fields


class DeliveryAgentSelfSerializer(serializers.ModelSerializer):
    profile_photo_url = serializers.SerializerMethodField()
    aadhar_document_url = serializers.SerializerMethodField()
    pan_document_url = serializers.SerializerMethodField()
    driving_license_document_url = serializers.SerializerMethodField()
    rc_document_url = serializers.SerializerMethodField()

    class Meta:
        model = DeliveryAgent
        fields = [
            'id', 'name', 'email', 'email_verified', 'phone', 'alternate_phone',
            'date_of_birth', 'gender', 'profile_photo', 'profile_photo_url',
            'city', 'area', 'address_line', 'pincode', 'preferred_areas', 'availability_type',
            'aadhar_number', 'aadhar_document_url',
            'pan_number', 'pan_document_url',
            'driving_license_number', 'driving_license_document_url',
            'vehicle_type', 'vehicle_number', 'rc_document_url',
            'account_holder_name', 'account_number', 'ifsc_code', 'bank_name',
            'emergency_contact_name', 'emergency_contact_phone',
            'status', 'rejection_reason', 'is_available', 'created_at', 'updated_at',
        ]
        read_only_fields = fields

    def _file_url(self, obj, field_name):
        file_field = getattr(obj, field_name, None)
        if not file_field:
            return None
        request = self.context.get('request')
        url = file_field.url
        if request:
            url = request.build_absolute_uri(url)
        updated = getattr(obj, 'updated_at', None)
        if updated:
            ts = int(updated.timestamp())
            sep = '&' if '?' in url else '?'
            return f'{url}{sep}v={ts}'
        return url

    def get_profile_photo_url(self, obj):
        return self._file_url(obj, 'profile_photo')

    def get_aadhar_document_url(self, obj):
        return self._file_url(obj, 'aadhar_document')

    def get_pan_document_url(self, obj):
        return self._file_url(obj, 'pan_document')

    def get_driving_license_document_url(self, obj):
        return self._file_url(obj, 'driving_license_document')

    def get_rc_document_url(self, obj):
        return self._file_url(obj, 'rc_document')


class DeliveryAgentResubmitSerializer(serializers.ModelSerializer):
    preferred_areas = serializers.CharField(required=False, allow_blank=True, default='[]')

    class Meta:
        model = DeliveryAgent
        fields = [
            'name', 'phone', 'alternate_phone', 'date_of_birth', 'gender', 'profile_photo',
            'city', 'area', 'address_line', 'pincode', 'preferred_areas', 'availability_type',
            'aadhar_number', 'aadhar_document', 'pan_number', 'pan_document',
            'driving_license_number', 'driving_license_document',
            'vehicle_type', 'vehicle_number', 'rc_document',
            'account_holder_name', 'account_number', 'ifsc_code', 'bank_name',
            'emergency_contact_name', 'emergency_contact_phone',
        ]

    def validate_aadhar_number(self, value):
        if value is None:
            return value
        if not value.isdigit() or len(value) != 12:
            raise serializers.ValidationError('Aadhar must be exactly 12 digits.')
        return value

    def validate_pan_number(self, value):
        if value is None:
            return value
        if not re.match(r'^[A-Z]{5}[0-9]{4}[A-Z]$', value.upper()):
            raise serializers.ValidationError('Invalid PAN format (e.g. ABCDE1234F).')
        return value.upper()

    def validate_preferred_areas(self, value):
        if isinstance(value, list):
            return value
        if not value:
            return []
        try:
            parsed = json.loads(value)
        except (TypeError, json.JSONDecodeError):
            parsed = [part.strip() for part in value.split(',') if part.strip()]
        if not isinstance(parsed, list):
            raise serializers.ValidationError('Preferred areas must be a list.')
        return parsed

    def _has_uploaded_file(self, field_name, attrs):
        request = self.context.get('request')
        files = request.FILES if request else {}
        if field_name in files:
            return True
        if attrs.get(field_name):
            return True
        return bool(getattr(self.instance, field_name, None))

    def validate(self, attrs):
        if self.instance.status != DeliveryAgent.Status.REJECTED:
            raise ValidationError({'detail': 'Only rejected applications can be edited.'})

        request = self.context.get('request')
        files = request.FILES if request else {}

        required_docs = {
            'aadhar_document': 'Aadhar document',
            'pan_document': 'PAN document',
            'driving_license_document': 'Driving license document',
        }
        for field, label in required_docs.items():
            if not self._has_uploaded_file(field, attrs):
                raise serializers.ValidationError({field: f'{label} is required.'})

        merged = {**{f: getattr(self.instance, f) for f in self.Meta.fields}, **attrs}
        for field in files:
            merged[field] = files[field]

        if not merged.get('aadhar_number'):
            raise serializers.ValidationError({'aadhar_number': 'Aadhar number is required.'})
        if not merged.get('pan_number'):
            raise serializers.ValidationError({'pan_number': 'PAN number is required.'})
        if not merged.get('driving_license_number'):
            raise serializers.ValidationError({'driving_license_number': 'Driving license number is required.'})
        if not merged.get('vehicle_number'):
            raise serializers.ValidationError({'vehicle_number': 'Vehicle number is required.'})
        if not merged.get('account_holder_name') or not merged.get('account_number') or not merged.get('ifsc_code') or not merged.get('bank_name'):
            raise serializers.ValidationError({'bank_name': 'Complete bank details are required.'})
        if not merged.get('emergency_contact_name') or not merged.get('emergency_contact_phone'):
            raise serializers.ValidationError({'emergency_contact_phone': 'Emergency contact is required.'})
        return attrs

    def update(self, instance, validated_data):
        preferred_areas = validated_data.pop('preferred_areas', None)
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        if preferred_areas is not None:
            instance.preferred_areas = preferred_areas
        instance.status = DeliveryAgent.Status.PENDING
        instance.rejection_reason = ''
        instance.is_available = False
        instance.save()
        sync_delivery_agent_profile(instance)
        schedule_delivery_agent_resubmit_notifications(instance)
        return instance


class DeliveryAgentAdminDetailSerializer(serializers.ModelSerializer):
    profile_photo_url = serializers.SerializerMethodField()
    aadhar_document_url = serializers.SerializerMethodField()
    pan_document_url = serializers.SerializerMethodField()
    driving_license_document_url = serializers.SerializerMethodField()
    id_proof_url = serializers.SerializerMethodField()
    rc_document_url = serializers.SerializerMethodField()

    class Meta:
        model = DeliveryAgent
        fields = [
            'id', 'name', 'email', 'email_verified', 'phone', 'alternate_phone',
            'date_of_birth', 'gender', 'profile_photo', 'profile_photo_url',
            'city', 'area', 'address_line', 'pincode', 'preferred_areas', 'availability_type',
            'aadhar_number', 'aadhar_document', 'aadhar_document_url',
            'pan_number', 'pan_document', 'pan_document_url',
            'driving_license_number', 'driving_license_document', 'driving_license_document_url',
            'id_proof', 'id_proof_url',
            'vehicle_type', 'vehicle_number', 'rc_document', 'rc_document_url',
            'account_holder_name', 'account_number', 'ifsc_code', 'bank_name',
            'emergency_contact_name', 'emergency_contact_phone',
            'status', 'rejection_reason', 'is_available', 'created_at', 'updated_at',
        ]

    def _file_url(self, obj, field_name):
        file_field = getattr(obj, field_name, None)
        if not file_field:
            return None
        request = self.context.get('request')
        url = file_field.url
        if request:
            url = request.build_absolute_uri(url)
        updated = getattr(obj, 'updated_at', None)
        if updated:
            ts = int(updated.timestamp())
            sep = '&' if '?' in url else '?'
            return f'{url}{sep}v={ts}'
        return url

    def get_profile_photo_url(self, obj):
        return self._file_url(obj, 'profile_photo')

    def get_aadhar_document_url(self, obj):
        return self._file_url(obj, 'aadhar_document')

    def get_pan_document_url(self, obj):
        return self._file_url(obj, 'pan_document')

    def get_driving_license_document_url(self, obj):
        return self._file_url(obj, 'driving_license_document')

    def get_id_proof_url(self, obj):
        return self._file_url(obj, 'id_proof')

    def get_rc_document_url(self, obj):
        return self._file_url(obj, 'rc_document')


class DeliveryAgentSendOTPSerializer(serializers.Serializer):
    email = serializers.EmailField()

    def validate_email(self, value):
        from rb.auth_constants import ACCOUNT_NOT_FOUND_MESSAGE, ACCOUNT_SUSPENDED_MESSAGE

        email = value.strip().lower()
        try:
            agent = DeliveryAgent.objects.select_related('user').get(email__iexact=email)
        except DeliveryAgent.DoesNotExist:
            raise serializers.ValidationError(ACCOUNT_NOT_FOUND_MESSAGE)

        user = agent.user
        if user is None:
            user = User.objects.filter(
                Q(email__iexact=email) | Q(username__iexact=email),
                role=User.Role.DELIVERY_AGENT,
            ).first()
        if user and not user.is_active:
            raise serializers.ValidationError(ACCOUNT_SUSPENDED_MESSAGE)
        return email

    def create(self, validated_data):
        email = validated_data['email']
        agent = DeliveryAgent.objects.get(email__iexact=email)

        otp_code = ''.join(random.choices(string.digits, k=6))
        agent.otp = otp_code
        agent.otp_expiry = timezone.now() + timezone.timedelta(minutes=10)
        agent.save(update_fields=['otp', 'otp_expiry'])

        try:
            send_branded_email(
                subject=f'{otp_code} is your ReserveBites delivery login code',
                template_name='otp',
                context={
                    'otp_code': otp_code,
                    'expiry_minutes': 10,
                    'recipient_name': agent.name,
                },
                recipient_list=[email],
            )
        except Exception as exc:
            raise serializers.ValidationError({
                'email': f'Failed to send OTP email. Please try again. ({exc})',
            }) from exc

        return {'detail': 'OTP sent to email'}


class DeliveryAgentVerifyOTPSerializer(serializers.Serializer):
    email = serializers.EmailField()
    otp = serializers.CharField(max_length=6, min_length=6)

    def validate_email(self, value):
        return value.strip().lower()

    def validate(self, attrs):
        from rb.auth_constants import ACCOUNT_NOT_FOUND_MESSAGE

        email = attrs['email']
        try:
            agent = DeliveryAgent.objects.get(email__iexact=email)
        except DeliveryAgent.DoesNotExist:
            raise ValidationError({'email': ACCOUNT_NOT_FOUND_MESSAGE})

        if not agent.otp or not agent.otp_expiry:
            raise ValidationError({'otp': 'No OTP requested. Please send OTP first.'})
        if agent.otp_expiry < timezone.now():
            raise ValidationError({'otp': 'OTP has expired. Request a new code.'})
        if agent.otp != attrs['otp']:
            raise ValidationError({'otp': 'Invalid OTP.'})

        attrs['agent'] = agent
        return attrs

    def create(self, validated_data):
        agent = validated_data['agent']

        user = _link_delivery_agent_user(agent)

        agent.otp = None
        agent.otp_expiry = None
        agent.save(update_fields=['otp', 'otp_expiry'])

        if agent.status == DeliveryAgent.Status.APPROVED:
            sync_delivery_agent_profile(agent)

        response = build_login_response(user)
        response['agent'] = DeliveryAgentSerializer(agent).data
        return response


class DeliveryAgentAvailabilitySerializer(serializers.Serializer):
    is_available = serializers.BooleanField(required=False)
