import logging

from rb.models import Notification, Reservation

logger = logging.getLogger(__name__)


def create_reservation_notification(reservation, event: str):
    """
    Creates in-app notifications for reservation events.
    event: created | confirmed | rejected | cancelled_by_customer | seated | no_show
    """
    messages = {
        'created': (
            f'New reservation from {reservation.guest_name} for {reservation.reservation_date}',
            'owner',
        ),
        'confirmed': (
            f'Your reservation at {reservation.branch.name} is confirmed!',
            'customer',
        ),
        'rejected': (
            f'Reservation rejected: {reservation.rejection_reason or "Please contact the restaurant."}',
            'customer',
        ),
        'cancelled_by_customer': (
            f'Reservation {reservation.reservation_number} was cancelled by guest.',
            'owner',
        ),
        'seated': (
            f'{reservation.guest_name} has been seated.',
            'owner',
        ),
        'no_show': (
            f'No-show recorded for {reservation.reservation_number}.',
            'owner',
        ),
        'completed': (
            f'Your reservation at {reservation.branch.name} is complete. Thank you for dining with us!',
            'customer',
        ),
        'cancelled': (
            f'Your reservation at {reservation.branch.name} was cancelled.',
            'customer',
        ),
    }

    if event not in messages:
        return

    message, recipient_type = messages[event]
    redirect_url = '/restaurant-panel/reservations' if recipient_type == 'owner' else '/reservations'

    if recipient_type == 'customer' and reservation.customer:
        Notification.objects.create(
            user=reservation.customer,
            type=Notification.NotificationType.RESERVATION_UPDATE,
            title='Reservation Update',
            message=message,
            redirect_url=redirect_url,
        )
    elif recipient_type == 'customer':
        # Phone/manual bookings have no linked account — in-app notice cannot be delivered.
        phone = (reservation.guest_phone or '').strip()
        ref = getattr(reservation, 'reservation_number', reservation.pk)
        if event == 'cancelled':
            if phone:
                logger.warning(
                    'In-app cancel notice skipped for %s (no linked customer); '
                    'SMS not yet implemented (guest_phone=%s). Notify guest manually.',
                    ref,
                    phone,
                )
            else:
                logger.warning(
                    'In-app cancel notice skipped for %s (no linked customer, no phone). '
                    'Staff must contact the guest manually.',
                    ref,
                )
    elif recipient_type == 'owner':
        owner = reservation.branch.restaurant.owner
        if owner:
            Notification.objects.create(
                user=owner,
                type=Notification.NotificationType.RESERVATION_CREATED
                if event == 'created'
                else Notification.NotificationType.RESERVATION_UPDATE,
                title='Reservation Alert',
                message=message,
                redirect_url=redirect_url,
            )
            if event == 'created':
                try:
                    from rb.owner_notifications import notify_owner_reservation_email

                    notify_owner_reservation_email(reservation)
                except Exception:
                    pass
