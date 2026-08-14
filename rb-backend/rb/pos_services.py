from decimal import Decimal

from django.db import models, transaction
from django.utils import timezone

from rb.models import Branch, RestaurantStaff, Table, User
from rb.order_models import Order, OrderItem
from rb.order_totals_services import compute_pos_order_totals_from_line_items
from rb.takeaway_services import (
    compute_takeaway_line_item,
    default_estimated_ready_at,
    find_existing_idempotent_order,
    generate_takeaway_order_number,
    log_order_status_change,
    resolve_variant,
    sanitize_special_instructions,
    validate_menu_item_for_branch,
)


def _pos_session_id_from_request(request) -> str:
    header_id = (request.headers.get('X-Device-Session-Id') or '').strip()
    if header_id:
        return header_id
    token = getattr(request, 'auth', None)
    if token is None:
        return ''
    jti = token.get('jti') if hasattr(token, 'get') else getattr(token, 'jti', None)
    return str(jti) if jti else ''


def _ensure_pos_device_slot(branch: Branch, session_id: str, user) -> None:
    if not session_id:
        return
    from rb.saas_device_entitlements import (
        get_branch_device_total,
        session_metadata_for_user,
        try_acquire_device_session,
    )

    allowed = get_branch_device_total(branch, 'pos')
    ok, err = try_acquire_device_session(
        branch.id,
        'pos',
        session_id,
        allowed,
        metadata=session_metadata_for_user(
            user,
            role='owner' if user.role == User.Role.RESTAURANT_OWNER else 'staff',
        ),
    )
    if not ok:
        raise PermissionError(err or 'POS is at capacity for this branch.')


def assert_pos_branch_access(user, branch: Branch, request=None):
    restaurant = branch.restaurant
    from rb.saas_billing_guards import LIVE_OPS_DENIED_MESSAGE
    from rb.saas_billing_services import restaurant_saas_live_ops_allowed

    if not restaurant_saas_live_ops_allowed(restaurant):
        raise PermissionError(LIVE_OPS_DENIED_MESSAGE)
    if user.role == User.Role.RESTAURANT_OWNER and restaurant.owner_id == user.id:
        if request is not None:
            _ensure_pos_device_slot(branch, _pos_session_id_from_request(request), user)
        return
    if user.role not in (User.Role.RESTAURANT_STAFF, User.Role.KITCHEN_STAFF):
        raise PermissionError('POS access requires staff or owner role.')
    staff = (
        RestaurantStaff.objects.filter(
            user=user,
            restaurant_id=restaurant.id,
            is_active=True,
        )
        .filter(models.Q(branch_id=branch.id) | models.Q(branch__isnull=True))
        .first()
    )
    if staff is None or not staff.get_permissions().get('pos'):
        raise PermissionError('You do not have POS permission for this branch.')


def build_pos_line_items(branch_id, items_data):
    from menu.combo_services import is_combo_item

    line_items = []
    unavailable = []

    for row in items_data:
        menu_item, err = validate_menu_item_for_branch(branch_id, row['menu_item_id'])
        if err:
            if menu_item is None:
                raise ValueError(err)
            unavailable.append({'menu_item_id': row['menu_item_id'], 'message': err})
            continue

        variant_id = row.get('variant_id')
        if is_combo_item(menu_item):
            if variant_id:
                raise ValueError(f'Combo item {menu_item.name} does not support variants.')
            try:
                line = compute_takeaway_line_item(
                    menu_item,
                    None,
                    [],
                    row['quantity'],
                )
            except ValueError as exc:
                raise ValueError(str(exc)) from exc
        else:
            if not variant_id and menu_item.variants.filter(is_active=True).exists():
                default_variant = (
                    menu_item.variants.filter(is_active=True, is_default=True).first()
                    or menu_item.variants.filter(is_active=True).first()
                )
                variant_id = default_variant.id if default_variant else None

            variant, verr = resolve_variant(menu_item, variant_id)
            if verr:
                raise ValueError(verr)

            try:
                line = compute_takeaway_line_item(
                    menu_item,
                    variant,
                    row.get('addon_ids') or [],
                    row['quantity'],
                )
            except ValueError as exc:
                raise ValueError(str(exc)) from exc
        line['special_instructions'] = sanitize_special_instructions(
            row.get('special_instructions', '')
        )
        line_items.append(line)

    if unavailable:
        raise ValueError({'unavailable_items': unavailable})
    if not line_items:
        raise ValueError('At least one valid menu item is required.')

    return line_items


