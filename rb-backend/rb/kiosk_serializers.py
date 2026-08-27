from decimal import Decimal

from django.utils import timezone
from rest_framework import serializers

from rb.media_url_utils import build_media_absolute_url
from rb.kiosk_auth import generate_kiosk_pin, generate_qr_secret, resolve_active_kiosk_by_credentials
from rb.kiosk_payments import KIOSK_ONLINE_THRESHOLD_SECONDS, get_branch_upi_vpa
from rb.kiosk_services import build_kiosk_line_items, create_kiosk_order, get_or_create_kiosk_guest_user
from rb.models import Kiosk, KioskPaymentSession
from rb.order_models import Order
from rb.takeaway_serializers import TakeawayOrderItemInputSerializer
from rb.takeaway_services import compute_takeaway_totals


class OwnerKioskSerializer(serializers.ModelSerializer):
    branch_id = serializers.IntegerField(source='branch.id', read_only=True)
    restaurant_id = serializers.IntegerField(source='branch.restaurant_id', read_only=True)
    restaurant_slug = serializers.CharField(source='branch.restaurant.slug', read_only=True)
    restaurant_name = serializers.CharField(source='branch.restaurant.name', read_only=True)
    branch_name = serializers.CharField(source='branch.name', read_only=True)
    is_online = serializers.SerializerMethodField()
    qr_payload = serializers.SerializerMethodField()

    class Meta:
        model = Kiosk
        fields = (
            'id',
            'name',
            'pin',
            'status',
            'branch_id',
            'branch_name',
            'restaurant_id',
            'restaurant_slug',
            'restaurant_name',
            'last_sync',
            'is_online',
            'qr_payload',
            'created_at',
        )
        read_only_fields = (
            'id',
            'pin',
            'branch_id',
            'branch_name',
            'restaurant_id',
            'restaurant_slug',
            'restaurant_name',
            'last_sync',
            'is_online',
            'qr_payload',
            'created_at',
        )

    def get_is_online(self, obj):
        if not obj.last_sync:
            return False
        return (timezone.now() - obj.last_sync).total_seconds() < KIOSK_ONLINE_THRESHOLD_SECONDS

    def get_qr_payload(self, obj):
        return {
            'kiosk_id': str(obj.id),
            'qr_secret': obj.qr_secret,
            'branch_id': obj.branch_id,
        }


class OwnerKioskCreateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Kiosk
        fields = ('name',)

    def validate_name(self, value):
        name = (value or '').strip()
        if not name:
            raise serializers.ValidationError('Kiosk name is required.')
        if len(name) > 120:
            raise serializers.ValidationError('Kiosk name is too long.')
        return name

    def create(self, validated_data):
        branch = self.context['branch']
        request = self.context['request']
        return Kiosk.objects.create(
            branch=branch,
            name=validated_data['name'],
            pin=generate_kiosk_pin(branch),
            qr_secret=generate_qr_secret(),
            created_by=request.user if request.user.is_authenticated else None,
        )


class OwnerKioskUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Kiosk
        fields = ('name', 'status')

    def validate_name(self, value):
        if value is None:
            return value
        name = value.strip()
        if not name:
            raise serializers.ValidationError('Kiosk name cannot be empty.')
        return name

    def validate_status(self, value):
        allowed = {choice for choice, _ in Kiosk.Status.choices}
        if value not in allowed:
            raise serializers.ValidationError('Invalid kiosk status.')
        return value

    def update(self, instance, validated_data):
        new_status = validated_data.get('status', instance.status)
        activating = (
            new_status == Kiosk.Status.ACTIVE and instance.status != Kiosk.Status.ACTIVE
        )
        if not activating:
            return super().update(instance, validated_data)

        from django.db import transaction

        from rb.models import Branch
        from rb.saas_device_entitlements import check_can_add_active_kiosk

        with transaction.atomic():
            Branch.objects.select_for_update().get(pk=instance.branch_id)
            ok, message = check_can_add_active_kiosk(instance.branch)
            if not ok:
                raise serializers.ValidationError({'status': message})
            return super().update(instance, validated_data)


