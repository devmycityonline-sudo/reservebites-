import logging
import re
from datetime import timedelta
from decimal import Decimal

from django.db import IntegrityError, OperationalError, transaction
from django.utils import timezone

from menu.models import AddOnOption, MenuItem, MenuItemVariant
from rb.models import Branch, Notification, RestaurantStaff
from rb.order_models import Order, OrderItem, OrderNumberSequence, OrderStatusLog, TakeawaySettings

logger = logging.getLogger(__name__)

SPECIAL_INSTRUCTIONS_MAX_LENGTH = 500


def allocate_dine_in_token_number(branch: Branch) -> int:
    """Daily dine-in token for a branch (kiosk + QR app orders share one sequence)."""
    today = timezone.now().date()
    count = Order.objects.filter(
        branch=branch,
        service_type=Order.ServiceType.DINE_IN,
        created_at__date=today,
    ).count()
    return (count % 99) + 1


def allocate_takeaway_token_number(branch: Branch) -> int:
    """Daily takeaway pickup token for a branch (POS, app, kiosk takeaway)."""
    today = timezone.now().date()
    count = Order.objects.filter(
        branch=branch,
        service_type=Order.ServiceType.TAKEAWAY,
        created_at__date=today,
    ).count()
    return (count % 99) + 1


TAKEAWAY_STATUS_FLOW = {
    Order.Status.PENDING: {
        Order.Status.ACCEPTED,
        Order.Status.CONFIRMED,
        Order.Status.REJECTED,
        Order.Status.CANCELLED,
    },
    Order.Status.ACCEPTED: {Order.Status.PREPARING, Order.Status.CANCELLED},
    Order.Status.CONFIRMED: {Order.Status.PREPARING, Order.Status.CANCELLED},
    Order.Status.PREPARING: {
        Order.Status.READY,
        Order.Status.READY_FOR_PICKUP,
        Order.Status.CANCELLED,
    },
    Order.Status.READY: {
        Order.Status.PREPARING,
        # Drive-through "Call to Window" (QUEUE_ACTION_MAP at_window)
        Order.Status.READY_FOR_PICKUP,
        Order.Status.PICKED_UP,
        Order.Status.COMPLETED,
        Order.Status.CANCELLED,
    },
    Order.Status.READY_FOR_PICKUP: {
        Order.Status.PREPARING,
        Order.Status.PICKED_UP,
        Order.Status.COMPLETED,
        Order.Status.CANCELLED,
    },
    Order.Status.PICKED_UP: set(),
    Order.Status.COMPLETED: set(),
    Order.Status.CANCELLED: set(),
    Order.Status.REJECTED: set(),
}

ACTIVE_TAKEAWAY_STATUSES = {
    Order.Status.PENDING,
    Order.Status.ACCEPTED,
    Order.Status.CONFIRMED,
    Order.Status.PREPARING,
    Order.Status.READY,
    Order.Status.READY_FOR_PICKUP,
}

TERMINAL_STATUSES = {
    Order.Status.PICKED_UP,
    Order.Status.COMPLETED,
    Order.Status.CANCELLED,
    Order.Status.REJECTED,
}

QUEUE_STATUSES = {
    Order.Status.PENDING,
    Order.Status.ACCEPTED,
    Order.Status.CONFIRMED,
    Order.Status.PREPARING,
    Order.Status.READY,
    Order.Status.READY_FOR_PICKUP,
}


def sanitize_special_instructions(value: str) -> str:
    cleaned = re.sub(r'<[^>]+>', '', value or '').strip()
    return cleaned[:SPECIAL_INSTRUCTIONS_MAX_LENGTH]


def _max_existing_takeaway_sequence(branch: Branch, year: int) -> int:
    """Highest TKW-{year}-##### suffix already stored for this branch."""
    prefix = f'TKW-{year}-'
    max_seq = 0
    for order_number in Order.objects.filter(
        branch=branch,
        order_number__startswith=prefix,
    ).values_list('order_number', flat=True):
        suffix = order_number.rsplit('-', 1)[-1]
        if suffix.isdigit():
            max_seq = max(max_seq, int(suffix))
    return max_seq