def _resolve_table(branch, table_id=None, table_number=''):
    if table_id:
        return Table.objects.filter(pk=table_id, branch=branch, is_active=True).first()
    if table_number:
        return Table.objects.filter(
            branch=branch,
            table_number=table_number,
            is_active=True,
        ).first()
    return None


def notify_pos_order_created(order: Order):
    if order.service_type == Order.ServiceType.DINE_IN:
        from rb.kiosk_services import create_kiosk_order_notifications

        create_kiosk_order_notifications(order)
    elif order.service_type == Order.ServiceType.DRIVE_THROUGH:
        from rb.drive_through_services import notify_drive_through_new_order
        from rb.takeaway_services import create_takeaway_order_notifications

        notify_drive_through_new_order(order)
        create_takeaway_order_notifications(order)
    else:
        from rb.takeaway_services import create_takeaway_order_notifications

        create_takeaway_order_notifications(order)


def create_pos_order(
    *,
    user,
    branch: Branch,
    service_type: str,
    line_items,
    idempotency_key: str,
    table_id=None,
    table_number='',
    guest_count=1,
    special_instructions='',
    payment_method='cash',
    customer_name='',
    customer_phone='',
    delivery_address_text='',
    vehicle_number='',
    vehicle_type='sedan',
    vehicle_color='',
    pickup_slot='asap',
    pickup_minutes=None,
    hold_on_create=False,
    offer=None,
    offer_discount=None,
    offer_free_delivery=False,
):
    from rb.offer_services import apply_offer_redemption_at_checkout

    existing = find_existing_idempotent_order(user, idempotency_key)
    if existing:
        return existing

    offer_discount_amount = Decimal(str(offer_discount or 0))
    if offer_discount_amount < 0:
        offer_discount_amount = Decimal('0')

    from rb.takeaway_services import discount_pools_from_offer

    rest_disc, plat_disc = discount_pools_from_offer(offer, offer_discount_amount)

    delivery_fee = Decimal('0')
    platform_fee = Decimal('0')
    lane_fee = Decimal('0')
    service_charge_amount = Decimal('0')
    estimated_ready = default_estimated_ready_at(20)
    scheduled_pickup = None
    resolved_pickup_slot = ''
    resolved_pickup_minutes = None
    delivery_instructions = ''
    resolved_vehicle_number = ''
    resolved_vehicle_type = ''
    resolved_vehicle_color = ''

    if service_type == Order.ServiceType.DRIVE_THROUGH:
        from types import SimpleNamespace

        from rb.drive_through_services import (
            compute_drive_through_totals,
            get_drive_through_settings,
            pickup_time_for_minutes,
        )

        settings_obj = get_drive_through_settings(branch)
        if not settings_obj.is_enabled:
            raise ValueError('Drive-through is not enabled for this branch.')

        settings_for_tax = SimpleNamespace(
            lane_fee=Decimal('0') if offer_free_delivery else settings_obj.lane_fee,
            platform_fee=settings_obj.platform_fee,
            branch=branch,
        )

        subtotal, tax_amount, lane_fee, platform_fee, total_amount, _tax_result = (
            compute_drive_through_totals(
                line_items,
                settings_for_tax,
                branch=branch,
                restaurant_funded_discount=rest_disc,
                platform_funded_discount=plat_disc,
            )
        )
        delivery_fee = lane_fee
        resolved_pickup_slot = (pickup_slot or 'asap').strip() or 'asap'
        resolved_pickup_minutes = pickup_minutes or settings_obj.asap_prep_minutes
        scheduled_pickup = pickup_time_for_minutes(resolved_pickup_minutes)
        estimated_ready = None
        resolved_vehicle_number = vehicle_number.strip().upper()
        resolved_vehicle_type = (vehicle_type or 'sedan').strip().lower()
        resolved_vehicle_color = vehicle_color.strip()
    elif service_type == Order.ServiceType.DELIVERY:
        from rb.branch_settings_services import get_branch_delivery_fee

        delivery_fee = get_branch_delivery_fee(branch)
        if offer_free_delivery:
            delivery_fee = Decimal('0')
        totals = compute_pos_order_totals_from_line_items(
            branch,
            line_items,
            restaurant_funded_discount=rest_disc,
            platform_funded_discount=plat_disc,
            delivery_fee=delivery_fee,
        )
        subtotal = totals.subtotal
        tax_amount = totals.gst_amount
        total_amount = totals.total
        service_charge_amount = totals.service_charge_amount
        estimated_ready = default_estimated_ready_at(35)
        delivery_instructions = '\n'.join(
            [
                f'Customer: {(customer_name or "").strip()}',
                f'Phone: {(customer_phone or "").strip()}',
                f'Address: {(delivery_address_text or "").strip()}',
            ]
        ).strip()
    else:
        totals = compute_pos_order_totals_from_line_items(
            branch,
            line_items,
            restaurant_funded_discount=rest_disc,
            platform_funded_discount=plat_disc,
        )
        subtotal = totals.subtotal
        tax_amount = totals.gst_amount
        total_amount = totals.total
        service_charge_amount = totals.service_charge_amount

    table = _resolve_table(branch, table_id=table_id, table_number=table_number)
    resolved_table_number = table.table_number if table else (table_number or '').strip()

    if service_type == Order.ServiceType.DINE_IN and not resolved_table_number:
        raise ValueError('Table is required for dine-in POS orders.')

    initial_status = Order.Status.PENDING

    token_number = None
    if service_type == Order.ServiceType.TAKEAWAY:
        from rb.takeaway_services import allocate_takeaway_token_number

        token_number = allocate_takeaway_token_number(branch)

    order_number = generate_takeaway_order_number(branch)
    # Allocate invoice outside the order atomic() — same pattern as takeaway /
    # drive-through — so MySQL deadlocks on cold-start invoice sequences can
    # retry without aborting the order insert transaction.
    from rb.tax_engine import allocate_next_invoice_number, indian_financial_year

    invoice_number = allocate_next_invoice_number(branch)
    invoice_fy = indian_financial_year()
    with transaction.atomic():
        order = Order.objects.create(
            order_number=order_number,
            user=user,
            restaurant=branch.restaurant,
            branch=branch,
            service_type=service_type,
            status=initial_status,
            subtotal=subtotal,
            tax_amount=tax_amount,
            discount_amount=offer_discount_amount,
            delivery_fee=delivery_fee,
            platform_fee=platform_fee,
            total_amount=total_amount,
            offer=offer,
            offer_code=offer.code if offer else '',
            special_instructions=sanitize_special_instructions(special_instructions),
            delivery_instructions=delivery_instructions,
            estimated_delivery_minutes=35 if service_type == Order.ServiceType.DELIVERY else None,
            idempotency_key=idempotency_key,
            estimated_ready_at=estimated_ready,
            scheduled_pickup_time=scheduled_pickup,
            pickup_slot=resolved_pickup_slot,
            pickup_minutes=resolved_pickup_minutes,
            customer_vehicle_type=resolved_vehicle_type,
            customer_vehicle_number=resolved_vehicle_number,
            customer_vehicle_color=resolved_vehicle_color,
            payment_method=payment_method,
            payment_status=Order.PaymentStatus.PENDING,
            order_source=Order.OrderSource.POS,
            table_number=resolved_table_number,
            number_of_guests=max(int(guest_count or 1), 1),
            token_number=token_number,
            invoice_number=invoice_number,
            invoice_financial_year=invoice_fy,
            version=0,
            is_held=bool(hold_on_create),
            held_at=timezone.now() if hold_on_create else None,
            held_by=user if hold_on_create else None,
        )
        for item_data in line_items:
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
                special_instructions=item_data.get('special_instructions', ''),
            )

        # Fresh shared GST engine snapshot (all POS service types)
        from rb.tax_services import compute_and_apply_order_tax
        from rb.takeaway_services import apply_line_tax_snapshots

        created_items = list(order.items.select_related('menu_item', 'variant').all())
        line_dicts = [
            {
                'menu_item': i.menu_item,
                'variant': i.variant,
                'menu_item_name': i.menu_item_name,
                'item_total': i.item_total,
                'quantity': i.quantity,
            }
            for i in created_items
        ]
        tax_result = compute_and_apply_order_tax(
            order=order,
            line_dicts=line_dicts,
            restaurant_funded_discount=rest_disc,
            platform_funded_discount=plat_disc,
            delivery_fee=delivery_fee,
            packaging_fee=Decimal('0'),
            platform_fee=platform_fee,
            service_charge_amount=service_charge_amount,
            assign_invoice=False,
        )
        order.save()
        apply_line_tax_snapshots(created_items, tax_result)

        log_order_status_change(order, '', initial_status, changed_by=user)

        if table and service_type == Order.ServiceType.DINE_IN and not hold_on_create:
            table.status = Table.Status.OCCUPIED
            table.guest_count = max(int(guest_count or 1), 1)
            table.version += 1
            table.save(update_fields=['status', 'guest_count', 'version', 'updated_at'])

        if service_type == Order.ServiceType.DRIVE_THROUGH and not hold_on_create:
            from rb.drive_through_services import create_queue_entry, get_drive_through_settings

            create_queue_entry(order, get_drive_through_settings(branch))

        if offer:
            redemption_phone = (customer_phone or '').strip()
            apply_offer_redemption_at_checkout(
                offer,
                user,
                order,
                customer_phone=redemption_phone or None,
            )

    return order


