import random
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.db import transaction
from django.utils import timezone

from rb.models import Branch, Kiosk, KioskPaymentSession, Notification, RestaurantStaff
from rb.order_models import Order, OrderItem, OrderStatusLog
from rb.takeaway_services import (
    allocate_dine_in_token_number,
    compute_takeaway_line_item,
    compute_takeaway_totals,
    create_takeaway_order_notifications,
    default_estimated_ready_at,
    generate_takeaway_order_number,
    get_takeaway_settings,
    log_order_status_change,
    resolve_variant,
    sanitize_special_instructions,
    validate_menu_item_for_branch,
)

User = get_user_model()


def get_or_create_kiosk_guest_user(branch: Branch):
    username = f'kiosk-guest-branch-{branch.id}'
    email = f'{username}@reservebites.internal'
    user, created = User.objects.get_or_create(
        username=username,
        defaults={
            'email': email,
            'full_name': f'Kiosk Guest ({branch.name})',
            'role': User.Role.CUSTOMER,
            'auth_provider': User.AuthProvider.EMAIL_OTP,
            'is_active': False,
        },
    )
    if not created and user.email != email:
        user.email = email
        user.save(update_fields=['email'])
    return user


def allocate_kiosk_token_number(branch: Branch) -> int:
    return allocate_dine_in_token_number(branch)


def assign_kiosk_table_label() -> str:
    return f'T-{random.randint(1, 20):02d}'


def create_kiosk_order_notifications(order: Order):
    branch = order.branch
    restaurant = order.restaurant
    label = 'Kiosk'
    if order.service_type == Order.ServiceType.DINE_IN:
        label = 'Kiosk Dine-in'
    message = f'New {label.lower()} order {order.order_number}'
    redirect_url = (
        '/restaurant-staff/live-orders'
        if order.service_type == Order.ServiceType.DINE_IN
        else '/restaurant-staff/takeaway'
    )

    owner = restaurant.owner
    if owner:
        Notification.objects.create(
            user=owner,
            type=Notification.NotificationType.NEW_ORDER,
            title=f'New {label} Order',
            message=message,
            redirect_url=redirect_url,
        )

    notified = set()
    for staff in RestaurantStaff.objects.filter(
        restaurant=restaurant,
        branch=branch,
        is_active=True,
    ).select_related('user'):
        if staff.user_id in notified:
            continue
        notified.add(staff.user_id)
        Notification.objects.create(
            user=staff.user,
            type=Notification.NotificationType.NEW_ORDER,
            title=f'New {label} Order',
            message=message,
            redirect_url=redirect_url,
        )


def create_kiosk_order(kiosk: Kiosk, validated_data):
    from rb.offer_services import apply_offer_redemption_at_checkout

    branch = kiosk.branch
    service_type = validated_data['service_type']
    line_items = validated_data['line_items']
    offer = validated_data.get('offer')
    offer_discount = validated_data.get('offer_discount') or Decimal('0')
    from rb.takeaway_services import discount_pools_from_offer

    rest_disc, plat_disc = discount_pools_from_offer(offer, offer_discount)
    subtotal, tax_amount, total_amount, tax_result = compute_takeaway_totals(
        line_items,
        restaurant_funded_discount=rest_disc,
        platform_funded_discount=plat_disc,
        branch=branch,
    )
    guest_user = get_or_create_kiosk_guest_user(branch)
    token_number = allocate_kiosk_token_number(branch)
    table_number = assign_kiosk_table_label() if service_type == Order.ServiceType.DINE_IN else ''

    settings_obj = get_takeaway_settings(branch)
    if service_type == Order.ServiceType.TAKEAWAY and settings_obj.auto_accept:
        initial_status = Order.Status.ACCEPTED
    else:
        initial_status = Order.Status.PENDING

    estimated_ready = default_estimated_ready_at(settings_obj.avg_prep_time_minutes)
    payment_method = validated_data.get('payment_method', 'cash')
    payment_status = (
        Order.PaymentStatus.PAID
        if payment_method in ('card', 'upi', 'online')
        else Order.PaymentStatus.PENDING
    )

    order_number = generate_takeaway_order_number(branch)
    # Allocate invoice outside the order atomic() — same pattern as takeaway /
    # drive-through — so MySQL deadlocks on cold-start invoice sequences can
    # retry without aborting the order insert transaction.
    from rb.tax_engine import allocate_next_invoice_number, indian_financial_year

    invoice_number = allocate_next_invoice_number(branch)
    invoice_fy = indian_financial_year()
    with transaction.atomic():
        # Create PENDING first so lines exist before ACCEPTED deduction signal.
        order = Order.objects.create(
            order_number=order_number,
            user=guest_user,
            restaurant=branch.restaurant,
            branch=branch,
            service_type=service_type,
            status=Order.Status.PENDING,
            subtotal=subtotal,
            tax_amount=tax_amount,
            discount_amount=offer_discount,
            offer=offer,
            offer_code=offer.code if offer else '',
            total_amount=total_amount,
            special_instructions=validated_data.get('special_instructions', ''),
            idempotency_key=validated_data['idempotency_key'],
            estimated_ready_at=estimated_ready,
            payment_method=payment_method,
            payment_status=payment_status,
            order_source=Order.OrderSource.KIOSK,
            kiosk=kiosk,
            token_number=token_number,
            table_number=table_number,
            invoice_number=invoice_number,
            invoice_financial_year=invoice_fy,
            version=0,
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
            )

        from rb.tax_services import apply_tax_result_to_order
        from rb.takeaway_services import apply_line_tax_snapshots

        apply_tax_result_to_order(order, tax_result, assign_invoice=False)
        order.save()
        apply_line_tax_snapshots(order.items.all(), tax_result)

        if initial_status != Order.Status.PENDING:
            order.status = initial_status
            order.save(update_fields=['status', 'updated_at'])

        log_order_status_change(order, '', initial_status, changed_by=None)
        if service_type == Order.ServiceType.TAKEAWAY:
            create_takeaway_order_notifications(order)
        else:
            create_kiosk_order_notifications(order)

        payment_session = validated_data.get('payment_session')
        if payment_session is not None:
            payment_session.order = order
            payment_session.save(update_fields=['order'])

        if offer:
            customer_phone = (validated_data.get('customer_phone') or '').strip()
            apply_offer_redemption_at_checkout(
                offer,
                guest_user,
                order,
                customer_phone=customer_phone or None,
            )

    return order


def build_kiosk_line_items(branch_id, items_data):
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
        line_items.append(line)

    if unavailable:
        raise ValueError({'unavailable_items': unavailable})

    if not line_items:
        raise ValueError('At least one valid menu item is required.')

    from inventory.services import validate_line_items_stock

    restaurant_id = line_items[0]['menu_item'].branch.restaurant_id
    stock_unavailable = validate_line_items_stock(
        line_items, restaurant_id=restaurant_id, branch_id=branch_id,
    )
    if stock_unavailable:
        raise ValueError({'unavailable_items': stock_unavailable})

    return line_items