def _ensure_order_number_sequence_exists(branch: Branch, year: int) -> None:
    """Create the per-branch sequence row if missing (concurrency-safe bootstrap)."""
    if OrderNumberSequence.objects.filter(branch=branch, year=year).exists():
        return

    bootstrap = _max_existing_takeaway_sequence(branch, year)
    # INSERT IGNORE avoids IntegrityError on concurrent bootstrap inside outer atomic()
    # blocks (MySQL marks the parent transaction broken after a nested IntegrityError).
    from django.db import connection

    with connection.cursor() as cursor:
        cursor.execute(
            """
            INSERT IGNORE INTO order_number_sequences (branch_id, year, last_sequence)
            VALUES (%s, %s, %s)
            """,
            [branch.pk, year, bootstrap],
        )


def generate_takeaway_order_number(branch: Branch) -> str:
    """Atomically allocate the next kitchen order number for a branch/year.

    Shared by takeaway, dine-in/table, POS, kiosk, and drive-through so a
    branch gets one monotonic ``TKW-{year}-{#####}`` ticket sequence (not
    per channel). Allocation uses ``SELECT … FOR UPDATE`` on
    ``OrderNumberSequence`` — not a read-max-then-increment race.

    Unrelated to GST invoice numbers (``allocate_next_invoice_number``).
    """
    year = timezone.now().year
    for attempt in range(12):
        _ensure_order_number_sequence_exists(branch, year)
        try:
            with transaction.atomic():
                seq = (
                    OrderNumberSequence.objects.select_for_update()
                    .get(branch=branch, year=year)
                )

                synced = _max_existing_takeaway_sequence(branch, year)
                if synced > seq.last_sequence:
                    seq.last_sequence = synced

                for _ in range(100):
                    seq.last_sequence += 1
                    candidate = f'TKW-{year}-{seq.last_sequence:05d}'
                    if not Order.objects.filter(order_number=candidate).exists():
                        seq.save(update_fields=['last_sequence'])
                        return candidate

                raise RuntimeError('Unable to allocate unique order number')
        except OrderNumberSequence.DoesNotExist:
            if attempt == 11:
                raise RuntimeError('Unable to bootstrap order number sequence')
            continue
        except (IntegrityError, OperationalError):
            transaction.set_rollback(False)
            if attempt == 11:
                raise
            continue
    raise RuntimeError('Unable to allocate order number')


def compute_takeaway_line_item(menu_item, variant, addon_ids, quantity):
    from menu.combo_services import (
        build_order_components_snapshot,
        get_combo_unit_price,
        get_unavailable_combo_component_names,
        is_combo_item,
        money,
    )

    if quantity <= 0:
        raise ValueError('Quantity must be greater than zero.')

    if is_combo_item(menu_item):
        unavailable = get_unavailable_combo_component_names(menu_item)
        if unavailable:
            raise ValueError(
                f'"{menu_item.name}" is unavailable: {", ".join(unavailable)} is out of stock.'
            )
        unit_price = get_combo_unit_price(menu_item)
        components_snapshot = build_order_components_snapshot(menu_item)
        line_total = money(unit_price * quantity)
        return {
            'menu_item': menu_item,
            'variant': None,
            'menu_item_name': menu_item.name,
            'variant_name': '',
            'quantity': quantity,
            'unit_price': unit_price,
            'addons_snapshot': [],
            'addons_total': Decimal('0'),
            'components_snapshot': components_snapshot,
            'item_total': line_total,
        }

    if variant:
        unit_price = money(variant.price)
        variant_name = variant.name
    else:
        from menu.combo_services import get_menu_item_unit_price

        unit_price = get_menu_item_unit_price(menu_item)
        variant_name = ''

    addons_total = Decimal('0')
    addons_snapshot = []
    if addon_ids:
        for opt in AddOnOption.objects.filter(id__in=addon_ids, is_active=True):
            addons_total += opt.price
            addons_snapshot.append({'id': opt.id, 'name': opt.name, 'price': str(money(opt.price))})

    addons_total = money(addons_total)
    line_total = money((unit_price + addons_total) * quantity)
    return {
        'menu_item': menu_item,
        'variant': variant,
        'menu_item_name': menu_item.name,
        'variant_name': variant_name,
        'quantity': quantity,
        'unit_price': unit_price,
        'addons_snapshot': addons_snapshot,
        'addons_total': addons_total,
        'components_snapshot': None,
        'item_total': line_total,
    }