def _assert_order_holdable(order: Order):
    if order.order_source != Order.OrderSource.POS:
        raise ValueError('Only POS orders can be held.')
    if order.is_held:
        raise ValueError('Order is already held.')
    if order.payment_status == Order.PaymentStatus.PAID:
        raise ValueError('Cannot hold a paid order.')
    if order.status in {Order.Status.CANCELLED, Order.Status.COMPLETED}:
        raise ValueError('Cannot hold a closed order.')
    from rb.order_models import Bill

    bill = Bill.objects.filter(order_id=order.pk).exclude(
        status__in={Bill.Status.VOIDED, Bill.Status.CANCELLED},
    ).first()
    if bill:
        raise ValueError('Cannot hold an order after a bill has been generated.')


def _release_dine_in_table(order: Order):
    """Free the table only when no other active unpaid dine-in POS order remains."""
    if order.service_type != Order.ServiceType.DINE_IN or not order.table_number:
        return
    if _table_has_active_pos_order(
        order.branch_id,
        order.table_number,
        exclude_order_id=order.pk,
    ):
        return
    Table.objects.filter(
        branch_id=order.branch_id,
        table_number=order.table_number,
        is_active=True,
    ).exclude(status__in={Table.Status.INACTIVE, Table.Status.CLEANING}).update(
        status=Table.Status.AVAILABLE,
        guest_count=0,
    )


