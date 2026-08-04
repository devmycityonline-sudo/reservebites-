from datetime import timedelta
from decimal import Decimal

from django.utils import timezone

from rb.order_models import DriveThroughSettings, DriveThroughQueue, Order

DEFAULT_PICKUP_SLOTS = [
    {'label': '15 min', 'minutes': 15},
    {'label': '30 min', 'minutes': 30},
]


def get_drive_through_settings(branch):
    settings_obj, _created = DriveThroughSettings.objects.get_or_create(
        branch=branch,
        defaults={
            'is_enabled': 'drive_through' in (branch.restaurant.service_types or []),
            'pickup_time_slots': DEFAULT_PICKUP_SLOTS.copy(),
        },
    )
    return settings_obj


def build_asap_label(settings_obj):
    return f'ASAP (~{settings_obj.asap_prep_minutes} min)'


def normalize_pickup_slots(slots):
    if not isinstance(slots, list):
        return []
    cleaned = []
    for row in slots:
        if not isinstance(row, dict):
            continue
        label = str(row.get('label', '')).strip()
        try:
            minutes = int(row.get('minutes', 0))
        except (TypeError, ValueError):
            continue
        if not label or minutes <= 0:
            continue
        cleaned.append({'label': label, 'minutes': minutes})
    return cleaned


def validate_pickup_selection(settings_obj, pickup_slot, pickup_minutes):
    if pickup_slot == 'asap':
        if not settings_obj.allow_asap:
            return 'ASAP pickup is not available at this branch.'
        minutes = settings_obj.asap_prep_minutes
        if minutes < settings_obj.min_pickup_minutes or minutes > settings_obj.max_pickup_minutes:
            return 'ASAP prep time is outside allowed pickup window.'
        return None

    slots = normalize_pickup_slots(settings_obj.pickup_time_slots)
    for slot in slots:
        if pickup_slot == str(slot['minutes']) or pickup_slot == slot['label']:
            if slot['minutes'] != pickup_minutes:
                return 'Pickup minutes do not match the selected slot.'
            if slot['minutes'] < settings_obj.min_pickup_minutes:
                return f"Minimum pickup time is {settings_obj.min_pickup_minutes} minutes."
            if slot['minutes'] > settings_obj.max_pickup_minutes:
                return f"Maximum pickup time is {settings_obj.max_pickup_minutes} minutes."
            return None

    return 'Invalid pickup slot selected.'


def compute_drive_through_totals(
    line_items,
    settings_obj,
    *,
    branch=None,
    discount_amount: Decimal = Decimal('0'),
    restaurant_funded_discount=None,
    platform_funded_discount=None,
    customer_state: str | None = None,
    as_of=None,
):
    """Drive-through totals via shared GST engine.

    Lane fee → delivery_fee (restaurant GSTIN). Platform fee → taxed under platform GSTIN.
    """
    from rb.takeaway_services import compute_takeaway_totals

    lane_fee = Decimal(str(settings_obj.lane_fee or 0))
    platform_fee = Decimal(str(settings_obj.platform_fee or 0))
    resolved_branch = branch or getattr(settings_obj, 'branch', None)
    subtotal, tax_amount, total_amount, tax_result = compute_takeaway_totals(
        line_items,
        discount_amount=discount_amount,
        restaurant_funded_discount=restaurant_funded_discount,
        platform_funded_discount=platform_funded_discount,
        delivery_fee=lane_fee,
        platform_fee=platform_fee,
        branch=resolved_branch,
        customer_state=customer_state,
        as_of=as_of,
    )
    return subtotal, tax_amount, lane_fee, platform_fee, total_amount, tax_result


def pickup_time_for_minutes(minutes):
    return timezone.now() + timedelta(minutes=minutes)


ACTIVE_QUEUE_STATUSES = {
    DriveThroughQueue.Status.WAITING,
    DriveThroughQueue.Status.PREPARING,
    DriveThroughQueue.Status.READY,
    DriveThroughQueue.Status.AT_WINDOW,
}

TERMINAL_QUEUE_STATUSES = {
    DriveThroughQueue.Status.COLLECTED,
    DriveThroughQueue.Status.CANCELLED,
}


def _avg_prep_minutes(settings_obj):
    return max(settings_obj.asap_prep_minutes, settings_obj.min_pickup_minutes)