def compute_takeaway_totals(
    line_items,
    *,
    discount_amount: Decimal = Decimal('0'),
    restaurant_funded_discount=None,
    platform_funded_discount=None,
    discount_funded_by=None,
    delivery_fee: Decimal = Decimal('0'),
    packaging_fee: Decimal = Decimal('0'),
    platform_fee: Decimal = Decimal('0'),
    branch=None,
    customer_state: str | None = None,
    restaurant_gstin: str | None = None,
    as_of=None,
):
    """Shared tax path for takeaway/kiosk/drive-through — uses platform GST engine."""
    from rb.tax_engine import compute_order_tax
    from rb.tax_services import build_tax_lines_from_order_item_dicts

    branch_state = None
    gstin = restaurant_gstin
    if branch is not None:
        branch_state = getattr(branch, 'state', None) or getattr(
            getattr(branch, 'restaurant', None), 'state', None
        )
        if gstin is None:
            restaurant = getattr(branch, 'restaurant', None)
            gstin = getattr(restaurant, 'gst_number', '') or ''
    tax_result = compute_order_tax(
        lines=build_tax_lines_from_order_item_dicts(line_items),
        discount_amount=Decimal(str(discount_amount or 0)),
        restaurant_funded_discount=restaurant_funded_discount,
        platform_funded_discount=platform_funded_discount,
        discount_funded_by=discount_funded_by,
        delivery_fee=Decimal(str(delivery_fee or 0)),
        packaging_fee=Decimal(str(packaging_fee or 0)),
        platform_fee=Decimal(str(platform_fee or 0)),
        branch_state=branch_state,
        customer_state=customer_state,
        restaurant_gstin=gstin,
        as_of=as_of,
    )
    return tax_result.subtotal, tax_result.tax_amount, tax_result.total_amount, tax_result


def discount_pools_from_offer(offer, discount_amount: Decimal) -> tuple[Decimal, Decimal]:
    """Split a single offer discount into restaurant vs platform funded pools."""
    amount = Decimal(str(discount_amount or 0))
    if amount <= 0 or offer is None:
        return Decimal('0'), Decimal('0')
    funded = getattr(offer, 'discount_funded_by', None) or 'restaurant'
    if funded == 'platform':
        return Decimal('0'), amount
    return amount, Decimal('0')


def apply_line_tax_snapshots(order_items_qs_or_list, tax_result):
    """Match tax_result.lines (non-fee) onto created OrderItems by index order."""
    from menu.combo_tax_lines import (
        component_tax_lines_for_order_index,
        enrich_components_snapshot_with_tax,
        group_item_tax_lines,
    )
    from rb.tax_engine import mark_tax_versions_used
    from rb.tax_services import apply_tax_line_to_order_item

    item_lines = [line for line in tax_result.lines if not line.is_fee]
    grouped_lines = group_item_tax_lines(item_lines)
    items = list(order_items_qs_or_list)
    for order_index, (order_item, line) in enumerate(zip(items, grouped_lines)):
        comp_lines = component_tax_lines_for_order_index(item_lines, order_index)
        if comp_lines and order_item.components_snapshot:
            order_item.components_snapshot = enrich_components_snapshot_with_tax(
                order_item.components_snapshot,
                comp_lines,
            )
        apply_tax_line_to_order_item(order_item, line)
        order_item.save()
    mark_tax_versions_used([line.tax_version_id for line in tax_result.lines], when=tax_result.as_of)


def default_estimated_ready_at(minutes: int = 20):
    return timezone.now() + timedelta(minutes=minutes)


def log_order_status_change(order, old_status, new_status, changed_by=None):
    OrderStatusLog.objects.create(
        order=order,
        old_status=old_status,
        new_status=new_status,
        changed_by=changed_by,
    )
    from rb.order_realtime import broadcast_order_status_update

    broadcast_order_status_update(order, old_status=old_status or '')

    if new_status == Order.Status.CANCELLED and (old_status or '') != Order.Status.CANCELLED:
        try:
            notify_order_cancelled_to_customer(order)
        except Exception:
            import logging

            logging.getLogger(__name__).exception(
                'Customer cancel notification failed for order %s', order.id
            )

    if new_status == Order.Status.REJECTED and (old_status or '') != Order.Status.REJECTED:
        try:
            notify_order_rejected_to_customer(order)
        except Exception:
            import logging

            logging.getLogger(__name__).exception(
                'Customer reject notification failed for order %s', order.id
            )

    try:
        from rb.loyalty_services import maybe_award_loyalty_points

        maybe_award_loyalty_points(order, old_status or '', new_status)
    except Exception:
        import logging

        logging.getLogger(__name__).exception('Loyalty earn failed for order %s', order.id)


