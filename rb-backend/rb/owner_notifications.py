import logging
from datetime import timedelta
from decimal import Decimal

from django.db.models import Count, Sum
from django.utils import timezone

from rb.models import Notification
from rb.order_models import Order
from rb.restaurant_serializers import default_owner_notification_preferences

logger = logging.getLogger(__name__)

COMPLETED_STATUSES = (
    Order.Status.COMPLETED,
    Order.Status.DELIVERED,
    Order.Status.PICKED_UP,
)


def get_owner_notification_prefs(restaurant):
    prefs = default_owner_notification_preferences()
    stored = getattr(restaurant, 'owner_notification_preferences', None) or {}
    if isinstance(stored, dict):
        prefs.update({k: bool(v) for k, v in stored.items() if k in prefs})
    return prefs


def _owner_email(restaurant):
    owner = getattr(restaurant, 'owner', None)
    if not owner:
        return None
    return (owner.email or '').strip() or None


def _safe_send_email(*, subject, template_name, context, recipient_list):
    if not recipient_list:
        return
    try:
        from rb.email_service import send_branded_email

        send_branded_email(
            subject=subject,
            template_name=template_name,
            context=context,
            recipient_list=recipient_list,
        )
    except Exception:
        logger.exception('Owner notification email failed: %s', subject)


def notify_owner_new_order_email(order: Order):
    restaurant = order.restaurant
    prefs = get_owner_notification_prefs(restaurant)
    if not prefs.get('new_order_push'):
        return
    recipient = _owner_email(restaurant)
    if not recipient:
        return
    _safe_send_email(
        subject=f'New order {order.order_number} — {restaurant.name}',
        template_name='owner_new_order',
        context={
            'restaurant': restaurant,
            'order': order,
            'branch_name': order.branch.name if order.branch_id else '',
        },
        recipient_list=[recipient],
    )


def notify_owner_reservation_email(reservation):
    restaurant = reservation.branch.restaurant
    prefs = get_owner_notification_prefs(restaurant)
    if not prefs.get('reservation_reminders'):
        return
    recipient = _owner_email(restaurant)
    if not recipient:
        return
    _safe_send_email(
        subject=f'New reservation — {reservation.guest_name}',
        template_name='owner_reservation',
        context={
            'restaurant': restaurant,
            'reservation': reservation,
            'branch_name': reservation.branch.name,
        },
        recipient_list=[recipient],
    )


def maybe_notify_kitchen_delay(order: Order):
    if not order.estimated_ready_at or order.estimated_ready_at > timezone.now():
        return
    if order.status not in (Order.Status.PENDING, Order.Status.ACCEPTED, Order.Status.PREPARING):
        return

    restaurant = order.restaurant
    prefs = get_owner_notification_prefs(restaurant)
    if not prefs.get('kitchen_delay_alerts'):
        return

    owner = restaurant.owner
    if not owner:
        return

    already = Notification.objects.filter(
        user=owner,
        type=Notification.NotificationType.NEW_ORDER,
        title='Kitchen delay',
        message__icontains=order.order_number,
        created_at__gte=timezone.now() - timedelta(hours=6),
    ).exists()
    if already:
        return

    message = f'Order {order.order_number} is past the estimated ready time.'
    Notification.objects.create(
        user=owner,
        type=Notification.NotificationType.NEW_ORDER,
        title='Kitchen delay',
        message=message,
        redirect_url='/restaurant-panel/orders',
    )

    recipient = _owner_email(restaurant)
    if recipient:
        _safe_send_email(
            subject=f'Kitchen delay — {order.order_number}',
            template_name='owner_kitchen_delay',
            context={'restaurant': restaurant, 'order': order},
            recipient_list=[recipient],
        )


def send_owner_daily_summary_email(restaurant):
    prefs = get_owner_notification_prefs(restaurant)
    if not prefs.get('daily_summary_email'):
        return False

    recipient = _owner_email(restaurant)
    if not recipient:
        return False

    since = timezone.now() - timedelta(days=1)
    qs = Order.objects.filter(restaurant=restaurant, created_at__gte=since)
    revenue_qs = qs.filter(status__in=COMPLETED_STATUSES)
    totals = revenue_qs.aggregate(
        total_revenue=Sum('total_amount'),
        total_orders=Count('id'),
    )
    total_revenue = totals['total_revenue'] or Decimal('0')
    total_orders = totals['total_orders'] or 0

    _safe_send_email(
        subject=f'Daily summary — {restaurant.name}',
        template_name='owner_daily_summary',
        context={
            'restaurant': restaurant,
            'total_revenue': total_revenue,
            'total_orders': total_orders,
            'period_label': since.strftime('%d %b %Y'),
        },
        recipient_list=[recipient],
    )
    return True