class KioskActivateSerializer(serializers.Serializer):
    pin = serializers.CharField(required=False, allow_blank=True, max_length=6)
    qr_secret = serializers.CharField(required=False, allow_blank=True)
    branch_id = serializers.IntegerField(required=False)

    def validate(self, attrs):
        pin = (attrs.get('pin') or '').strip()
        qr_secret = (attrs.get('qr_secret') or '').strip()
        if not pin and not qr_secret:
            raise serializers.ValidationError('Provide a PIN or scan the kiosk QR code.')
        if pin and len(pin) != 6:
            raise serializers.ValidationError({'pin': 'PIN must be exactly 6 digits.'})
        attrs['pin'] = pin
        attrs['qr_secret'] = qr_secret
        return attrs

    def save(self):
        pin = self.validated_data.get('pin')
        qr_secret = self.validated_data.get('qr_secret')
        branch_id = self.validated_data.get('branch_id')

        kiosk = resolve_active_kiosk_by_credentials(
            pin=pin,
            qr_secret=qr_secret,
            branch_id=branch_id,
        )

        if kiosk is None:
            raise serializers.ValidationError({'pin': 'Invalid kiosk credentials.'})

        from rb.kiosk_auth import issue_kiosk_token

        kiosk.last_sync = timezone.now()
        kiosk.save(update_fields=['last_sync'])
        token = issue_kiosk_token(kiosk)
        restaurant = kiosk.branch.restaurant
        request = self.context.get('request')
        return {
            'kiosk_token': token,
            'kiosk': {
                'id': str(kiosk.id),
                'name': kiosk.name,
                'status': kiosk.status,
            },
            'branch': {
                'id': kiosk.branch_id,
                'name': kiosk.branch.name,
                'branch_code': kiosk.branch.branch_code,
                'city': kiosk.branch.city,
            },
            'restaurant': {
                'id': restaurant.id,
                'name': restaurant.name,
                'slug': restaurant.slug,
                'logo': build_media_absolute_url(request, restaurant.logo) if restaurant.logo else '',
            },
        }


class KioskVerifyPinSerializer(serializers.Serializer):
    """Confirm the kiosk device PIN using the same credential lookup as activate."""

    pin = serializers.CharField(max_length=6)

    def validate_pin(self, value):
        pin = (value or '').strip()
        if len(pin) != 6 or not pin.isdigit():
            raise serializers.ValidationError('PIN must be exactly 6 digits.')
        return pin

    def save(self):
        device = self.context['kiosk']
        pin = self.validated_data['pin']
        matched = resolve_active_kiosk_by_credentials(
            pin=pin,
            branch_id=device.branch_id,
        )
        if matched is None or matched.id != device.id:
            raise serializers.ValidationError({'pin': 'Invalid kiosk credentials.'})
        return {'verified': True}


class KioskPaymentInitiateSerializer(serializers.Serializer):
    amount = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=Decimal('0.01'))
    payment_method = serializers.ChoiceField(choices=['card', 'upi'])


class KioskPaymentAcknowledgeSerializer(serializers.Serializer):
    pass


class KioskPaymentVerifySerializer(serializers.Serializer):
    razorpay_order_id = serializers.CharField(max_length=64)
    razorpay_payment_id = serializers.CharField(max_length=64)
    razorpay_signature = serializers.CharField(max_length=128)


