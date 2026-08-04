from decimal import Decimal

from django.core.exceptions import ObjectDoesNotExist
from django.db import transaction
from django.utils import timezone
from rest_framework import serializers

from menu.models import MenuItem
from rb.customer_serializers import OrderItemSerializer, OrderStatusLogSerializer
from rb.models import Branch
from rb.media_url_utils import build_media_absolute_url
from rb.order_customer_utils import resolve_order_customer_name, resolve_order_customer_phone
from rb.order_models import Order, OrderItem, OrderStatusLog, TakeawaySettings
from rb.offer_services import apply_offer_redemption_at_checkout, resolve_offer_for_order
from rb.checkout_payment_constants import reject_direct_online_payment
from rb.takeaway_services import (
    compute_takeaway_line_item,
    compute_takeaway_totals,
    count_active_takeaway_orders,
    create_takeaway_order_notifications,
    default_estimated_ready_at,
    find_existing_idempotent_order,
    generate_takeaway_order_number,
    get_takeaway_settings,
    log_order_status_change,
    resolve_variant,
    sanitize_special_instructions,
    validate_menu_item_for_branch,
    validate_scheduled_pickup,
)


class TakeawayOrderItemInputSerializer(serializers.Serializer):
    menu_item_id = serializers.IntegerField()
    variant_id = serializers.IntegerField(required=False, allow_null=True)
    addon_ids = serializers.ListField(
        child=serializers.IntegerField(), required=False, default=list
    )
    quantity = serializers.IntegerField(min_value=1)
    special_instructions = serializers.CharField(required=False, allow_blank=True, default='')

    def validate_special_instructions(self, value):
        return sanitize_special_instructions(value or '')