def customer_order_tracking_path(order: Order) -> str:
    """Deep-link for customer notifications / redirects by service type."""
    if order.service_type == Order.ServiceType.DELIVERY:
        return f'/order-tracking/{order.order_number}'
    if order.service_type in (
        Order.ServiceType.TAKEAWAY,
        Order.ServiceType.DRIVE_THROUGH,
        Order.ServiceType.DINE_IN,
    ):
        return f'/pickup-tracking/{order.order_number}'
    return f'/orders/{order.id}'


def notify_order_cancelled_to_customer(order: Order):
    """In-app notification when an order reaches cancelled (all service types)."""
    if not order.user_id:
        return

    reason = (getattr(order, 'cancelled_reason', None) or '').strip()
    message = f'Your order {order.order_number} has been cancelled.'
    if reason:
        message = f'{message} Reason: {reason}'

    Notification.objects.create(
        user_id=order.user_id,
        type=Notification.NotificationType.ORDER_CANCELLED,
        title='Order Cancelled',
        message=message,
        redirect_url=customer_order_tracking_path(order),
    )


def notify_order_rejected_to_customer(order: Order):
    """In-app notification when a restaurant declines an order (all service types)."""
    if not order.user_id:
        return

    reason = (getattr(order, 'rejection_reason', None) or '').strip()
    message = f'Your order {order.order_number} was declined by the restaurant.'
    if reason:
        message = f'{message} Reason: {reason}'

    Notification.objects.create(
        user_id=order.user_id,
        type=Notification.NotificationType.ORDER_REJECTED,
        title='Order Declined',
        message=message,
        redirect_url=customer_order_tracking_path(order),
    )


def get_takeaway_settings(branch):
    settings_obj, _created = TakeawaySettings.objects.get_or_create(
        branch=branch,
        defaults={'is_enabled': branch.accepts_takeaway},
    )
    return settings_obj


def count_active_takeaway_orders(branch):
    return Order.objects.filter(
        branch=branch,
        service_type=Order.ServiceType.TAKEAWAY,
        status__in=ACTIVE_TAKEAWAY_STATUSES,
    ).count()


def validate_scheduled_pickup(scheduled_time, settings_obj):
    if scheduled_time is None:
        return None
    if not settings_obj.accepts_scheduled:
        return 'This branch does not accept scheduled pickup orders.'
    now = timezone.now()
    if scheduled_time <= now + timedelta(minutes=settings_obj.min_pickup_gap_minutes):
        return 'Scheduled pickup must be later than the minimum pickup gap.'
    max_time = now + timedelta(hours=settings_obj.advance_order_hours)
    if scheduled_time > max_time:
        return f'Scheduled pickup must be within {settings_obj.advance_order_hours} hours.'
    return None


def validate_takeaway_status_transition(current_status, new_status):
    allowed = TAKEAWAY_STATUS_FLOW.get(current_status, set())
    if new_status not in allowed:
        return False
    return True


def normalize_staff_target_status(status_value):
    """Map API aliases to canonical order statuses."""
    aliases = {
        'ready_for_pickup': Order.Status.READY,
        'confirmed': Order.Status.ACCEPTED,
        'completed': Order.Status.PICKED_UP,
    }
    return aliases.get(status_value, status_value)


def create_takeaway_order_notifications(order: Order):
    branch = order.branch
    restaurant = order.restaurant
    message = f'New takeaway order {order.order_number}'
    redirect_url = '/restaurant-staff/takeaway'

    owner = restaurant.owner
    if owner:
        Notification.objects.create(
            user=owner,
            type=Notification.NotificationType.NEW_ORDER,
            title='New Takeaway Order',
            message=message,
            redirect_url=redirect_url,
        )

    staff_user_ids = set()
    for staff in RestaurantStaff.objects.filter(
        restaurant=restaurant,
        branch=branch,
        is_active=True,
    ).select_related('user'):
        if staff.user_id and staff.user_id != getattr(owner, 'id', None):
            staff_user_ids.add(staff.user_id)

    for user_id in staff_user_ids:
        Notification.objects.create(
            user_id=user_id,
            type=Notification.NotificationType.NEW_ORDER,
            title='New Takeaway Order',
            message=message,
            redirect_url=redirect_url,
        )

    try:
        from rb.owner_notifications import notify_owner_new_order_email

        notify_owner_new_order_email(order)
    except Exception as e:
        logger.error(
            'Email send failed for order %s: %s',
            getattr(order, 'order_number', order.pk),
            e,
            exc_info=True,
        )