def sync_branch_table_statuses_from_pos_orders(branch: Branch) -> int:
    """
    Heal Table.status drift vs active unpaid dine-in POS orders.

    Source of truth for floor occupancy is those orders; persisted table.status
    must match so the tables API and POS UI stay consistent.
    """
    active_table_numbers = set(
        Order.objects.filter(
            branch_id=branch.id,
            service_type=Order.ServiceType.DINE_IN,
            order_source=Order.OrderSource.POS,
            is_held=False,
        )
        .exclude(status__in={Order.Status.CANCELLED, Order.Status.COMPLETED})
        .exclude(payment_status=Order.PaymentStatus.PAID)
        .exclude(table_number='')
        .exclude(table_number__isnull=True)
        .values_list('table_number', flat=True)
        .distinct()
    )

    updated = 0
    tables = list(
        Table.objects.filter(branch_id=branch.id, is_active=True).exclude(
            status=Table.Status.INACTIVE,
        )
    )
    for table in tables:
        has_active = table.table_number in active_table_numbers
        if has_active:
            if table.status in {
                Table.Status.AVAILABLE,
                Table.Status.RESERVED,
                Table.Status.CLEANING,
            }:
                table.status = Table.Status.OCCUPIED
                table.version += 1
                table.save(update_fields=['status', 'version', 'updated_at'])
                updated += 1
            continue
        if table.status == Table.Status.OCCUPIED:
            table.status = Table.Status.AVAILABLE
            table.guest_count = 0
            table.version += 1
            table.save(update_fields=['status', 'guest_count', 'version', 'updated_at'])
            updated += 1
    return updated