class TakeawayOrderCreateSerializer(serializers.Serializer):
    branch_id = serializers.IntegerField()
    items = TakeawayOrderItemInputSerializer(many=True)
    special_instructions = serializers.CharField(required=False, allow_blank=True, default='')
    idempotency_key = serializers.CharField(max_length=64)
    scheduled_pickup_time = serializers.DateTimeField(required=False, allow_null=True)
    payment_method = serializers.ChoiceField(
        choices=['cash', 'card', 'upi', 'online'],
        default='cash',
        required=False,
    )
    client_total = serializers.DecimalField(
        max_digits=10, decimal_places=2, required=False, write_only=True
    )
    offer_code = serializers.CharField(required=False, allow_blank=True, default='')

    def validate_items(self, value):
        if not value:
            raise serializers.ValidationError('At least one item is required.')
        return value

    def validate(self, attrs):
        user = self.context['request'].user
        idempotency_key = attrs.get('idempotency_key')
        existing = find_existing_idempotent_order(user, idempotency_key)
        if existing:
            attrs['existing_order'] = existing
            return attrs

        try:
            branch = Branch.objects.select_related('restaurant').get(pk=attrs['branch_id'])
        except Branch.DoesNotExist:
            raise serializers.ValidationError({'branch_id': 'Branch not found.'})

        if not branch.is_active:
            raise serializers.ValidationError({'branch_id': 'Branch is not active.'})

        from rb.branch_querysets import validate_branch_allows_orders

        validate_branch_allows_orders(branch)

        from rb.saas_billing_guards import validate_branch_live_ops_for_customer_order

        validate_branch_live_ops_for_customer_order(branch)

        settings_obj = get_takeaway_settings(branch)
        if not settings_obj.is_enabled:
            raise serializers.ValidationError(
                {'branch_id': 'This branch does not accept takeaway orders.'}
            )

        scheduled = attrs.get('scheduled_pickup_time')
        schedule_error = validate_scheduled_pickup(scheduled, settings_obj)
        if schedule_error:
            raise serializers.ValidationError({'scheduled_pickup_time': schedule_error})

        if settings_obj.max_active_orders is not None:
            active_count = count_active_takeaway_orders(branch)
            if active_count >= settings_obj.max_active_orders:
                raise serializers.ValidationError(
                    {'branch_id': 'This branch has reached the maximum number of active orders.'}
                )

        line_items = []
        unavailable = []

        for row in attrs['items']:
            menu_item, err = validate_menu_item_for_branch(branch.id, row['menu_item_id'])
            if err:
                if menu_item is None:
                    raise serializers.ValidationError({'items': err})
                unavailable.append({'menu_item_id': row['menu_item_id'], 'message': err})
                continue

            variant, verr = resolve_variant(menu_item, row.get('variant_id'))
            if verr:
                raise serializers.ValidationError({'items': verr})

            try:
                line = compute_takeaway_line_item(
                    menu_item,
                    variant,
                    row.get('addon_ids') or [],
                    row['quantity'],
                )
            except ValueError as exc:
                raise serializers.ValidationError({'items': str(exc)}) from exc
            line_items.append(line)

        if unavailable:
            raise serializers.ValidationError({'unavailable_items': unavailable})

        from inventory.services import validate_line_items_stock

        stock_unavailable = validate_line_items_stock(
            line_items, restaurant_id=branch.restaurant_id, branch_id=branch.id,
        )
        if stock_unavailable:
            raise serializers.ValidationError({'unavailable_items': stock_unavailable})

        attrs['branch'] = branch
        attrs['settings'] = settings_obj
        attrs['line_items'] = line_items
        attrs['special_instructions'] = sanitize_special_instructions(
            attrs.get('special_instructions', '')
        )

        subtotal, _, _, _ = compute_takeaway_totals(line_items, branch=branch)
        offer_code = (attrs.get('offer_code') or '').strip()
        attrs['offer'] = None
        attrs['offer_discount'] = Decimal('0')
        attrs['offer_free_delivery'] = False

        if offer_code:
            try:
                offer, discount, free_delivery = resolve_offer_for_order(
                    offer_code,
                    user=user,
                    restaurant_id=branch.restaurant_id,
                    subtotal=subtotal,
                    delivery_fee=Decimal('0'),
                    line_items=line_items,
                    service_type='takeaway',
                    branch_id=branch.id,
                )
            except ValueError as exc:
                raise serializers.ValidationError({'offer_code': str(exc)}) from exc
            attrs['offer'] = offer
            attrs['offer_discount'] = discount
            attrs['offer_free_delivery'] = free_delivery

        reject_direct_online_payment(attrs.get('payment_method', 'cash'), self.context)

        return attrs

    def compute_total_amount(self, validated_data) -> Decimal:
        line_items = validated_data['line_items']
        branch = validated_data['branch']
        discount_amount = validated_data.get('offer_discount', Decimal('0'))
        _, _, total_amount, _ = compute_takeaway_totals(
            line_items,
            discount_amount=discount_amount,
            branch=branch,
        )
        return total_amount

    def create(self, validated_data):
        if validated_data.get('existing_order'):
            return validated_data['existing_order']

        user = self.context['request'].user
        branch = validated_data['branch']
        settings_obj = validated_data['settings']
        line_items = validated_data['line_items']
        discount_amount = validated_data.get('offer_discount', Decimal('0'))
        offer = validated_data.get('offer')
        from rb.takeaway_services import discount_pools_from_offer

        rest_disc, plat_disc = discount_pools_from_offer(offer, discount_amount)
        subtotal, tax_amount, total_amount, tax_result = compute_takeaway_totals(
            line_items,
            restaurant_funded_discount=rest_disc,
            platform_funded_discount=plat_disc,
            branch=branch,
        )
        scheduled = validated_data.get('scheduled_pickup_time')
        payment_status = self.context.get('payment_status', Order.PaymentStatus.PENDING)
        initial_status = (
            Order.Status.ACCEPTED if settings_obj.auto_accept else Order.Status.PENDING
        )
        if scheduled:
            estimated_ready = scheduled
        else:
            estimated_ready = default_estimated_ready_at(settings_obj.avg_prep_time_minutes)

        order_number = generate_takeaway_order_number(branch)
        # Allocate invoice outside the order atomic() — same pattern as TKW
        # numbers — so MySQL deadlocks on cold-start invoice sequences can
        # retry without aborting the order insert transaction.
        from rb.tax_engine import allocate_next_invoice_number, indian_financial_year

        invoice_number = allocate_next_invoice_number(branch)
        invoice_fy = indian_financial_year()
        with transaction.atomic():
            # Always create as PENDING so OrderItems exist before any ACCEPTED
            # status signal runs deduct_stock_for_order (empty-lines race).
            from rb.tax_services import apply_tax_result_to_order
            from rb.takeaway_services import apply_line_tax_snapshots

            order = Order.objects.create(
                order_number=order_number,
                user=user,
                restaurant=branch.restaurant,
                branch=branch,
                service_type=Order.ServiceType.TAKEAWAY,
                status=Order.Status.PENDING,
                subtotal=subtotal,
                tax_amount=tax_amount,
                discount_amount=discount_amount,
                offer=offer,
                offer_code=offer.code if offer else '',
                total_amount=total_amount,
                special_instructions=validated_data['special_instructions'],
                idempotency_key=validated_data['idempotency_key'],
                scheduled_pickup_time=scheduled,
                estimated_ready_at=estimated_ready,
                payment_method=validated_data.get('payment_method', 'cash'),
                payment_status=payment_status,
                invoice_number=invoice_number,
                invoice_financial_year=invoice_fy,
                version=0,
            )
            apply_tax_result_to_order(order, tax_result, assign_invoice=False)
            order.save()
            created_items = []
            for item_data in line_items:
                created_items.append(
                    OrderItem.objects.create(
                        order=order,
                        menu_item=item_data['menu_item'],
                        variant=item_data['variant'],
                        menu_item_name=item_data['menu_item_name'],
                        variant_name=item_data['variant_name'],
                        quantity=item_data['quantity'],
                        unit_price=item_data['unit_price'],
                        addons_snapshot=item_data['addons_snapshot'],
                        addons_total=item_data['addons_total'],
                        components_snapshot=item_data.get('components_snapshot'),
                        item_total=item_data['item_total'],
                    )
                )
            apply_line_tax_snapshots(created_items, tax_result)

            if initial_status != Order.Status.PENDING:
                order.status = initial_status
                order.save(update_fields=['status', 'updated_at'])

            log_order_status_change(order, '', initial_status, changed_by=user)
            create_takeaway_order_notifications(order)

            if offer:
                apply_offer_redemption_at_checkout(offer, user, order)

        return order


