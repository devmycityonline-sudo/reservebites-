import random
import string

from django.conf import settings
from django.contrib.auth import authenticate, get_user_model
from django.utils import timezone
from rest_framework import serializers
from rest_framework.exceptions import AuthenticationFailed, PermissionDenied, ValidationError
from rest_framework_simplejwt.tokens import RefreshToken

from rb.auth_utils import build_auth_user_response
from rb.email_service import send_branded_email
from rb.models import Branch, CustomerAddress, CustomerProfile, OTP, Permission, Restaurant, Role

User = get_user_model()


def build_login_response(user):
    refresh = RefreshToken.for_user(user)
    return {
        'access': str(refresh.access_token),
        'refresh': str(refresh),
        'user': build_auth_user_response(user),
    }


class PermissionSerializer(serializers.ModelSerializer):
    class Meta:
        model = Permission
        fields = ['id', 'name', 'codename', 'description', 'created_at']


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
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError('A user with this email already exists.')
        return value.lower()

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

    def create(self, validated_data):
        email = validated_data['email'].lower()
        otp_code = ''.join(random.choices(string.digits, k=6))
        expires_at = timezone.now() + timezone.timedelta(minutes=10)

        OTP.objects.create(
            email=email,
            otp=otp_code,
            expires_at=expires_at,
        )

        user = User.objects.filter(email__iexact=email).first()
        recipient_name = user.full_name if user else email.split('@')[0]

        try:
            send_branded_email(
                subject=f'{otp_code} is your ReserveBites verification code',
                template_name='otp',
                context={
                    'otp_code': otp_code,
                    'expiry_minutes': 10,
                    'recipient_name': recipient_name,
                },
                recipient_list=[email],
            )
        except Exception as exc:
            raise serializers.ValidationError({
                'email': f'Failed to send OTP email. Please try again. ({exc})',
            }) from exc

        return {'detail': 'OTP sent to email'}


class VerifyOTPSerializer(serializers.Serializer):
    email = serializers.EmailField()
    otp = serializers.CharField(max_length=6, min_length=6)

    def validate(self, attrs):
        email = attrs['email'].lower()
        otp_code = attrs['otp']

        otp_record = (
            OTP.objects.filter(email=email, otp=otp_code, is_used=False)
            .order_by('-created_at')
            .first()
        )

        if not otp_record:
            raise serializers.ValidationError({'otp': 'Invalid OTP.'})

        if otp_record.expires_at < timezone.now():
            raise serializers.ValidationError({'otp': 'OTP has expired.'})

        attrs['otp_record'] = otp_record
        attrs['email'] = email
        return attrs

    def create(self, validated_data):
        otp_record = validated_data['otp_record']
        email = validated_data['email']

        otp_record.is_used = True
        otp_record.save(update_fields=['is_used'])

        user = User.objects.filter(email__iexact=email).first()
        if not user:
            user = User.objects.create_user(
                username=email,
                email=email,
                full_name=email.split('@')[0],
                role=User.Role.CUSTOMER,
                auth_provider=User.AuthProvider.EMAIL_OTP,
            )

        if user.role != User.Role.CUSTOMER:
            raise ValidationError({'email': 'Use staff login for this account.'})

        return build_login_response(user)


class GoogleAuthSerializer(serializers.Serializer):
    id_token = serializers.CharField()

    def validate(self, attrs):
        try:
            from google.auth.transport import requests as google_requests
            from google.oauth2 import id_token as google_id_token
        except ImportError as exc:
            print("IMPORT ERROR:", exc)
            raise serializers.ValidationError({'id_token': 'Google auth is not configured.'}) from exc

        client_id = getattr(settings, 'GOOGLE_CLIENT_ID', None)
        if not client_id:
            raise serializers.ValidationError({'id_token': 'Google client ID is not configured.'})

        token = attrs['id_token']
        idinfo = None

        try:
            idinfo = google_id_token.verify_oauth2_token(
                token,
                google_requests.Request(),
                client_id,
            )
        except ValueError:
            import urllib.request
            import json

            req = urllib.request.Request(
                'https://www.googleapis.com/oauth2/v3/userinfo',
                headers={'Authorization': f'Bearer {token}'},
            )
            try:
                with urllib.request.urlopen(req, timeout=10) as response:
                    idinfo = json.loads(response.read().decode())
            except Exception as exc:
                raise serializers.ValidationError({'id_token': 'Invalid Google token.'}) from exc

        attrs['email'] = idinfo.get('email', '').lower()
        attrs['full_name'] = idinfo.get('name', '')
        attrs['google_id'] = idinfo.get('sub', '')
        return attrs

    def create(self, validated_data):
        email = validated_data['email']
        if not email:
            raise serializers.ValidationError({'id_token': 'Email not provided by Google.'})

        user = User.objects.filter(email__iexact=email).first()
        if user:
            if not user.google_id:
                user.google_id = validated_data['google_id']
                user.save(update_fields=['google_id'])
        else:
            user = User.objects.create_user(
                username=email,
                email=email,
                full_name=validated_data['full_name'] or email.split('@')[0],
                role=User.Role.CUSTOMER,
                auth_provider=User.AuthProvider.GOOGLE,
                google_id=validated_data['google_id'],
            )

        if user.role != User.Role.CUSTOMER:
            raise serializers.ValidationError({'id_token': 'Use staff login for this account.'})

        return build_login_response(user)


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
            raise AuthenticationFailed('User account is disabled.')

        if user.role == User.Role.CUSTOMER:
            raise PermissionDenied('Use email OTP or Google to login')

        allowed_roles = self.context.get('allowed_roles', [])
        if allowed_roles and user.role not in allowed_roles:
            raise PermissionDenied('Access denied for this panel')

        attrs['user'] = user
        return attrs

    def create(self, validated_data):
        return build_login_response(validated_data['user'])


class CustomerAddressSerializer(serializers.ModelSerializer):
    address = serializers.CharField(source='address_line', required=False)

    class Meta:
        model = CustomerAddress
        fields = [
            'id', 'label', 'address', 'address_line', 'city',
            'state', 'pincode', 'is_default', 'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']
        extra_kwargs = {
            'address_line': {'required': False},
        }

    def validate(self, attrs):
        address_line = attrs.get('address_line')
        if address_line is None and self.instance:
            address_line = self.instance.address_line
        if not address_line:
            raise serializers.ValidationError({'address': 'Address is required.'})
        attrs['address_line'] = address_line
        return attrs


class ProfileUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ['full_name', 'phone']

    def validate_phone(self, value):
        if value is None:
            return ''
        return value.strip()


class ProfileSerializer(serializers.Serializer):
    user = serializers.SerializerMethodField()
    loyalty = serializers.SerializerMethodField()
    addresses = serializers.SerializerMethodField()

    def get_user(self, obj):
        return build_auth_user_response(obj['user'])

    def get_loyalty(self, obj):
        profile = obj['profile']
        tier = profile.loyalty_tier
        return {
            'points': profile.loyalty_points,
            'tier': tier,
            'tier_label': tier.label,
        }

    def get_addresses(self, obj):
        return CustomerAddressSerializer(obj['addresses'], many=True).data
