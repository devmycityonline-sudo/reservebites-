from decimal import Decimal
from types import SimpleNamespace

from django.db import transaction
from rest_framework import serializers

from rb.checkout_payment_constants import reject_direct_online_payment
from rb.drive_through_services import (
    build_asap_label,
    compute_drive_through_totals,
    create_queue_entry,
    get_drive_through_settings,
    normalize_pickup_slots,
    notify_drive_through_new_order,
    pickup_time_for_minutes,
    validate_pickup_selection,
)
from rb.models import Branch
from rb.offer_services import apply_offer_redemption_at_checkout, resolve_offer_for_order
from rb.order_models import CustomerVehicle, DriveThroughSettings, Order, OrderItem
from rb.takeaway_serializers import TakeawayOrderItemInputSerializer, TakeawayOrderSerializer
from rb.takeaway_services import (
    compute_takeaway_line_item,
    create_takeaway_order_notifications,
    find_existing_idempotent_order,
    generate_takeaway_order_number,
    log_order_status_change,
    resolve_variant,
    sanitize_special_instructions,
    validate_menu_item_for_branch,
)


class PickupTimeSlotSerializer(serializers.Serializer):
    label = serializers.CharField(max_length=50)
    minutes = serializers.IntegerField(min_value=1)


class DriveThroughSettingsSerializer(serializers.ModelSerializer):
    pickup_time_slots = PickupTimeSlotSerializer(many=True, required=False)

    class Meta:
        model = DriveThroughSettings
        fields = [
            'is_enabled',
            'allow_asap',
            'asap_prep_minutes',
            'pickup_time_slots',
            'min_pickup_minutes',
            'max_pickup_minutes',
            'lane_fee',
            'platform_fee',
            'operating_hours',
            'preparation_note',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['created_at', 'updated_at']

    def validate_pickup_time_slots(self, value):
        return normalize_pickup_slots(value)

    def validate(self, attrs):
        min_pickup = attrs.get(
            'min_pickup_minutes',
            getattr(self.instance, 'min_pickup_minutes', 10),
        )
        max_pickup = attrs.get(
            'max_pickup_minutes',
            getattr(self.instance, 'max_pickup_minutes', 60),
        )
        if min_pickup > max_pickup:
            raise serializers.ValidationError(
                {'max_pickup_minutes': 'Must be greater than or equal to min pickup minutes.'}
            )

        asap_minutes = attrs.get(
            'asap_prep_minutes',
            getattr(self.instance, 'asap_prep_minutes', 10),
        )
        if asap_minutes < min_pickup or asap_minutes > max_pickup:
            raise serializers.ValidationError(
                {'asap_prep_minutes': 'Must be within min and max pickup minutes.'}
            )

        allow_asap = attrs.get(
            'allow_asap',
            getattr(self.instance, 'allow_asap', True),
        )
        slots = attrs.get('pickup_time_slots')
        if slots is None and self.instance is not None:
            slots = normalize_pickup_slots(self.instance.pickup_time_slots)
        elif slots is None:
            slots = []
        else:
            slots = normalize_pickup_slots(slots)

        if not allow_asap and not slots:
            raise serializers.ValidationError(
                'Enable ASAP pickup or add at least one custom time slot.'
            )

        for slot in slots:
            if slot['minutes'] < min_pickup or slot['minutes'] > max_pickup:
                raise serializers.ValidationError(
                    {
                        'pickup_time_slots': (
                            f"Slot '{slot['label']}' must be between "
                            f'{min_pickup} and {max_pickup} minutes.'
                        )
                    }
                )
        return attrs


class PublicDriveThroughOptionsSerializer(serializers.Serializer):
    is_enabled = serializers.BooleanField()
    allow_asap = serializers.BooleanField()
    asap_label = serializers.CharField()
    asap_prep_minutes = serializers.IntegerField()
    pickup_slots = PickupTimeSlotSerializer(many=True)
    lane_fee = serializers.DecimalField(max_digits=6, decimal_places=2)
    platform_fee = serializers.DecimalField(max_digits=6, decimal_places=2)
    preparation_note = serializers.CharField()
    min_pickup_minutes = serializers.IntegerField()
    max_pickup_minutes = serializers.IntegerField()

    @staticmethod
    def from_settings(settings_obj):
        return {
            'is_enabled': settings_obj.is_enabled,
            'allow_asap': settings_obj.allow_asap,
            'asap_label': build_asap_label(settings_obj),
            'asap_prep_minutes': settings_obj.asap_prep_minutes,
            'pickup_slots': normalize_pickup_slots(settings_obj.pickup_time_slots),
            'lane_fee': settings_obj.lane_fee,
            'platform_fee': settings_obj.platform_fee,
            'preparation_note': settings_obj.preparation_note,
            'min_pickup_minutes': settings_obj.min_pickup_minutes,
            'max_pickup_minutes': settings_obj.max_pickup_minutes,
        }


class DriveThroughOrderCreateSerializer(serializers.Serializer):
    branch_id = serializers.IntegerField()
    items = TakeawayOrderItemInputSerializer(many=True)
    idempotency_key = serializers.CharField(max_length=64)
    pickup_slot = serializers.CharField(max_length=50)
    pickup_minutes = serializers.IntegerField(min_value=1)
    vehicle_type = serializers.CharField(max_length=30, required=False, allow_blank=True, default='')
    vehicle_number = serializers.CharField(max_length=30, required=False, allow_blank=True, default='')
    vehicle_color = serializers.CharField(max_length=30, required=False, allow_blank=True, default='')
    vehicle_nickname = serializers.CharField(max_length=50, required=False, allow_blank=True, default='')
    customer_vehicle_id = serializers.IntegerField(required=False, allow_null=True)
    save_to_profile = serializers.BooleanField(required=False, default=False)
    payment_method = serializers.ChoiceField(
        choices=['cash', 'card', 'upi', 'online'],
        default='cash',
        required=False,
    )
    special_instructions = serializers.CharField(required=False, allow_blank=True, default='')
    offer_code = serializers.CharField(required=False, allow_blank=True, default='')

    def validate_items(self, value):
        if not value:
            raise serializers.ValidationError('At least one item is required.')
        return value

    def validate(self, attrs):
        user = self.context['request'].user
        existing = find_existing_idempotent_order(user, attrs.get('idempotency_key'))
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

        from rb.ordering_availability import assert_branch_accepting_customer_orders

        assert_branch_accepting_customer_orders(branch, field='branch_id')

        from rb.saas_billing_guards import validate_branch_live_ops_for_customer_order

        validate_branch_live_ops_for_customer_order(branch)

        settings_obj = get_drive_through_settings(branch)
        if not settings_obj.is_enabled:
            raise serializers.ValidationError(
                {'branch_id': 'Drive-through is not available at this branch.'}
            )

        slot_error = validate_pickup_selection(
            settings_obj,
            attrs['pickup_slot'],
            attrs['pickup_minutes'],
        )
        if slot_error:
            raise serializers.ValidationError({'pickup_slot': slot_error})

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

        attrs['branch'] = branch
        attrs['settings'] = settings_obj
        attrs['line_items'] = line_items
        attrs['special_instructions'] = sanitize_special_instructions(
            attrs.get('special_instructions', '')
        )

        vehicle_id = attrs.get('customer_vehicle_id')
        if vehicle_id:
            vehicle = CustomerVehicle.objects.filter(pk=vehicle_id, user=user).first()
            if not vehicle:
                raise serializers.ValidationError({'customer_vehicle_id': 'Saved vehicle not found.'})
            attrs['vehicle_type'] = vehicle.vehicle_type
            attrs['vehicle_number'] = vehicle.vehicle_number
            attrs['vehicle_color'] = vehicle.color
            attrs['vehicle_nickname'] = vehicle.nickname

        subtotal, _, lane_fee, _, _, _ = compute_drive_through_totals(
            line_items, settings_obj, branch=branch
        )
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
                    delivery_fee=lane_fee,
                    line_items=line_items,
                    service_type='drive_through',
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
        settings_obj = validated_data['settings']
        line_items = validated_data['line_items']
        branch = validated_data['branch']
        discount_amount = validated_data.get('offer_discount', Decimal('0'))
        offer = validated_data.get('offer')
        from rb.takeaway_services import discount_pools_from_offer

        rest_disc, plat_disc = discount_pools_from_offer(offer, discount_amount)
        lane_fee = Decimal('0') if validated_data.get('offer_free_delivery') else None
        kwargs = {
            'branch': branch,
            'restaurant_funded_discount': rest_disc,
            'platform_funded_discount': plat_disc,
        }
        # Temporary zero lane fee for free-delivery offers: patch settings copy via override
        if lane_fee is not None and lane_fee == 0:
            settings_for_tax = SimpleNamespace(
                lane_fee=Decimal('0'),
                platform_fee=settings_obj.platform_fee,
                branch=branch,
            )
        else:
            settings_for_tax = settings_obj
        _, _, _, _, total_amount, _ = compute_drive_through_totals(
            line_items, settings_for_tax, **kwargs
        )
        return total_amount

    def create(self, validated_data):
        if validated_data.get('existing_order'):
            return validated_data['existing_order']

        user = self.context['request'].user
        branch = validated_data['branch']
        settings_obj = validated_data['settings']
        line_items = validated_data['line_items']
        pickup_minutes = validated_data['pickup_minutes']
        discount_amount = validated_data.get('offer_discount', Decimal('0'))

        offer = validated_data.get('offer')
        from rb.takeaway_services import discount_pools_from_offer

        rest_disc, plat_disc = discount_pools_from_offer(offer, discount_amount)

        settings_for_tax = SimpleNamespace(
            lane_fee=(
                Decimal('0')
                if validated_data.get('offer_free_delivery')
                else settings_obj.lane_fee
            ),
            platform_fee=settings_obj.platform_fee,
            branch=branch,
        )

        subtotal, tax_amount, lane_fee, platform_fee, total_amount, tax_result = (
            compute_drive_through_totals(
                line_items,
                settings_for_tax,
                branch=branch,
                restaurant_funded_discount=rest_disc,
                platform_funded_discount=plat_disc,
            )
        )
        ready_at = pickup_time_for_minutes(pickup_minutes)
        payment_status = self.context.get('payment_status', Order.PaymentStatus.PENDING)
        initial_status = Order.Status.PENDING

        order_number = generate_takeaway_order_number(branch)
        # Allocate invoice outside the order atomic() — same pattern as takeaway /
        # TKW numbers — so MySQL deadlocks on cold-start invoice sequences can
        # retry without aborting the order insert transaction.
        from rb.tax_engine import allocate_next_invoice_number, indian_financial_year

        invoice_number = allocate_next_invoice_number(branch)
        invoice_fy = indian_financial_year()
        with transaction.atomic():
            from rb.tax_services import apply_tax_result_to_order
            from rb.takeaway_services import apply_line_tax_snapshots

            order = Order.objects.create(
                order_number=order_number,
                user=user,
                restaurant=branch.restaurant,
                branch=branch,
                service_type=Order.ServiceType.DRIVE_THROUGH,
                status=initial_status,
                subtotal=subtotal,
                tax_amount=tax_amount,
                discount_amount=discount_amount,
                offer=offer,
                offer_code=offer.code if offer else '',
                delivery_fee=lane_fee,
                platform_fee=platform_fee,
                total_amount=total_amount,
                special_instructions=validated_data['special_instructions'],
                idempotency_key=validated_data['idempotency_key'],
                scheduled_pickup_time=ready_at,
                estimated_ready_at=None,
                pickup_slot=validated_data['pickup_slot'],
                pickup_minutes=pickup_minutes,
                customer_vehicle_type=validated_data.get('vehicle_type', '').strip(),
                customer_vehicle_number=validated_data.get('vehicle_number', '').strip().upper(),
                customer_vehicle_color=validated_data.get('vehicle_color', '').strip(),
                customer_vehicle_nickname=validated_data.get('vehicle_nickname', '').strip(),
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

            log_order_status_change(order, '', initial_status, changed_by=user)
            create_queue_entry(order, settings_obj)
            notify_drive_through_new_order(order)
            create_takeaway_order_notifications(order)

            if offer:
                apply_offer_redemption_at_checkout(offer, user, order)

            if validated_data.get('save_to_profile') and validated_data.get('vehicle_number'):
                CustomerVehicle.objects.filter(user=user).update(is_default=False)
                CustomerVehicle.objects.create(
                    user=user,
                    vehicle_type=validated_data.get('vehicle_type', '').strip().lower() or 'sedan',
                    vehicle_number=validated_data.get('vehicle_number', '').strip().upper(),
                    color=validated_data.get('vehicle_color', '').strip(),
                    nickname=validated_data.get('vehicle_nickname', '').strip(),
                    is_default=True,
                )

        return order


class DriveThroughOrderSerializer(TakeawayOrderSerializer):
    class Meta(TakeawayOrderSerializer.Meta):
        fields = TakeawayOrderSerializer.Meta.fields + [
            'pickup_slot',
            'pickup_minutes',
            'customer_vehicle_type',
            'customer_vehicle_number',
            'customer_vehicle_color',
            'customer_vehicle_nickname',
            'platform_fee',
        ]


class DriveThroughQueueOrderSerializer(TakeawayOrderSerializer):
    queue_position = serializers.SerializerMethodField()
    queue_status = serializers.SerializerMethodField()
    arrived = serializers.SerializerMethodField()
    arrived_at = serializers.SerializerMethodField()

    class Meta(TakeawayOrderSerializer.Meta):
        fields = TakeawayOrderSerializer.Meta.fields + [
            'pickup_slot',
            'pickup_minutes',
            'customer_vehicle_type',
            'customer_vehicle_number',
            'customer_vehicle_color',
            'customer_vehicle_nickname',
            'platform_fee',
            'queue_position',
            'queue_status',
            'arrived',
            'arrived_at',
        ]

    def _queue_entry(self, obj):
        return getattr(obj, 'queue_entry', None)

    def get_queue_position(self, obj):
        entry = self._queue_entry(obj)
        return entry.queue_position if entry else None

    def get_queue_status(self, obj):
        entry = self._queue_entry(obj)
        return entry.status if entry else None

    def get_arrived(self, obj):
        entry = self._queue_entry(obj)
        return entry.arrived if entry else False

    def get_arrived_at(self, obj):
        entry = self._queue_entry(obj)
        return entry.arrived_at if entry else None