class TakeawayOrderItemSerializer(serializers.ModelSerializer):
    selected_addons = serializers.SerializerMethodField()
    menu_item_image = serializers.SerializerMethodField()
    is_combo = serializers.SerializerMethodField()
    component_sub_lines = serializers.SerializerMethodField()
    menu_item_name = serializers.SerializerMethodField()
    tax_category_name = serializers.SerializerMethodField()

    class Meta:
        model = OrderItem
        fields = [
            'id',
            'menu_item',
            'variant',
            'menu_item_name',
            'menu_item_image',
            'variant_name',
            'quantity',
            'unit_price',
            'selected_addons',
            'addons_total',
            'components_snapshot',
            'is_combo',
            'component_sub_lines',
            'item_total',
            'special_instructions',
            'kitchen_status',
            'item_status',
            'hsn_sac_code',
            'tax_category_name',
            'taxable_value',
            'undiscounted_taxable_value',
            'line_discount_amount',
            'tax_reducing_discount',
            'discount_funded_by',
            'cgst_percent',
            'sgst_percent',
            'igst_percent',
            'cess_percent',
            'cgst_amount',
            'sgst_amount',
            'igst_amount',
            'cess_amount',
            'tax_amount',
            'tax_liable_entity',
        ]

    def get_tax_category_name(self, obj):
        cat = getattr(obj, 'tax_category', None)
        return cat.name if cat else ''

    def get_menu_item_name(self, obj):
        # Prefer live menu spelling when the FK still exists (fixes typo snapshots on the board).
        if obj.menu_item_id and getattr(obj, 'menu_item', None) and obj.menu_item.name:
            return obj.menu_item.name
        return obj.menu_item_name

    def get_menu_item_image(self, obj):
        if obj.menu_item_id and getattr(obj, 'menu_item', None):
            return build_media_absolute_url(self.context.get('request'), obj.menu_item.image) or ''
        return ''

    def get_selected_addons(self, obj):
        return obj.addons_snapshot or []

    def get_component_sub_lines(self, obj):
        from menu.combo_services import format_components_snapshot_sub_lines

        return format_components_snapshot_sub_lines(obj.components_snapshot)

    def get_is_combo(self, obj):
        return bool(self.get_component_sub_lines(obj))