def active_pos_orders_by_table_number(branch: Branch) -> dict[str, Order]:
    """Latest unpaid active dine-in POS order per table_number (real DB rows)."""
    orders = (
        Order.objects.filter(
            branch_id=branch.id,
            service_type=Order.ServiceType.DINE_IN,
            order_source=Order.OrderSource.POS,
            is_held=False,
        )
        .exclude(status__in={Order.Status.CANCELLED, Order.Status.COMPLETED})
        .exclude(payment_status=Order.PaymentStatus.PAID)
        .exclude(table_number='')
        .exclude(table_number__isnull=True)
        .order_by('table_number', '-created_at', '-id')
    )
    by_table: dict[str, Order] = {}
    for order in orders:
        if order.table_number not in by_table:
            by_table[order.table_number] = order
    return by_table


def table_display_status_from_db(table: Table, active_order: Order | None) -> str:
    """POS floor label derived only from persisted table + order rows."""
    if not table.is_active or table.status == Table.Status.INACTIVE:
        return 'inactive'
    if table.status == Table.Status.CLEANING:
        return 'cleaning'
    if table.status == Table.Status.OCCUPIED and active_order is not None:
        if active_order.status in {Order.Status.READY, Order.Status.READY_FOR_PICKUP}:
            return 'billing'
        return 'occupied'
    if table.status == Table.Status.OCCUPIED:
        return 'occupied'
    if table.status == Table.Status.RESERVED:
        return 'reserved'
    return 'available'


def serialize_table_active_order(order: Order) -> dict:
    created = order.created_at.isoformat() if order.created_at else None
    return {
        'id': order.id,
        'order_number': order.order_number,
        'status': order.status,
        'payment_status': order.payment_status,
        'total_amount': str(order.total_amount),
        'created_at': created,
        'number_of_guests': order.number_of_guests,
        'table_number': order.table_number,
        'service_type': order.service_type,
        'is_held': bool(order.is_held),
    }


def _occupy_dine_in_table(order: Order):
    if order.service_type != Order.ServiceType.DINE_IN or not order.table_number:
        return
    table = Table.objects.filter(
        branch_id=order.branch_id,
        table_number=order.table_number,
        is_active=True,
    ).first()
    if table is None:
        raise ValueError(f'Table {order.table_number} is no longer available.')
    if table.status == Table.Status.OCCUPIED:
        active_on_table = (
            Order.objects.filter(
                branch_id=order.branch_id,
                table_number=order.table_number,
                service_type=Order.ServiceType.DINE_IN,
                order_source=Order.OrderSource.POS,
                is_held=False,
            )
            .exclude(pk=order.pk)
            .exclude(status__in={Order.Status.CANCELLED, Order.Status.COMPLETED})
            .exclude(payment_status=Order.PaymentStatus.PAID)
            .exists()
        )
        if active_on_table:
            raise ValueError(f'Table {order.table_number} is occupied by another order.')
    table.status = Table.Status.OCCUPIED
    table.guest_count = max(int(order.number_of_guests or 1), 1)
    table.version += 1
    table.save(update_fields=['status', 'guest_count', 'version', 'updated_at'])


