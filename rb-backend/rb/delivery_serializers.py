import json
import re

from django.utils import timezone
from rest_framework import serializers

from rb.models import User
from rb.order_customer_utils import resolve_order_customer_name, resolve_order_customer_phone
from rb.order_models import DeliveryAgentProfile, Order, OrderItem


class DeliveryAgentRegisterSerializer(serializers.Serializer):
    full_name = serializers.CharField(max_length=150)
    email = serializers.EmailField()
    phone = serializers.CharField(max_length=15)
    password = serializers.CharField(min_length=8, write_only=True)

    date_of_birth = serializers.DateField(required=False, allow_null=True)
    profile_photo = serializers.ImageField(required=False, allow_null=True)

    aadhar_number = serializers.CharField(max_length=12)
    aadhar_document = serializers.FileField()
    pan_number = serializers.CharField(max_length=10)
    pan_document = serializers.FileField()
    driving_license_number = serializers.CharField(max_length=20)
    driving_license_document = serializers.FileField()

    vehicle_type = serializers.ChoiceField(choices=DeliveryAgentProfile.VehicleType.choices)
    vehicle_number = serializers.CharField(max_length=20)
    rc_document = serializers.FileField(required=False, allow_null=True)
    insurance_document = serializers.FileField(required=False, allow_null=True)

    city = serializers.CharField(max_length=100)
    areas = serializers.CharField(required=False, allow_blank=True, default='[]')
    availability = serializers.ChoiceField(choices=DeliveryAgentProfile.AvailabilityType.choices)

    account_holder_name = serializers.CharField(max_length=150)
    account_number = serializers.CharField(max_length=20)
    ifsc_code = serializers.CharField(max_length=11)
    bank_name = serializers.CharField(max_length=150)

    def validate_email(self, value):
        email = value.strip().lower()
        if User.objects.filter(email__iexact=email).exists():
            raise serializers.ValidationError('This email is already registered.')
        return email

    def validate_aadhar_number(self, value):
        if not value.isdigit() or len(value) != 12:
            raise serializers.ValidationError('Aadhar must be exactly 12 digits.')
        return value

    def validate_pan_number(self, value):
        if not re.match(r'^[A-Z]{5}[0-9]{4}[A-Z]$', value.upper()):
            raise serializers.ValidationError('Invalid PAN format.')
        return value.upper()

    def validate_areas(self, value):
        if isinstance(value, list):
            return value
        if not value:
            return []
        try:
            parsed = json.loads(value)
        except (TypeError, json.JSONDecodeError):
            parsed = [part.strip() for part in value.split(',') if part.strip()]
        if not isinstance(parsed, list):
            raise serializers.ValidationError('Areas must be a list.')
        return parsed

    def create(self, validated_data):
        email = validated_data['email']
        user = User.objects.create_user(
            username=email,
            email=email,
            full_name=validated_data['full_name'],
            phone=validated_data['phone'],
            role=User.Role.DELIVERY_AGENT,
            auth_provider=User.AuthProvider.USERNAME_PASSWORD,
            is_active=False,
        )
        user.set_password(validated_data['password'])
        user.save(update_fields=['password'])

        DeliveryAgentProfile.objects.create(
            user=user,
            date_of_birth=validated_data.get('date_of_birth'),
            profile_photo=validated_data.get('profile_photo'),
            aadhar_number=validated_data['aadhar_number'],
            aadhar_document=validated_data['aadhar_document'],
            pan_number=validated_data['pan_number'],
            pan_document=validated_data['pan_document'],
            driving_license_number=validated_data['driving_license_number'],
            driving_license_document=validated_data['driving_license_document'],
            vehicle_type=validated_data['vehicle_type'],
            vehicle_number=validated_data['vehicle_number'],
            rc_document=validated_data.get('rc_document'),
            insurance_document=validated_data.get('insurance_document'),
            city=validated_data['city'],
            areas=validated_data.get('areas', []),
            availability=validated_data['availability'],
            account_holder_name=validated_data['account_holder_name'],
            account_number=validated_data['account_number'],
            ifsc_code=validated_data['ifsc_code'],
            bank_name=validated_data['bank_name'],
            approval_status=DeliveryAgentProfile.ApprovalStatus.PENDING,
            submitted_at=timezone.now(),
        )
        return user


class AgentProfileSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(source='user.full_name', read_only=True)
    email = serializers.CharField(source='user.email', read_only=True)
    phone = serializers.CharField(source='user.phone', read_only=True)
    username = serializers.CharField(source='user.username', read_only=True)

    class Meta:
        model = DeliveryAgentProfile
        fields = [
            'id', 'username', 'full_name', 'email', 'phone',
            'date_of_birth', 'profile_photo',
            'aadhar_number', 'aadhar_document',
            'pan_number', 'pan_document',
            'driving_license_number', 'driving_license_document',
            'vehicle_type', 'vehicle_number',
            'rc_document', 'insurance_document',
            'city', 'areas', 'availability',
            'account_holder_name', 'account_number', 'ifsc_code', 'bank_name',
            'approval_status', 'rejection_reason',
            'is_online', 'total_deliveries', 'rating',
            'submitted_at', 'approved_at', 'created_at',
        ]


class DeliveryOrderItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = OrderItem
        fields = ['menu_item_name', 'variant_name', 'quantity', 'item_total']


class DeliveryOrderSerializer(serializers.ModelSerializer):
    items = DeliveryOrderItemSerializer(many=True, read_only=True)
    restaurant_name = serializers.CharField(source='restaurant.name', read_only=True)
    restaurant_address = serializers.CharField(source='branch.address', read_only=True)
    customer_name = serializers.SerializerMethodField()
    customer_phone = serializers.SerializerMethodField()
    delivery_address_full = serializers.SerializerMethodField()
    is_cod = serializers.SerializerMethodField()
    cod_amount = serializers.SerializerMethodField()
    surge_active = serializers.SerializerMethodField()

    class Meta:
        model = Order
        fields = [
            'id', 'order_number', 'status',
            'restaurant_name', 'restaurant_address',
            'customer_name', 'customer_phone',
            'delivery_address_full', 'delivery_instructions',
            'subtotal', 'delivery_fee', 'total_amount',
            'payment_method', 'payment_status',
            'is_cod', 'cod_amount', 'surge_active',
            'items', 'created_at', 'estimated_delivery_minutes',
            'assigned_at', 'delivered_at',
        ]

    def get_delivery_address_full(self, obj):
        if obj.delivery_address:
            return obj.delivery_address.full_address
        if (obj.order_source or Order.OrderSource.APP) == Order.OrderSource.POS:
            from rb.order_customer_utils import _parse_delivery_instruction_field

            return _parse_delivery_instruction_field(obj.delivery_instructions, 'Address:')
        return ''

    def get_customer_name(self, obj):
        return resolve_order_customer_name(obj)

    def get_customer_phone(self, obj):
        return resolve_order_customer_phone(obj)

    def get_is_cod(self, obj):
        from rb.delivery_earnings_services import is_cod_order

        return is_cod_order(obj)

    def get_cod_amount(self, obj):
        from rb.delivery_earnings_services import is_cod_order

        return str(obj.total_amount) if is_cod_order(obj) else '0.00'

    def get_surge_active(self, obj):
        from rb.delivery_earnings_services import get_active_pricing_config

        return get_active_pricing_config().surge_active