class OrderStatusLogSerializer(serializers.ModelSerializer):
    class Meta:
        model = OrderStatusLog
        fields = ['old_status', 'new_status', 'changed_at']


class TakeawayOrderSerializer(serializers.ModelSerializer):
    items = TakeawayOrderItemSerializer(many=True, read_only=True)
    status_logs = OrderStatusLogSerializer(many=True, read_only=True)
    customer_name = serializers.SerializerMethodField()
    customer_phone = serializers.SerializerMethodField()
    restaurant_name = serializers.CharField(source='restaurant.name', read_only=True)
    restaurant_logo = serializers.SerializerMethodField()
    branch_name = serializers.CharField(source='branch.name', read_only=True)
    branch_address = serializers.SerializerMethodField()
    estimated_ready_time = serializers.DateTimeField(source='estimated_ready_at', read_only=True)

    kiosk_name = serializers.CharField(source='kiosk.name', read_only=True, allow_null=True)

    delivery_address_label = serializers.SerializerMethodField()
    delivery_address_text = serializers.SerializerMethodField()
    delivery_instructions = serializers.CharField(read_only=True)
    delivery_agent_name = serializers.SerializerMethodField()
    delivery_agent_phone = serializers.SerializerMethodField()
    delivery_agent_vehicle = serializers.SerializerMethodField()
    customer_vehicle_color = serializers.CharField(read_only=True)
    customer_vehicle_nickname = serializers.CharField(read_only=True)
    queue_position = serializers.SerializerMethodField()
    arrived = serializers.SerializerMethodField()
    has_review = serializers.SerializerMethodField()
    review_rating = serializers.SerializerMethodField()

    class Meta:
        model = Order
        fields = [
            'id',
            'order_number',
            'restaurant',
            'restaurant_name',
            'restaurant_logo',
            'branch',
            'branch_name',
            'branch_address',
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
            'invoice_financial_year',
            'restaurant_gstin_snapshot',
            'platform_gstin_snapshot',
            'restaurant_taxable_value',
            'restaurant_cgst_amount',
            'restaurant_sgst_amount',
            'restaurant_igst_amount',
            'restaurant_cess_amount',
            'restaurant_tax_amount',
            'platform_taxable_value',
            'platform_cgst_amount',
            'platform_sgst_amount',
            'platform_igst_amount',
            'platform_cess_amount',
            'platform_tax_amount',
            'packaging_fee',
            'discount_amount',
            'delivery_fee',
            'total_amount',
            'payment_status',
            'payment_method',
            'special_instructions',
            'delivery_instructions',
            'delivery_address_label',
            'delivery_address_text',
            'cancelled_reason',
            'rejection_reason',
            'scheduled_pickup_time',
            'estimated_ready_at',
            'estimated_ready_time',
            'estimated_delivery_minutes',
            'picked_up_at',
            'delivered_at',
            'assigned_at',
            'cancelled_at',
            'version',
            'customer_name',
            'customer_phone',
            'order_source',
            'token_number',
            'table_number',
            'number_of_guests',
            'kiosk_name',
            'delivery_agent_name',
            'delivery_agent_phone',
            'delivery_agent_vehicle',
            'customer_vehicle_type',
            'customer_vehicle_number',
            'customer_vehicle_color',
            'customer_vehicle_nickname',
            'pickup_slot',
            'pickup_minutes',
            'platform_fee',
            'queue_position',
            'arrived',
            'is_split',
            'has_review',
            'review_rating',

            'is_held',
            'held_at',

            'items',
            'status_logs',
            'created_at',
            'updated_at',
        ]

    def get_customer_name(self, obj):
        return resolve_order_customer_name(obj)

    def get_customer_phone(self, obj):
        return resolve_order_customer_phone(obj)

    def get_restaurant_logo(self, obj):
        return build_media_absolute_url(self.context.get('request'), obj.restaurant.logo)

    def get_branch_address(self, obj):
        branch = obj.branch
        if not branch:
            return ''
        parts = [branch.address_line1, branch.city, branch.state, branch.pincode]
        return ', '.join(p for p in parts if p)

    def get_delivery_address_label(self, obj):
        addr = obj.delivery_address
        return addr.get_label_display() if addr else ''

    def get_delivery_address_text(self, obj):
        addr = obj.delivery_address
        if addr:
            return addr.full_address
        if (obj.order_source or Order.OrderSource.APP) == Order.OrderSource.POS:
            from rb.order_customer_utils import _parse_delivery_instruction_field

            return _parse_delivery_instruction_field(obj.delivery_instructions, 'Address:')
        return ''

    def get_delivery_agent_name(self, obj):
        if not obj.delivery_agent_id:
            return ''
        return obj.delivery_agent.full_name or obj.delivery_agent.username

    def get_delivery_agent_phone(self, obj):
        if not obj.delivery_agent_id:
            return ''
        return obj.delivery_agent.phone or ''

    def get_delivery_agent_vehicle(self, obj):
        if not obj.delivery_agent_id:
            return ''
        profile = getattr(obj.delivery_agent, 'delivery_profile', None)
        if not profile:
            return ''
        return profile.vehicle_type or ''

    def get_queue_position(self, obj):
        entry = getattr(obj, 'queue_entry', None)
        return entry.queue_position if entry else None

    def get_arrived(self, obj):
        entry = getattr(obj, 'queue_entry', None)
        return entry.arrived if entry else False

    def _get_order_review(self, obj):
        try:
            return obj.review
        except ObjectDoesNotExist:
            return None

    def get_has_review(self, obj):
        return self._get_order_review(obj) is not None

    def get_review_rating(self, obj):
        review = self._get_order_review(obj)
        return review.rating if review else None


