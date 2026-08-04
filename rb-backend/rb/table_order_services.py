"""Public table-QR dine-in orders (no customer login)."""

from decimal import Decimal

from django.contrib.auth import get_user_model
from django.db import transaction

from rb.models import Branch, Notification, RestaurantStaff, Table
from rb.order_models import Order, OrderItem
from rb.takeaway_services import (
    apply_line_tax_snapshots,
    compute_takeaway_totals,
    default_estimated_ready_at,
    generate_takeaway_order_number,
    get_takeaway_settings,
    log_order_status_change,
)

User = get_user_model()


def get_or_create_table_guest_user(branch: Branch):
    username = f'table-guest-branch-{branch.id}'
    email = f'{username}@reservebites.internal'
    user, created = User.objects.get_or_create(
        username=username,
        defaults={
            'email': email,
            'full_name': f'Table Guest ({branch.name})',
            'role': User.Role.CUSTOMER,
            'auth_provider': User.AuthProvider.EMAIL_OTP,
            'is_active': False,
        },
    )
    if not created and user.email != email:
        user.email = email
        user.save(update_fields=['email'])
    return user


def format_table_guest_delivery_instructions(guest_name: str, guest_phone: str) -> str:
    lines = []
    name = (guest_name or '').strip()
    phone = (guest_phone or '').strip()
    if name:
        lines.append(f'Customer: {name}')
    if phone:
        lines.append(f'Phone: {phone}')
    return '\n'.join(lines)


def create_table_qr_order_notifications(order: Order):
    branch = order.branch
    restaurant = order.restaurant
    table_label = (order.table_number or '').strip() or '?'
    message = f'New table order {order.order_number} · Table {table_label}'
    redirect_url = '/restaurant-staff/live-orders'

    owner = restaurant.owner
    if owner:
        Notification.objects.create(
            user=owner,
            type=Notification.NotificationType.NEW_ORDER,
            title='New Table Order',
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
            title='New Table Order',
            message=message,
            redirect_url=redirect_url,
        )


def create_table_qr_order(table: Table, validated_data) -> Order:
    branch = table.branch
    line_items = validated_data['line_items']
    subtotal, tax_amount, total_amount, tax_result = compute_takeaway_totals(
        line_items,
        branch=branch,
    )
    guest_user = get_or_create_table_guest_user(branch)
    settings_obj = get_takeaway_settings(branch)
    estimated_ready = default_estimated_ready_at(settings_obj.avg_prep_time_minutes)
    guest_name = (validated_data.get('guest_name') or '').strip()
    guest_phone = (validated_data.get('guest_phone') or '').strip()
    delivery_instructions = format_table_guest_delivery_instructions(guest_name, guest_phone)
    special_instructions = (validated_data.get('special_instructions') or '').strip()
    table_number = str(table.table_number)

    order_number = generate_takeaway_order_number(branch)
    # Allocate invoice outside the order atomic() — same pattern as takeaway /
    # drive-through — so MySQL deadlocks on cold-start invoice sequences can
    # retry without aborting the order insert transaction.
    from rb.tax_engine import allocate_next_invoice_number, indian_financial_year

    invoice_number = allocate_next_invoice_number(branch)
    invoice_fy = indian_financial_year()
    with transaction.atomic():
        from rb.tax_services import apply_tax_result_to_order

        order = Order.objects.create(
            order_number=order_number,
            user=guest_user,
            restaurant=branch.restaurant,
            branch=branch,
            service_type=Order.ServiceType.DINE_IN,
            status=Order.Status.PENDING,
            subtotal=subtotal,
            tax_amount=tax_amount,
            discount_amount=Decimal('0'),
            total_amount=total_amount,
            special_instructions=special_instructions,
            delivery_instructions=delivery_instructions,
            idempotency_key=validated_data['idempotency_key'],
            estimated_ready_at=estimated_ready,
            payment_method=validated_data.get('payment_method', 'cash'),
            payment_status=Order.PaymentStatus.PENDING,
            order_source=Order.OrderSource.APP,
            table_number=table_number,
            number_of_guests=validated_data.get('number_of_guests') or 1,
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
                    special_instructions=item_data.get('special_instructions') or '',
                )
            )
        apply_line_tax_snapshots(created_items, tax_result)

        log_order_status_change(order, '', Order.Status.PENDING, changed_by=None)
        create_table_qr_order_notifications(order)

    return order