def hold_pos_order(*, order: Order, user):
    _assert_order_holdable(order)

    with transaction.atomic():
        order = Order.objects.select_for_update().select_related('branch').get(pk=order.pk)
        _assert_order_holdable(order)

        order.is_held = True
        order.held_at = timezone.now()
        order.held_by = user
        order.version += 1
        order.save(
            update_fields=['is_held', 'held_at', 'held_by', 'version', 'updated_at'],
        )
        _release_dine_in_table(order)

    return (
        Order.objects.filter(pk=order.pk)
        .select_related('user', 'restaurant', 'branch')
        .prefetch_related('items', 'status_logs')
        .first()
    )


def recall_pos_order(*, order: Order, user):
    if order.order_source != Order.OrderSource.POS:
        raise ValueError('Only POS orders can be recalled.')

    with transaction.atomic():
        order = Order.objects.select_for_update().select_related('branch').get(pk=order.pk)
        if not order.is_held:
            raise ValueError('Order is not held.')
        if order.payment_status == Order.PaymentStatus.PAID:
            raise ValueError('Cannot recall a paid order.')
        _occupy_dine_in_table(order)
        order.is_held = False
        order.held_at = None
        order.held_by = None
        order.version += 1
        order.save(
            update_fields=['is_held', 'held_at', 'held_by', 'version', 'updated_at'],
        )

    return (
        Order.objects.filter(pk=order.pk)
        .select_related('user', 'restaurant', 'branch')
        .prefetch_related('items', 'status_logs', 'amendments', 'amendments__amended_by')
        .first()
    )


def get_held_pos_orders(branch: Branch):
    return (
        Order.objects.filter(
            branch=branch,
            order_source=Order.OrderSource.POS,
            is_held=True,
        )
        .exclude(status__in={Order.Status.CANCELLED, Order.Status.COMPLETED})
        .exclude(payment_status=Order.PaymentStatus.PAID)
        .select_related('user', 'branch')
        .prefetch_related('items')
        .order_by('-held_at', '-created_at')
    )


def complete_pos_order(*, order: Order, user, payment_method=None):
    from rb.bill_payment_services import finalize_order_after_bill_paid
    from rb.bill_services import mark_bill_paid

    order = finalize_order_after_bill_paid(order=order, user=user, payment_method=payment_method)
    mark_bill_paid(order)
    return order


def _table_has_active_pos_order(branch_id, table_number, *, exclude_order_id=None):
    qs = (
        Order.objects.filter(
            branch_id=branch_id,
            table_number=table_number,
            service_type=Order.ServiceType.DINE_IN,
            order_source=Order.OrderSource.POS,
            is_held=False,
        )
        .exclude(status__in={Order.Status.CANCELLED, Order.Status.COMPLETED})
        .exclude(payment_status=Order.PaymentStatus.PAID)
    )
    if exclude_order_id is not None:
        qs = qs.exclude(pk=exclude_order_id)
    return qs.exists()