class TakeawayOrderStatusSerializer(serializers.Serializer):
    status = serializers.ChoiceField(
        choices=[
            Order.Status.ACCEPTED,
            Order.Status.CONFIRMED,
            Order.Status.PREPARING,
            Order.Status.READY,
            Order.Status.READY_FOR_PICKUP,
            Order.Status.PICKED_UP,
            Order.Status.COMPLETED,
            Order.Status.REJECTED,
            Order.Status.CANCELLED,
        ]
    )
    version = serializers.IntegerField(min_value=0)
    prep_minutes = serializers.IntegerField(required=False, min_value=1)
    cancelled_reason = serializers.CharField(required=False, allow_blank=True, default='')
    rejection_reason = serializers.CharField(required=False, allow_blank=True, default='')

    def validate(self, attrs):
        new_status = attrs['status']
        if new_status in (Order.Status.ACCEPTED, Order.Status.CONFIRMED):
            prep_minutes = attrs.get('prep_minutes')
            if prep_minutes is None or prep_minutes < 1:
                raise serializers.ValidationError(
                    {'prep_minutes': 'Prep time (minutes) is required when accepting an order.'}
                )
        if new_status == Order.Status.CANCELLED and not attrs.get('cancelled_reason', '').strip():
            raise serializers.ValidationError({'cancelled_reason': 'Cancellation reason is required.'})
        if new_status == Order.Status.REJECTED and not attrs.get('rejection_reason', '').strip():
            raise serializers.ValidationError({'rejection_reason': 'Rejection reason is required.'})
        return attrs


class TakeawaySettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = TakeawaySettings
        fields = [
            'is_enabled',
            'accepts_scheduled',
            'advance_order_hours',
            'min_pickup_gap_minutes',
            'max_active_orders',
            'auto_accept',
            'avg_prep_time_minutes',
            'pickup_instructions',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['created_at', 'updated_at']

    def validate_avg_prep_time_minutes(self, value):
        if value < 5:
            raise serializers.ValidationError('Average prep time must be at least 5 minutes.')
        return value


class OrderTrackSerializer(serializers.ModelSerializer):
    branch_name = serializers.CharField(source='branch.name', read_only=True)
    branch_address = serializers.SerializerMethodField()
    pickup_instructions = serializers.SerializerMethodField()
    preparation_note = serializers.SerializerMethodField()
    estimated_ready_time = serializers.DateTimeField(source='estimated_ready_at', read_only=True)
    estimated_loyalty_points = serializers.SerializerMethodField()
    customer_vehicle_color = serializers.CharField(read_only=True)
    customer_vehicle_nickname = serializers.CharField(read_only=True)
    queue_position = serializers.SerializerMethodField()
    queue_status = serializers.SerializerMethodField()
    orders_ahead = serializers.SerializerMethodField()
    estimated_wait_minutes = serializers.SerializerMethodField()
    arrived = serializers.SerializerMethodField()
    restaurant_name = serializers.CharField(source='restaurant.name', read_only=True)
    restaurant_logo = serializers.SerializerMethodField()
    items = OrderItemSerializer(many=True, read_only=True)
    status_logs = OrderStatusLogSerializer(many=True, read_only=True)
    delivery_address_text = serializers.SerializerMethodField()
    delivery_agent_name = serializers.SerializerMethodField()
    delivery_agent_phone = serializers.SerializerMethodField()
    delivery_agent_vehicle = serializers.SerializerMethodField()
    table_qr_token = serializers.SerializerMethodField()

    class Meta:
        model = Order
        fields = [
            'id',
            'order_number',
            'service_type',
            'status',
            'payment_status',
            'payment_method',
            'subtotal',
            'discount_amount',
            'delivery_fee',
            'packaging_fee',
            'platform_fee',
            'tax_amount',
            'cgst_amount',
            'sgst_amount',
            'igst_amount',
            'cess_amount',
            'is_inter_state_tax',
            'invoice_number',
            'restaurant_gstin_snapshot',
            'platform_gstin_snapshot',
            'restaurant_cgst_amount',
            'restaurant_sgst_amount',
            'restaurant_igst_amount',
            'restaurant_tax_amount',
            'platform_cgst_amount',
            'platform_sgst_amount',
            'platform_igst_amount',
            'platform_tax_amount',
            'total_amount',
            'delivery_instructions',
            'estimated_delivery_minutes',
            'estimated_ready_time',
            'scheduled_pickup_time',
            'pickup_slot',
            'pickup_minutes',
            'customer_vehicle_type',
            'customer_vehicle_number',
            'customer_vehicle_color',
            'customer_vehicle_nickname',
            'queue_position',
            'queue_status',
            'orders_ahead',
            'estimated_wait_minutes',
            'arrived',
            'pickup_instructions',
            'preparation_note',
            'restaurant_name',
            'restaurant_logo',
            'delivery_address_text',
            'delivery_agent_name',
            'delivery_agent_phone',
            'delivery_agent_vehicle',
            'items',
            'status_logs',
            'estimated_loyalty_points',
            'branch_name',
            'branch_address',
            'table_number',
            'table_qr_token',
            'rejection_reason',
            'cancelled_reason',
            'created_at',
            'updated_at',
        ]

    def get_table_qr_token(self, obj):
        if obj.service_type != Order.ServiceType.DINE_IN:
            return None
        table_number = (obj.table_number or '').strip()
        if not table_number:
            return None
        from rb.models import Table

        table = (
            Table.objects.filter(
                branch_id=obj.branch_id,
                table_number=table_number,
                is_active=True,
            )
            .only('qr_token')
            .first()
        )
        return str(table.qr_token) if table and table.qr_token else None

    def get_delivery_address_text(self, obj):
        addr = obj.delivery_address
        return addr.full_address if addr else ''

    def get_estimated_loyalty_points(self, obj):
        if not obj.user_id:
            return 0
        from rb.loyalty_services import estimate_points_for_order

        return estimate_points_for_order(obj, obj.user)

    def get_restaurant_logo(self, obj):
        return build_media_absolute_url(self.context.get('request'), obj.restaurant.logo)

    def get_delivery_agent_name(self, obj):
        if not obj.delivery_agent_id:
            return ''
        return obj.delivery_agent.full_name or obj.delivery_agent.username

    def get_delivery_agent_phone(self, obj):
        if not obj.delivery_agent_id:
            return ''
        return obj.delivery_agent.phone or ''

    def get_delivery_agent_vehicle(self, obj):
        if not obj.delivery_agent_id:
            return ''
        profile = getattr(obj.delivery_agent, 'delivery_profile', None)
        if not profile:
            return ''
        return profile.vehicle_type or ''

    def get_branch_address(self, obj):
        branch = obj.branch
        parts = [branch.address_line1, branch.city, branch.pincode]
        return ', '.join(p for p in parts if p)

    def get_pickup_instructions(self, obj):
        if obj.service_type == Order.ServiceType.DINE_IN:
            return ''
        if obj.service_type == Order.ServiceType.DRIVE_THROUGH:
            from rb.drive_through_services import get_drive_through_settings

            settings_obj = get_drive_through_settings(obj.branch)
            return settings_obj.preparation_note or ''
        settings_obj = get_takeaway_settings(obj.branch)
        return settings_obj.pickup_instructions or ''

    def get_preparation_note(self, obj):
        if obj.service_type != Order.ServiceType.DRIVE_THROUGH:
            return ''
        from rb.drive_through_services import get_drive_through_settings

        settings_obj = get_drive_through_settings(obj.branch)
        return settings_obj.preparation_note or ''

    def get_queue_position(self, obj):
        entry = getattr(obj, 'queue_entry', None)
        return entry.queue_position if entry else None

    def get_queue_status(self, obj):
        entry = getattr(obj, 'queue_entry', None)
        return entry.status if entry else None

    def get_arrived(self, obj):
        entry = getattr(obj, 'queue_entry', None)
        return entry.arrived if entry else False

    def get_orders_ahead(self, obj):
        entry = getattr(obj, 'queue_entry', None)
        if not entry:
            return 0
        from rb.order_models import DriveThroughQueue

        return (
            DriveThroughQueue.objects.filter(
                branch=obj.branch,
                queue_position__lt=entry.queue_position,
            )
            .exclude(status=DriveThroughQueue.Status.COLLECTED)
            .count()
        )

    def get_estimated_wait_minutes(self, obj):
        from rb.drive_through_services import get_drive_through_settings, _avg_prep_minutes

        ahead = self.get_orders_ahead(obj)
        settings_obj = get_drive_through_settings(obj.branch)
        return ahead * _avg_prep_minutes(settings_obj)


class TakeawayOrderCancelSerializer(serializers.Serializer):
    cancelled_reason = serializers.CharField()

    def validate_cancelled_reason(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError('Cancellation reason is required.')
        return cleaned
