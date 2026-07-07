"""Auto-dispatch delivery orders to online agents (DEL-06 v1)."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Optional

from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from rb.order_models import DeliveryAgentProfile, Order


ACTIVE_DELIVERY_STATUSES = (
    Order.Status.PICKED_UP,
    Order.Status.OUT_FOR_DELIVERY,
)


def _normalize_location_text(value: str) -> str:
    return (value or '').strip().lower()


def get_order_delivery_zone(order: Order) -> tuple[str, str]:
    addr = order.delivery_address
    if addr:
        return addr.city or '', addr.area or ''
    branch = getattr(order, 'branch', None)
    if branch:
        return branch.city or '', ''
    return '', ''


def cities_match(agent_city: str, order_city: str) -> bool:
    agent_n = _normalize_location_text(agent_city)
    order_n = _normalize_location_text(order_city)
    if not agent_n or not order_n:
        return False
    return agent_n in order_n or order_n in agent_n


def areas_match(agent_areas: list, order_area: str) -> bool:
    normalized_areas = [
        _normalize_location_text(str(area))
        for area in (agent_areas or [])
        if str(area).strip()
    ]
    if not normalized_areas:
        return True
    order_n = _normalize_location_text(order_area)
    if not order_n:
        return False
    return any(area in order_n or order_n in area for area in normalized_areas)


def agent_matches_order_zone(profile: DeliveryAgentProfile, order: Order) -> bool:
    order_city, order_area = get_order_delivery_zone(order)
    if not cities_match(profile.city, order_city):
        return False
    return areas_match(profile.areas, order_area)


def agent_is_eligible_for_dispatch(profile: DeliveryAgentProfile) -> bool:
    if profile.approval_status != DeliveryAgentProfile.ApprovalStatus.APPROVED:
        return False
    if not profile.is_online:
        return False
    user = profile.user
    if not user.is_active:
        return False
    return True


def count_active_deliveries(agent_user_id: int) -> int:
    return Order.objects.filter(
        delivery_agent_id=agent_user_id,
        status__in=ACTIVE_DELIVERY_STATUSES,
    ).count()


def zone_filter_for_agent(profile: DeliveryAgentProfile) -> Q:
    city = (profile.city or '').strip()
    if not city:
        return Q(pk__in=[])

    city_q = Q(delivery_address__city__icontains=city) | (
        Q(delivery_address__isnull=True) & Q(branch__city__icontains=city)
    )
    areas = [str(area).strip() for area in (profile.areas or []) if str(area).strip()]
    if not areas:
        return city_q

    area_q = Q()
    for area in areas:
        area_q |= Q(delivery_address__area__icontains=area)
    return city_q & area_q


def _eligible_profiles_for_order(order: Order) -> list[DeliveryAgentProfile]:
    order_city, _ = get_order_delivery_zone(order)
    if not order_city.strip():
        return []

    base_qs = (
        DeliveryAgentProfile.objects.select_related('user')
        .filter(
            approval_status=DeliveryAgentProfile.ApprovalStatus.APPROVED,
            is_online=True,
            user__is_active=True,
        )
    )
    return [
        profile
        for profile in base_qs
        if agent_matches_order_zone(profile, order)
    ]


@dataclass(frozen=True)
class DispatchResult:
    assigned: bool = False
    skipped: bool = False
    reason: str = ''
    agent_user_id: Optional[int] = None


def _assign_order_to_agent(order: Order, profile: DeliveryAgentProfile) -> DispatchResult:
    if not agent_is_eligible_for_dispatch(profile):
        return DispatchResult(assigned=False, reason='agent_not_eligible')

    if not agent_matches_order_zone(profile, order):
        return DispatchResult(assigned=False, reason='agent_zone_mismatch')

    old_status = order.status
    now = timezone.now()
    order.delivery_agent = profile.user
    order.status = Order.Status.PICKED_UP
    order.assigned_at = now
    order.picked_up_at = now
    order.save(
        update_fields=[
            'delivery_agent',
            'status',
            'assigned_at',
            'picked_up_at',
            'updated_at',
        ]
    )

    from rb.takeaway_services import log_order_status_change

    log_order_status_change(
        order,
        old_status,
        order.status,
        changed_by=profile.user,
    )
    return DispatchResult(assigned=True, agent_user_id=profile.user_id)


@transaction.atomic
def try_auto_dispatch_delivery_order(
    order: Order | int,
    *,
    already_locked: bool = False,
) -> DispatchResult:
    """
    Assign a READY, unassigned delivery order to the best eligible online agent.

    Uses select_for_update on the order (and candidate agent profiles) to avoid
    double-assignment under concurrent READY transitions.
    """
    if isinstance(order, int):
        qs = Order.objects.select_for_update().select_related('delivery_address', 'branch')
        order = qs.get(pk=order)
    elif not already_locked:
        order = (
            Order.objects.select_for_update()
            .select_related('delivery_address', 'branch')
            .get(pk=order.pk)
        )
    else:
        if order.delivery_address_id and not hasattr(order, '_delivery_address_cache'):
            order = (
                Order.objects.select_for_update()
                .select_related('delivery_address', 'branch')
                .get(pk=order.pk)
            )
        elif not hasattr(order, 'branch'):
            order = (
                Order.objects.select_for_update()
                .select_related('delivery_address', 'branch')
                .get(pk=order.pk)
            )

    if order.service_type != Order.ServiceType.DELIVERY:
        return DispatchResult(skipped=True, reason='not_delivery')
    if order.status != Order.Status.READY:
        return DispatchResult(skipped=True, reason='not_ready')
    if order.delivery_agent_id:
        return DispatchResult(skipped=True, reason='already_assigned')

    candidates = _eligible_profiles_for_order(order)
    if not candidates:
        return DispatchResult(assigned=False, reason='no_eligible_agent')

    ranked: list[tuple[int, int, DeliveryAgentProfile]] = []
    for profile in candidates:
        ranked.append((count_active_deliveries(profile.user_id), profile.pk, profile))
    ranked.sort(key=lambda row: (row[0], row[1]))

    for _, _, profile in ranked:
        locked_profile = (
            DeliveryAgentProfile.objects.select_for_update()
            .select_related('user')
            .get(pk=profile.pk)
        )
        if not agent_is_eligible_for_dispatch(locked_profile):
            continue
        if not agent_matches_order_zone(locked_profile, order):
            continue

        order.refresh_from_db(fields=['status', 'delivery_agent_id', 'service_type'])
        if order.delivery_agent_id or order.status != Order.Status.READY:
            return DispatchResult(skipped=True, reason='order_taken')

        return _assign_order_to_agent(order, locked_profile)

    return DispatchResult(assigned=False, reason='no_eligible_agent')


def maybe_auto_dispatch_after_ready(order: Order, *, already_locked: bool = False) -> DispatchResult:
    """Invoke auto-dispatch when an order has just transitioned to READY."""
    if order.service_type != Order.ServiceType.DELIVERY:
        return DispatchResult(skipped=True, reason='not_delivery')
    if order.status != Order.Status.READY:
        return DispatchResult(skipped=True, reason='not_ready')
    return try_auto_dispatch_delivery_order(order, already_locked=already_locked)
