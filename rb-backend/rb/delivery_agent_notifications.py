import logging

from django.conf import settings
from django.db import transaction

from rb.email_service import send_branded_email
from rb.models import Notification, User
from rb.order_models import DeliveryAgent

logger = logging.getLogger(__name__)


def _admin_notification_emails():
    emails = list(
        User.objects.filter(role=User.Role.SUPER_ADMIN)
        .exclude(email__isnull=True)
        .exclude(email='')
        .values_list('email', flat=True)
        .distinct()
    )
    notify = (getattr(settings, 'ADMIN_NOTIFY_EMAIL', '') or '').strip()
    if notify and notify not in emails:
        emails.append(notify)
    if not emails and settings.DEFAULT_FROM_EMAIL:
        emails = [settings.DEFAULT_FROM_EMAIL]
    return emails


def _notify_agent_application_submitted(agent: DeliveryAgent):
    if not agent.user_id:
        return
    Notification.objects.create(
        user=agent.user,
        type=Notification.NotificationType.APPLICATION_APPROVED,
        title='Application submitted',
        message=(
            'Your delivery partner application has been received. '
            'Our team is reviewing your details — we will notify you once approved.'
        ),
        redirect_url='/delivery-agent/dashboard',
    )


def _notify_admins_in_app(agent: DeliveryAgent):
    message = (
        f'New delivery partner application from {agent.city}: '
        f'{agent.name} ({agent.vehicle_type})'
    )
    redirect_url = f'/admin/agents/{agent.pk}'

    for admin_user in User.objects.filter(role=User.Role.SUPER_ADMIN):
        Notification.objects.create(
            user=admin_user,
            type=Notification.NotificationType.NEW_DELIVERY_AGENT_APPLICATION,
            title='New Delivery Agent Application',
            message=message,
            redirect_url=redirect_url,
        )


def _send_agent_registration_email(agent: DeliveryAgent):
    frontend = settings.FRONTEND_URL.rstrip('/')
    agent_email = (agent.email or '').strip()
    if not agent_email:
        return
    try:
        send_branded_email(
            subject='Application received — ReserveBites Delivery Partner',
            template_name='delivery_agent_application_submitted',
            context={
                'recipient_name': agent.name,
                'landing_url': f'{frontend}/delivery-agent',
            },
            recipient_list=[agent_email],
        )
    except Exception:
        logger.exception('Failed to send delivery agent registration email to %s', agent_email)


def _send_admin_registration_email(agent: DeliveryAgent):
    admin_emails = _admin_notification_emails()
    if not admin_emails:
        logger.warning('No admin emails configured for delivery agent %s', agent.pk)
        return
    frontend = settings.FRONTEND_URL.rstrip('/')
    try:
        send_branded_email(
            subject=f'[Action required] New delivery partner: {agent.name}',
            template_name='admin_new_delivery_agent_application',
            context={
                'agent_name': agent.name,
                'agent_email': agent.email,
                'agent_phone': agent.phone,
                'agent_city': agent.city,
                'agent_area': agent.area or '—',
                'vehicle_type': agent.vehicle_type,
                'vehicle_number': agent.vehicle_number or '—',
                'availability_type': agent.availability_type or '—',
                'admin_panel_url': f'{frontend}/admin/agents/{agent.pk}',
            },
            recipient_list=admin_emails,
        )
    except Exception:
        logger.exception(
            'Failed to send admin delivery agent notification for agent %s',
            agent.pk,
        )


def send_delivery_agent_registration_notifications(agent_id: int):
    try:
        agent = DeliveryAgent.objects.get(pk=agent_id)
    except DeliveryAgent.DoesNotExist:
        logger.error('Delivery agent %s not found for notifications', agent_id)
        return

    _send_agent_registration_email(agent)
    _send_admin_registration_email(agent)
    _notify_agent_application_submitted(agent)
    _notify_admins_in_app(agent)


def schedule_delivery_agent_registration_notifications(agent: DeliveryAgent):
    agent_id = agent.pk
    transaction.on_commit(lambda: send_delivery_agent_registration_notifications(agent_id))


def _notify_agent_application_resubmitted(agent: DeliveryAgent):
    if not agent.user_id:
        return
    Notification.objects.create(
        user=agent.user,
        type=Notification.NotificationType.APPLICATION_APPROVED,
        title='Application resubmitted',
        message='Your updated application has been sent for admin review.',
        redirect_url='/delivery-agent/dashboard',
    )


def _notify_admins_application_resubmitted(agent: DeliveryAgent):
    message = (
        f'Rejected delivery partner {agent.name} resubmitted their application '
        f'from {agent.city}.'
    )
    redirect_url = f'/admin/agents/{agent.pk}'
    for admin_user in User.objects.filter(role=User.Role.SUPER_ADMIN):
        Notification.objects.create(
            user=admin_user,
            type=Notification.NotificationType.NEW_DELIVERY_AGENT_APPLICATION,
            title='Delivery Agent Application Resubmitted',
            message=message,
            redirect_url=redirect_url,
        )


def send_delivery_agent_resubmit_notifications(agent_id: int):
    try:
        agent = DeliveryAgent.objects.get(pk=agent_id)
    except DeliveryAgent.DoesNotExist:
        logger.error('Delivery agent %s not found for resubmit notifications', agent_id)
        return
    _notify_agent_application_resubmitted(agent)
    _notify_admins_application_resubmitted(agent)


def schedule_delivery_agent_resubmit_notifications(agent: DeliveryAgent):
    agent_id = agent.pk
    transaction.on_commit(lambda: send_delivery_agent_resubmit_notifications(agent_id))