def next_queue_position(branch):
    from django.db.models import Max

    from rb.order_models import DriveThroughQueue

    last = (
        DriveThroughQueue.objects.filter(branch=branch)
        .exclude(status__in=TERMINAL_QUEUE_STATUSES)
        .aggregate(max_pos=Max('queue_position'))['max_pos']
    )
    return (last or 0) + 1


def create_queue_entry(order, settings_obj):
    from rb.order_models import DriveThroughQueue

    position = next_queue_position(order.branch)
    avg_prep = _avg_prep_minutes(settings_obj)
    orders_ahead = position - 1
    estimated_ready = timezone.now() + timedelta(minutes=orders_ahead * avg_prep)
    return DriveThroughQueue.objects.create(
        branch=order.branch,
        order=order,
        queue_position=position,
        status=DriveThroughQueue.Status.WAITING,
        estimated_ready_at=estimated_ready,
    )


def compact_queue_positions(branch):
    from rb.order_models import DriveThroughQueue

    entries = list(
        DriveThroughQueue.objects.filter(branch=branch)
        .exclude(status__in=TERMINAL_QUEUE_STATUSES)
        .order_by('queue_position')
    )
    for idx, entry in enumerate(entries, start=1):
        if entry.queue_position != idx:
            DriveThroughQueue.objects.filter(pk=entry.pk).update(queue_position=idx)


def get_queue_status_for_order(branch, order_number):
    from rb.order_models import DriveThroughQueue

    entry = (
        DriveThroughQueue.objects.select_related('order')
        .filter(branch=branch, order__order_number=order_number)
        .first()
    )
    if not entry:
        return None

    orders_ahead = (
        DriveThroughQueue.objects.filter(
            branch=branch,
            queue_position__lt=entry.queue_position,
        )
        .exclude(status__in=TERMINAL_QUEUE_STATUSES)
        .count()
    )
    settings_obj = get_drive_through_settings(branch)
    avg_prep = _avg_prep_minutes(settings_obj)
    return {
        'your_position': entry.queue_position,
        'orders_ahead': orders_ahead,
        'estimated_wait_minutes': orders_ahead * avg_prep,
        'current_status': entry.status,
        'arrived': entry.arrived,
        'estimated_ready_at': entry.estimated_ready_at,
        'order_status': entry.order.status,
    }


def sync_queue_status_from_order(order, queue_status):
    from rb.order_models import DriveThroughQueue

    entry = getattr(order, 'queue_entry', None)
    if not entry:
        return None
    entry.status = queue_status
    if queue_status in TERMINAL_QUEUE_STATUSES:
        entry.save(update_fields=['status', 'updated_at'])
        compact_queue_positions(order.branch)
    else:
        entry.save(update_fields=['status', 'updated_at'])
    return entry


def notify_drive_through_new_order(order):
    from rb.models import Notification, RestaurantStaff

    branch = order.branch
    restaurant = order.restaurant
    message = f'New drive-through order {order.order_number}'
    redirect_url = '/restaurant-panel/drive-through/queue'

    owner = restaurant.owner
    if owner:
        Notification.objects.create(
            user=owner,
            type=Notification.NotificationType.NEW_ORDER,
            title='New Drive-Through Order',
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
            title='New Drive-Through Order',
            message=message,
            redirect_url=redirect_url,
        )


def notify_drive_through_customer_arrived(order):
    from rb.models import Notification, RestaurantStaff

    restaurant = order.restaurant
    branch = order.branch
    message = f'Customer arrived for drive-through order {order.order_number}'
    redirect_url = '/restaurant-panel/drive-through/queue'

    owner = restaurant.owner
    if owner:
        Notification.objects.create(
            user=owner,
            type=Notification.NotificationType.NEW_ORDER,
            title='Customer Arrived',
            message=message,
            redirect_url=redirect_url,
        )

    for staff in RestaurantStaff.objects.filter(
        restaurant=restaurant,
        branch=branch,
        is_active=True,
    ).select_related('user'):
        if staff.user_id and staff.user_id != getattr(owner, 'id', None):
            Notification.objects.create(
                user_id=staff.user_id,
                type=Notification.NotificationType.NEW_ORDER,
                title='Customer Arrived',
                message=message,
                redirect_url=redirect_url,
            )


def notify_drive_through_ready(order):
    from rb.models import Notification

    if not order.user_id:
        return
    Notification.objects.create(
        user_id=order.user_id,
        type=Notification.NotificationType.NEW_ORDER,
        title='Order Ready at Lane',
        message=f'Your order {order.order_number} is ready — pull up to the window!',
        redirect_url=f'/pickup-tracking/{order.order_number}',
    )
