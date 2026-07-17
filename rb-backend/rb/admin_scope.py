"""Shared queryset scoping for super-admin and area-admin list views."""

from __future__ import annotations

from django.db.models import Q

from rb.area_admin_utils import _normalized_set
from rb.models import AreaAdmin, Branch, Restaurant, RestaurantStaff, User
from rb.order_models import DeliveryAgentProfile, Order
from rb.permissions import (
    get_branch_queryset_for_admin,
    get_draft_queryset_for_admin,
    get_restaurant_queryset_for_admin,
)
from rb.platform_models import PlatformCoupon, SupportTicket


def restaurant_ids_for_admin(user) -> list[int]:
    return list(get_restaurant_queryset_for_admin(user).values_list('id', flat=True))


def orders_queryset_for_admin(user):
    return (
        Order.objects.filter(restaurant_id__in=restaurant_ids_for_admin(user))
        .select_related('restaurant', 'branch', 'user', 'delivery_agent')
        .order_by('-created_at')
    )


def users_queryset_for_admin(user):
    if user.role == User.Role.SUPER_ADMIN:
        return User.objects.all().order_by('-created_at')

    restaurant_ids = restaurant_ids_for_admin(user)
    if not restaurant_ids:
        return User.objects.none()

    owner_ids = Restaurant.objects.filter(id__in=restaurant_ids).values_list('owner_id', flat=True)
    staff_ids = RestaurantStaff.objects.filter(restaurant_id__in=restaurant_ids).values_list(
        'user_id', flat=True
    )
    customer_ids = (
        Order.objects.filter(restaurant_id__in=restaurant_ids)
        .values_list('user_id', flat=True)
        .distinct()
    )
    delivery_agent_ids = (
        Order.objects.filter(
            restaurant_id__in=restaurant_ids,
            delivery_agent_id__isnull=False,
        )
        .values_list('delivery_agent_id', flat=True)
        .distinct()
    )
    return (
        User.objects.filter(
            Q(id__in=owner_ids)
            | Q(id__in=staff_ids)
            | Q(id__in=customer_ids)
            | Q(id__in=delivery_agent_ids)
        )
        .distinct()
        .order_by('-created_at')
    )


def orders_for_user_in_admin_scope(admin_user, target_user):
    if admin_user.role == User.Role.SUPER_ADMIN:
        return Order.objects.filter(user=target_user)
    return Order.objects.filter(
        user=target_user,
        restaurant_id__in=restaurant_ids_for_admin(admin_user),
    )


def support_tickets_queryset_for_admin(user):
    qs = SupportTicket.objects.select_related(
        'user', 'assigned_to', 'order', 'order__restaurant'
    ).all()
    if user.role == User.Role.SUPER_ADMIN:
        return qs
    # Non-super admins only see tickets explicitly assigned to them.
    return qs.filter(assigned_to_id=user.id)


def support_admins_queryset_for_admin(user):
    """Assignable/listable support admins: full platform for super; same-coverage peers for area admin."""
    qs = User.objects.filter(
        role__in=[User.Role.SUPER_ADMIN, User.Role.AREA_ADMIN],
        is_active=True,
    ).order_by('full_name')
    if user.role == User.Role.SUPER_ADMIN:
        return qs

    try:
        area_admin = user.area_admin_profile
    except AreaAdmin.DoesNotExist:
        return User.objects.none()

    caller_cities = _normalized_set(area_admin.cities)
    caller_states = _normalized_set(area_admin.states)
    if not caller_cities and not caller_states:
        return User.objects.none()

    # Peer area admins whose cities/states overlap caller coverage (same _normalized_set used elsewhere).
    peer_user_ids = []
    for peer in AreaAdmin.objects.select_related('user').filter(
        user__role=User.Role.AREA_ADMIN,
        user__is_active=True,
    ):
        peer_cities = _normalized_set(peer.cities)
        peer_states = _normalized_set(peer.states)
        if (caller_cities & peer_cities) or (caller_states & peer_states):
            peer_user_ids.append(peer.user_id)

    return User.objects.filter(id__in=peer_user_ids).order_by('full_name')


def coupons_queryset_for_admin(user):
    qs = PlatformCoupon.objects.select_related('restaurant').all()
    if user.role == User.Role.SUPER_ADMIN:
        return qs
    restaurant_ids = restaurant_ids_for_admin(user)
    return qs.filter(restaurant_id__in=restaurant_ids)


def delivery_agent_profiles_queryset_for_admin(user):
    qs = DeliveryAgentProfile.objects.select_related('user').order_by('-created_at')
    if user.role == User.Role.SUPER_ADMIN:
        return qs
    try:
        area_admin = user.area_admin_profile
    except AreaAdmin.DoesNotExist:
        return DeliveryAgentProfile.objects.none()

    admin_cities = _normalized_set(area_admin.cities)
    if not admin_cities:
        return DeliveryAgentProfile.objects.none()

    city_q = Q()
    for city in area_admin.cities or []:
        normalized = (city or '').strip()
        if normalized:
            city_q |= Q(city__iexact=normalized)
    if not city_q:
        return DeliveryAgentProfile.objects.none()
    return qs.filter(city_q)


def reservations_queryset_for_admin(user):
    from rb.models import Reservation

    branch_ids = get_branch_queryset_for_admin(user).values_list('id', flat=True)
    return (
        Reservation.objects.filter(branch_id__in=branch_ids)
        .select_related('branch', 'branch__restaurant', 'customer', 'table')
        .order_by('-reservation_date', '-reservation_time', '-id')
    )


def settlements_queryset_for_admin(user):
    from rb.settlement_models import RestaurantSettlement

    restaurant_ids = restaurant_ids_for_admin(user)
    return RestaurantSettlement.objects.filter(restaurant_id__in=restaurant_ids).select_related(
        'restaurant'
    )


__all__ = [
    'coupons_queryset_for_admin',
    'delivery_agent_profiles_queryset_for_admin',
    'get_branch_queryset_for_admin',
    'get_draft_queryset_for_admin',
    'get_restaurant_queryset_for_admin',
    'orders_for_user_in_admin_scope',
    'orders_queryset_for_admin',
    'reservations_queryset_for_admin',
    'restaurant_ids_for_admin',
    'settlements_queryset_for_admin',
    'support_admins_queryset_for_admin',
    'support_tickets_queryset_for_admin',
    'users_queryset_for_admin',
]