def create_customer_app_order_notifications(order: Order):
    """Notify owner/staff when a customer places delivery or dine-in via the app cart checkout."""
    if order.service_type not in (Order.ServiceType.DELIVERY, Order.ServiceType.DINE_IN):
        return

    branch = order.branch
    restaurant = order.restaurant
    if order.service_type == Order.ServiceType.DELIVERY:
        title = 'New Delivery Order'
        message = f'New delivery order {order.order_number}'
        redirect_url = '/restaurant-panel/orders'
    else:
        title = 'New Dine-in Order'
        message = f'New dine-in order {order.order_number}'
        redirect_url = '/restaurant-staff/live-orders'

    owner = restaurant.owner
    if owner:
        Notification.objects.create(
            user=owner,
            type=Notification.NotificationType.NEW_ORDER,
            title=title,
            message=message,
            redirect_url=redirect_url,
        )

    staff_user_ids = set()
    for staff in RestaurantStaff.objects.filter(
        restaurant=restaurant,
        branch=branch,
        is_active=True,
    ).select_related('user'):
        if staff.user_id and staff.user_id != getattr(owner, 'id', None):
            staff_user_ids.add(staff.user_id)

    for user_id in staff_user_ids:
        Notification.objects.create(
            user_id=user_id,
            type=Notification.NotificationType.NEW_ORDER,
            title=title,
            message=message,
            redirect_url=redirect_url,
        )

    try:
        from rb.owner_notifications import notify_owner_new_order_email

        notify_owner_new_order_email(order)
    except Exception as e:
        logger.error(
            'Email send failed for order %s: %s',
            getattr(order, 'order_number', order.pk),
            e,
            exc_info=True,
        )


def notify_order_ready_to_customer(order: Order):
    if not order.user_id:
        return

    if order.service_type == Order.ServiceType.DELIVERY:
        title = 'Order being prepared'
        message = 'Your order is being prepared and will be dispatched soon.'
    elif order.service_type == Order.ServiceType.DINE_IN:
        title = 'Order Ready'
        message = 'Your order is ready at your table.'
    elif order.service_type == Order.ServiceType.DRIVE_THROUGH:
        title = 'Order Ready for Collection'
        message = 'Your order is ready at the drive-through window.'
    else:
        # Takeaway and any other pickup-style service
        title = 'Order Ready for Pickup'
        message = 'Your order is ready for pickup.'

    Notification.objects.create(
        user_id=order.user_id,
        type=Notification.NotificationType.NEW_ORDER,
        title=title,
        message=message,
        redirect_url=customer_order_tracking_path(order),
    )


def find_existing_idempotent_order(user, idempotency_key):
    if not idempotency_key:
        return None
    cutoff = timezone.now() - timedelta(hours=24)
    return (
        Order.objects.filter(
            user=user,
            idempotency_key=idempotency_key,
            created_at__gte=cutoff,
        )
        .prefetch_related('items')
        .select_related('restaurant', 'branch', 'user')
        .first()
    )


def validate_menu_item_for_branch(branch_id, menu_item_id):
    from menu.sellability import UNPRICED_STANDARD_ITEM_MESSAGE, standard_item_is_orderable

    try:
        item = MenuItem.objects.select_related('branch').prefetch_related('variants').get(pk=menu_item_id)
    except MenuItem.DoesNotExist:
        return None, 'Menu item not found.'
    if item.branch_id != branch_id:
        return None, f'Menu item {item.name} does not belong to this branch.'
    if not item.is_available or not item.is_active:
        return item, f'Menu item {item.name} is currently unavailable.'
    if not standard_item_is_orderable(item):
        return item, UNPRICED_STANDARD_ITEM_MESSAGE
    return item, None


def resolve_variant(menu_item, variant_id):
    if not variant_id:
        return None, None
    try:
        variant = MenuItemVariant.objects.get(pk=variant_id, item=menu_item, is_active=True)
    except MenuItemVariant.DoesNotExist:
        return None, f'Variant not found for {menu_item.name}.'
    return variant, None