class KioskPaymentSessionSerializer(serializers.ModelSerializer):
    upi_uri = serializers.SerializerMethodField()
    merchant_name = serializers.SerializerMethodField()
    upi_vpa = serializers.SerializerMethodField()
    razorpay_enabled = serializers.SerializerMethodField()
    razorpay_key_id = serializers.SerializerMethodField()
    amount_paise = serializers.SerializerMethodField()
    currency = serializers.SerializerMethodField()

    class Meta:
        model = KioskPaymentSession
        fields = (
            'id',
            'reference',
            'amount',
            'payment_method',
            'status',
            'upi_uri',
            'upi_vpa',
            'merchant_name',
            'razorpay_order_id',
            'razorpay_payment_id',
            'razorpay_enabled',
            'razorpay_key_id',
            'amount_paise',
            'currency',
            'expires_at',
            'acknowledged_at',
            'paid_at',
            'created_at',
        )

    def get_razorpay_enabled(self, obj):
        from rb.kiosk_razorpay import razorpay_configured

        return razorpay_configured() and bool(obj.razorpay_order_id)

    def get_razorpay_key_id(self, obj):
        from rb.kiosk_razorpay import get_razorpay_key_id, razorpay_configured

        if not razorpay_configured() or not obj.razorpay_order_id:
            return ''
        return get_razorpay_key_id()

    def get_amount_paise(self, obj):
        return int(obj.amount * 100)

    def get_currency(self, obj):
        return 'INR'

    def get_merchant_name(self, obj):
        return obj.kiosk.branch.restaurant.name

    def get_upi_vpa(self, obj):
        return get_branch_upi_vpa(obj.kiosk)

    def get_upi_uri(self, obj):
        # Online kiosk payments use Razorpay Checkout; branch UPI QR is not used.
        return ''


class KioskOrderCreateSerializer(serializers.Serializer):
    service_type = serializers.ChoiceField(choices=['dine_in', 'takeaway'])
    items = TakeawayOrderItemInputSerializer(many=True)
    payment_method = serializers.ChoiceField(
        choices=['cash', 'card', 'upi', 'online'],
        default='cash',
        required=False,
    )
    special_instructions = serializers.CharField(required=False, allow_blank=True, default='')
    idempotency_key = serializers.CharField(max_length=64)
    payment_session_id = serializers.UUIDField(required=False, allow_null=True)
    offer_code = serializers.CharField(required=False, allow_blank=True, default='')
    customer_phone = serializers.CharField(required=False, allow_blank=True, default='')

    def validate_items(self, value):
        if not value:
            raise serializers.ValidationError('At least one item is required.')
        return value

    def validate(self, attrs):
        kiosk = self.context['kiosk']
        branch = kiosk.branch
        from rb.branch_querysets import validate_branch_allows_orders

        validate_branch_allows_orders(branch, field='branch')

        from rb.ordering_availability import assert_branch_accepting_customer_orders

        assert_branch_accepting_customer_orders(branch, field='branch')

        from rb.saas_billing_guards import validate_branch_live_ops_for_customer_order

        validate_branch_live_ops_for_customer_order(branch)
        service_type = attrs['service_type']

        if service_type == Order.ServiceType.TAKEAWAY and not branch.accepts_takeaway:
            raise serializers.ValidationError(
                {'service_type': 'This branch does not accept takeaway orders.'}
            )

        existing = Order.objects.filter(
            idempotency_key=attrs['idempotency_key'],
            order_source=Order.OrderSource.KIOSK,
            kiosk=kiosk,
        ).first()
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
        attrs['service_type'] = (
            Order.ServiceType.DINE_IN
            if service_type == 'dine_in'
            else Order.ServiceType.TAKEAWAY
        )

        subtotal, _, total_amount, _ = compute_takeaway_totals(attrs['line_items'], branch=branch)
        offer_code = (attrs.get('offer_code') or '').strip()
        attrs['offer'] = None
        attrs['offer_discount'] = Decimal('0')
        attrs['offer_free_delivery'] = False
        if offer_code:
            from rb.offer_services import resolve_offer_for_order

            api_service_type = 'dine_in' if service_type == 'dine_in' else 'takeaway'
            customer_phone = (attrs.get('customer_phone') or '').strip()
            try:
                offer, discount, free_delivery = resolve_offer_for_order(
                    offer_code,
                    user=None,
                    restaurant_id=branch.restaurant_id,
                    subtotal=subtotal,
                    delivery_fee=Decimal('0'),
                    line_items=attrs['line_items'],
                    service_type=api_service_type,
                    branch_id=branch.id,
                    customer_phone=customer_phone or None,
                )
            except ValueError as exc:
                raise serializers.ValidationError({'offer_code': str(exc)}) from exc
            attrs['offer'] = offer
            attrs['offer_discount'] = discount
            attrs['offer_free_delivery'] = free_delivery
            total_amount = max(total_amount - discount, Decimal('0'))

        payment_method = attrs.get('payment_method', 'cash')
        payment_session_id = attrs.get('payment_session_id')
        if payment_method in ('card', 'upi', 'online'):
            if not payment_session_id:
                raise serializers.ValidationError(
                    {'payment_session_id': 'Digital payments require a confirmed payment session.'}
                )
            from rb.kiosk_payments import get_payment_session_for_kiosk

            session = get_payment_session_for_kiosk(kiosk, payment_session_id)
            if session is None:
                raise serializers.ValidationError(
                    {'payment_session_id': 'Invalid payment session.'}
                )
            if session.payment_method != payment_method:
                raise serializers.ValidationError(
                    {'payment_session_id': 'Payment session method does not match.'}
                )
            _, _, total_amount, _ = compute_takeaway_totals(
                attrs['line_items'],
                discount_amount=attrs.get('offer_discount') or Decimal('0'),
                branch=branch,
            )
            from rb.kiosk_payments import validate_payment_session_for_order

            try:
                validate_payment_session_for_order(session, expected_amount=total_amount)
            except ValueError as exc:
                raise serializers.ValidationError({'payment_session_id': str(exc)}) from exc
            attrs['payment_session'] = session
        elif payment_session_id:
            raise serializers.ValidationError(
                {'payment_session_id': 'Payment session is only used for card/UPI payments.'}
            )

        return attrs

    def create(self, validated_data):
        if validated_data.get('existing_order'):
            return validated_data['existing_order']
        kiosk = self.context['kiosk']
        try:
            return create_kiosk_order(kiosk, validated_data)
        except serializers.ValidationError:
            raise


