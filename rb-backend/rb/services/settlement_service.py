"""Weekly restaurant settlement generation and payout helpers."""

from __future__ import annotations

import logging
from datetime import date, datetime, timedelta
from decimal import Decimal

from django.db import transaction
from django.utils import timezone

from rb.models import Branch, Restaurant
from rb.order_models import Order
from rb.settlement_models import PayoutBankDetail, RestaurantSettlement, SettlementOrderLink, week_bounds_for

logger = logging.getLogger(__name__)

# Fallback only when Restaurant.commission_rate is missing/null (going-forward settlements).
PLATFORM_COMMISSION_RATE_PERCENT = Decimal('15.00')


def commission_rate_for_restaurant(restaurant: Restaurant) -> Decimal:
    """Flat restaurant settlement rate; not PlatformSettings per-service rates."""
    rate = getattr(restaurant, 'commission_rate', None)
    if rate is None:
        logger.warning(
            'Restaurant id=%s name=%r missing commission_rate; '
            'falling back to %s%% for settlement generation',
            restaurant.pk,
            getattr(restaurant, 'name', ''),
            PLATFORM_COMMISSION_RATE_PERCENT,
        )
        return PLATFORM_COMMISSION_RATE_PERCENT
    return Decimal(rate)

COMPLETED_STATUSES = (
    Order.Status.DELIVERED,
    Order.Status.PICKED_UP,
    Order.Status.COMPLETED,
)


def settlement_base_for_order(order: Order) -> Decimal:
    """Restaurant commission base — excludes platform fee / platform GST.

    Prefer ``restaurant_revenue`` (set at checkout). Legacy rows fall back to
    subtotal − restaurant-funded discount + restaurant tax.
    """
    revenue = Decimal(str(getattr(order, 'restaurant_revenue', None) or 0))
    if revenue > 0:
        return _quantize_money(revenue)
    return _quantize_money(
        Decimal(str(order.subtotal or 0))
        - Decimal(str(getattr(order, 'restaurant_funded_discount', None) or 0))
        + Decimal(str(getattr(order, 'restaurant_tax_amount', None) or 0))
    )


def _quantize_money(value: Decimal) -> Decimal:
    return value.quantize(Decimal('0.01'))


def mask_account_number(account_number: str | None) -> str:
    raw = (account_number or '').strip()
    if len(raw) <= 4:
        return raw
    return f"{'*' * (len(raw) - 4)}{raw[-4:]}"


def get_order_completed_at(order: Order) -> datetime | None:
    if order.delivered_at:
        return order.delivered_at
    if order.picked_up_at:
        return order.picked_up_at
    if order.status in COMPLETED_STATUSES:
        return order.updated_at
    return None


def snapshot_bank_details(restaurant: Restaurant) -> dict:
    payout, _ = PayoutBankDetail.objects.get_or_create(
        restaurant=restaurant,
        defaults={
            'account_holder_name': restaurant.account_holder_name or '',
            'account_number': restaurant.bank_account_number or '',
            'ifsc_code': restaurant.ifsc_code or '',
            'bank_name': restaurant.bank_name or '',
        },
    )
    return {
        'account_holder_name': payout.account_holder_name,
        'account_number_masked': mask_account_number(payout.account_number),
        'ifsc_code': payout.ifsc_code,
        'bank_name': payout.bank_name,
        'branch_name': payout.branch_name,
        'upi_id': payout.upi_id,
        'is_verified': payout.is_verified,
    }


def qualifying_orders_for_week(
    restaurant: Restaurant,
    week_start: date,
    week_end: date,
    *,
    branch: Branch | None = None,
):
    """Orders completed within the week window, optionally scoped to one branch."""
    qs = Order.objects.filter(
        restaurant=restaurant,
        status__in=COMPLETED_STATUSES,
    ).select_related('branch')
    if branch is not None:
        qs = qs.filter(branch=branch)

    order_ids = []
    for order in qs.iterator():
        completed_at = get_order_completed_at(order)
        if completed_at is None:
            continue
        completed_date = timezone.localtime(completed_at).date()
        if week_start <= completed_date <= week_end:
            order_ids.append(order.id)
    return Order.objects.filter(id__in=order_ids).order_by('id')