def transfer_pos_order_table(*, order: Order, new_table_id: int, user):
    if order.order_source != Order.OrderSource.POS:
        raise ValueError('Only POS orders can be transferred.')
    if order.service_type != Order.ServiceType.DINE_IN:
        raise ValueError('Table transfer applies to dine-in orders only.')
    if order.is_held:
        raise ValueError('Recall the order before transferring tables.')
    if order.payment_status == Order.PaymentStatus.PAID:
        raise ValueError('Cannot transfer a paid order.')
    if order.status in {Order.Status.CANCELLED, Order.Status.COMPLETED}:
        raise ValueError('Cannot transfer a closed order.')
    if not (order.table_number or '').strip():
        raise ValueError('Order is not linked to a table.')

    with transaction.atomic():
        order = Order.objects.select_for_update().select_related('branch').get(pk=order.pk)
        if order.payment_status == Order.PaymentStatus.PAID:
            raise ValueError('Cannot transfer a paid order.')
        if order.is_held:
            raise ValueError('Recall the order before transferring tables.')

        old_table_number = order.table_number
        new_table = (
            Table.objects.select_for_update()
            .filter(pk=new_table_id, branch_id=order.branch_id, is_active=True)
            .first()
        )
        if new_table is None:
            raise ValueError('Destination table not found.')
        if new_table.table_number == old_table_number:
            raise ValueError('Order is already on this table.')
        if new_table.status == Table.Status.OCCUPIED or _table_has_active_pos_order(
            order.branch_id,
            new_table.table_number,
        ):
            raise ValueError(
                f'Table {new_table.table_number} is occupied by another order.',
            )
        if new_table.status != Table.Status.AVAILABLE:
            raise ValueError(
                f'Table {new_table.table_number} is not available. '
                'Choose a free table before transferring.',
            )

        old_table = (
            Table.objects.select_for_update()
            .filter(
                branch_id=order.branch_id,
                table_number=old_table_number,
                is_active=True,
            )
            .first()
        )
        if old_table is not None:
            old_table.status = Table.Status.AVAILABLE
            old_table.guest_count = 0
            old_table.version += 1
            old_table.save(update_fields=['status', 'guest_count', 'version', 'updated_at'])

        order.table_number = new_table.table_number
        order.version += 1
        order.save(update_fields=['table_number', 'version', 'updated_at'])

        new_table.status = Table.Status.OCCUPIED
        new_table.guest_count = max(int(order.number_of_guests or 1), 1)
        new_table.version += 1
        new_table.save(update_fields=['status', 'guest_count', 'version', 'updated_at'])

    return (
        Order.objects.filter(pk=order.pk)
        .select_related('user', 'restaurant', 'branch')
        .prefetch_related('items', 'status_logs', 'amendments', 'amendments__amended_by')
        .first()
    )


def update_pos_order_guest_count(*, order: Order, guest_count: int, user):
    from rb.order_models import Bill

    if order.order_source != Order.OrderSource.POS:
        raise ValueError('Guest count can only be updated for POS orders.')
    if order.service_type != Order.ServiceType.DINE_IN:
        raise ValueError('Guest count applies to dine-in orders only.')
    if not (order.table_number or '').strip():
        raise ValueError('Order is not linked to a table.')
    if order.payment_status == Order.PaymentStatus.PAID or order.status == Order.Status.COMPLETED:
        raise ValueError('Cannot change guest count after payment.')
    if Bill.objects.filter(order_id=order.pk).exists():
        raise ValueError('Cannot change guest count after bill is generated.')

    table = Table.objects.filter(
        branch_id=order.branch_id,
        table_number=order.table_number,
        is_active=True,
    ).first()
    if table is None:
        raise ValueError('Table not found for this order.')

    count = int(guest_count)
    if count < 1:
        raise ValueError('Guest count must be at least 1.')
    if count > table.capacity:
        raise ValueError(f'Guest count cannot exceed table capacity ({table.capacity}).')

    with transaction.atomic():
        order.number_of_guests = count
        order.version += 1
        order.save(update_fields=['number_of_guests', 'version', 'updated_at'])
        table.guest_count = count
        table.save(update_fields=['guest_count', 'updated_at'])

    return order


def cancel_pos_order(*, order: Order, user, reason: str = ''):
    from rb.order_models import Bill, DriveThroughQueue
    from rb.drive_through_services import sync_queue_status_from_order

    if order.payment_status == Order.PaymentStatus.PAID:
        raise ValueError('Cannot cancel a paid order')
    if order.status == Order.Status.CANCELLED:
        raise ValueError('Order already cancelled')

    bill = Bill.objects.filter(order_id=order.pk).first()
    if bill and bill.status == Bill.Status.PAID:
        raise ValueError('Cannot cancel a paid order')

    with transaction.atomic():
        order = Order.objects.select_for_update().select_related('branch').get(pk=order.pk)
        old_status = order.status
        order.status = Order.Status.CANCELLED
        order.cancelled_reason = (reason or '').strip()
        order.cancelled_at = timezone.now()
        order.cancelled_by = user
        order.version += 1
        order.save(
            update_fields=[
                'status',
                'cancelled_reason',
                'cancelled_at',
                'cancelled_by',
                'version',
                'updated_at',
            ]
        )
        log_order_status_change(order, old_status, order.status, changed_by=user)

        if bill and bill.status == Bill.Status.UNPAID:
            bill.status = Bill.Status.CANCELLED
            bill.save(update_fields=['status', 'updated_at'])

        if order.table_number and order.service_type == Order.ServiceType.DINE_IN:
            _release_dine_in_table(order)

        if order.service_type == Order.ServiceType.DRIVE_THROUGH:
            order = Order.objects.select_related('queue_entry').get(pk=order.pk)
            sync_queue_status_from_order(order, DriveThroughQueue.Status.CANCELLED)

    from rb.tax_refund_services import record_tax_refund_after_cancel

    record_tax_refund_after_cancel(order, reason=order.cancelled_reason or 'POS cancel')
    return order