class KioskOrderResponseSerializer(serializers.ModelSerializer):
    items_count = serializers.SerializerMethodField()
    items = serializers.SerializerMethodField()

    class Meta:
        model = Order
        fields = (
            'id',
            'order_number',
            'service_type',
            'status',
            'subtotal',
            'tax_amount',
            'taxable_value',
            'cgst_amount',
            'sgst_amount',
            'igst_amount',
            'cess_amount',
            'is_inter_state_tax',
            'invoice_number',
            'restaurant_gstin_snapshot',
            'platform_gstin_snapshot',
            'restaurant_tax_amount',
            'restaurant_cgst_amount',
            'restaurant_sgst_amount',
            'restaurant_igst_amount',
            'platform_tax_amount',
            'platform_cgst_amount',
            'platform_sgst_amount',
            'platform_igst_amount',
            'total_amount',
            'payment_method',
            'payment_status',
            'token_number',
            'table_number',
            'estimated_ready_at',
            'order_source',
            'items_count',
            'items',
            'created_at',
        )

    def get_items_count(self, obj):
        return obj.items.count()

    def get_items(self, obj):
        return [
            {
                'menu_item_name': i.menu_item_name,
                'variant_name': i.variant_name,
                'quantity': i.quantity,
                'unit_price': str(i.unit_price),
                'item_total': str(i.item_total),
                'hsn_sac_code': i.hsn_sac_code,
                'taxable_value': str(i.taxable_value) if i.taxable_value is not None else None,
                'cgst_amount': str(i.cgst_amount) if i.cgst_amount is not None else None,
                'sgst_amount': str(i.sgst_amount) if i.sgst_amount is not None else None,
                'igst_amount': str(i.igst_amount) if i.igst_amount is not None else None,
            }
            for i in obj.items.all()
        ]