@transaction.atomic
def generate_settlement_for_branch(
    restaurant: Restaurant,
    branch: Branch,
    week_start: date,
    week_end: date,
    *,
    refresh_pending: bool = True,
) -> RestaurantSettlement | None:
    if restaurant.approved_at and week_start < restaurant.approved_at.date():
        return None  # skip pre-approval weeks

    orders_qs = qualifying_orders_for_week(
        restaurant,
        week_start,
        week_end,
        branch=branch,
    )
    order_count = orders_qs.count()
    existing_settlement = RestaurantSettlement.objects.filter(
        restaurant=restaurant,
        branch=branch,
        week_start=week_start,
        week_end=week_end,
    ).first()
    if order_count == 0 and existing_settlement is None:
        return None  # no orders, no record needed

    gross = _quantize_money(
        sum((settlement_base_for_order(order) for order in orders_qs), Decimal('0')),
    )
    commission_rate = commission_rate_for_restaurant(restaurant)
    commission_amount = _quantize_money(gross * commission_rate / Decimal('100'))
    net_payout = _quantize_money(gross - commission_amount)
    bank_snapshot = snapshot_bank_details(restaurant)

    settlement, created = RestaurantSettlement.objects.get_or_create(
        restaurant=restaurant,
        branch=branch,
        week_start=week_start,
        week_end=week_end,
        defaults={
            'order_count': order_count,
            'gross_revenue': gross,
            'commission_rate': commission_rate,
            'commission_amount': commission_amount,
            'net_payout': net_payout,
            'bank_account_snapshot': bank_snapshot,
        },
    )

    if not created and refresh_pending and settlement.status == RestaurantSettlement.Status.PENDING:
        settlement.order_count = order_count
        settlement.gross_revenue = gross
        settlement.commission_rate = commission_rate
        settlement.commission_amount = commission_amount
        settlement.net_payout = net_payout
        settlement.bank_account_snapshot = bank_snapshot
        settlement.save(
            update_fields=[
                'order_count',
                'gross_revenue',
                'commission_rate',
                'commission_amount',
                'net_payout',
                'bank_account_snapshot',
                'updated_at',
            ]
        )
        SettlementOrderLink.objects.filter(settlement=settlement).delete()

    if created or (refresh_pending and settlement.status == RestaurantSettlement.Status.PENDING):
        SettlementOrderLink.objects.bulk_create(
            [SettlementOrderLink(settlement=settlement, order=order) for order in orders_qs],
            ignore_conflicts=True,
        )

    return settlement


def generate_weekly_settlements_for_all(week_start: date | None = None) -> list[RestaurantSettlement]:
    if week_start is None:
        week_start, week_end = week_bounds_for(timezone.localdate())
    else:
        week_end = week_start + timedelta(days=6)

    restaurants = Restaurant.objects.filter(
        is_active=True,
        approval_status='approved',
    ).prefetch_related('branches')
    results = []
    for restaurant in restaurants:
        branches = restaurant.branches.filter(is_active=True)
        if not branches.exists():
            continue
        for branch in branches:
            settlement = generate_settlement_for_branch(
                restaurant, branch, week_start, week_end,
            )
            if settlement is not None:
                results.append(settlement)
    return results


def sync_branch_settlements(
    restaurant: Restaurant,
    branch: Branch,
    weeks_back: int = 8,
) -> list[RestaurantSettlement]:
    """Backfill recent weeks for a single branch — used by owner list view."""
    today = timezone.localdate()
    current_start, _ = week_bounds_for(today)
    settlements = []
    for offset in range(weeks_back):
        week_start = current_start - timedelta(weeks=offset)
        week_end = week_start + timedelta(days=6)
        if restaurant.approved_at and week_start < restaurant.approved_at.date():
            continue  # skip pre-approval weeks
        settlement = generate_settlement_for_branch(
            restaurant, branch, week_start, week_end,
        )
        if settlement is not None:
            settlements.append(settlement)
    return settlements


def sync_restaurant_settlements(restaurant, weeks_back: int = 8):
    """Backfill recent weeks for all active branches on a restaurant."""
    branches = restaurant.branches.filter(is_active=True)
    settlements = []
    for branch in branches:
        settlements.extend(sync_branch_settlements(restaurant, branch, weeks_back=weeks_back))
    return settlements