def get_pos_drive_through_queue(branch: Branch):
    active_statuses = {
        Order.Status.PENDING,
        Order.Status.ACCEPTED,
        Order.Status.CONFIRMED,
        Order.Status.PREPARING,
        Order.Status.READY,
        Order.Status.READY_FOR_PICKUP,
    }
    return (
        Order.objects.filter(
            branch=branch,
            service_type=Order.ServiceType.DRIVE_THROUGH,
            status__in=active_statuses,
        )
        .select_related('user', 'restaurant', 'branch', 'queue_entry')
        .prefetch_related('items', 'status_logs')
        .order_by('created_at')
    )


def search_pos_drive_through_orders(branch: Branch, query: str):
    from django.db.models import Q

    q = (query or '').strip()
    if not q:
        return Order.objects.none()

    return (
        Order.objects.filter(
            branch=branch,
            service_type=Order.ServiceType.DRIVE_THROUGH,
        )
        .exclude(status__in={Order.Status.CANCELLED, Order.Status.REJECTED})
        .filter(
            Q(order_number__icontains=q)
            | Q(customer_vehicle_number__icontains=q)
            | Q(user__phone__icontains=q)
            | Q(user__full_name__icontains=q)
        )
        .select_related('user', 'restaurant', 'branch', 'queue_entry')
        .prefetch_related('items', 'status_logs')
        .order_by('-created_at')[:20]
    )


def update_pos_drive_through_status(*, order: Order, user, status: str):
    from rb.drive_through_services import compact_queue_positions, notify_drive_through_ready, sync_queue_status_from_order
    from rb.order_models import DriveThroughQueue

    normalized = (status or '').strip().lower()
    if normalized not in ('ready', 'collected'):
        raise ValueError('status must be ready or collected')
    if order.service_type != Order.ServiceType.DRIVE_THROUGH:
        raise ValueError('Status updates apply to drive-through orders only.')

    with transaction.atomic():
        order = Order.objects.select_for_update().select_related('queue_entry', 'branch').get(pk=order.pk)

        if normalized == 'ready':
            if order.status not in (Order.Status.PREPARING, Order.Status.ACCEPTED, Order.Status.CONFIRMED):
                raise ValueError('Only preparing orders can be marked ready.')
            old_status = order.status
            order.status = Order.Status.READY
            order.save(update_fields=['status', 'updated_at'])
            log_order_status_change(order, old_status, order.status, changed_by=user)
            sync_queue_status_from_order(order, DriveThroughQueue.Status.READY)
            notify_drive_through_ready(order)
        else:
            if order.status not in (
                Order.Status.READY,
                Order.Status.READY_FOR_PICKUP,
                Order.Status.PREPARING,
                Order.Status.PENDING,
                Order.Status.ACCEPTED,
                Order.Status.CONFIRMED,
            ):
                raise ValueError('Order is not ready for collection.')
            if order.payment_status != Order.PaymentStatus.PAID:
                raise ValueError('Bill must be paid before marking as collected.')
            old_status = order.status
            order.status = Order.Status.PICKED_UP
            order.picked_up_at = timezone.now()
            order.save(
                update_fields=['status', 'picked_up_at', 'updated_at'],
            )
            log_order_status_change(order, old_status, order.status, changed_by=user)
            sync_queue_status_from_order(order, DriveThroughQueue.Status.COLLECTED)
            compact_queue_positions(order.branch)

    return Order.objects.select_related('queue_entry', 'user', 'branch').prefetch_related('items').get(pk=order.pk)
