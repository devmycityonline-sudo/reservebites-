from decimal import Decimal

from rb.models import User
from rb.order_models import Order
from rb.platform_models import PlatformSettings


COMPLETED_STATUSES = [Order.Status.DELIVERED, Order.Status.COMPLETED]


def commission_rate_for_service(settings, service_type):
    mapping = {
        Order.ServiceType.DELIVERY: settings.commission_delivery,
        Order.ServiceType.DINE_IN: settings.commission_dine_in,
        Order.ServiceType.TAKEAWAY: settings.commission_takeaway,
        Order.ServiceType.DRIVE_THROUGH: settings.commission_drive_through,
    }
    return (mapping.get(service_type, settings.commission_delivery) or Decimal('0')) / Decimal('100')


def average_commission_rate(settings=None):
    settings = settings or PlatformSettings.get_solo()
    rates = [
        settings.commission_delivery,
        settings.commission_dine_in,
        settings.commission_takeaway,
        settings.commission_drive_through,
    ]
    return sum(rates) / Decimal(len(rates)) / Decimal('100')


def get_user_admin_permissions_payload(user):
    from rb.admin_permissions import get_user_admin_permission_codenames

    codenames = sorted(get_user_admin_permission_codenames(user))
    return {
        'permissions': codenames,
        'is_super_admin': user.role == User.Role.SUPER_ADMIN,
    }
