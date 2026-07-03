from __future__ import annotations

from decimal import Decimal, ROUND_DOWN

from django.utils import timezone

from rb.loyalty_models import LoyaltyCampaign
from rb.order_models import Order

TERMINAL_EARN_STATUSES = {
    Order.Status.DELIVERED,
    Order.Status.COMPLETED,
    Order.Status.PICKED_UP,
}


def customer_has_prior_completed_order(user, *, exclude_order_id: int | None = None) -> bool:
    qs = Order.objects.filter(user=user, status__in=TERMINAL_EARN_STATUSES)
    if exclude_order_id:
        qs = qs.exclude(pk=exclude_order_id)
    return qs.exists()


def campaign_is_eligible(campaign: LoyaltyCampaign, user, order: Order | None) -> bool:
    if campaign.eligibility_rule == LoyaltyCampaign.EligibilityRule.FIRST_COMPLETED_ORDER:
        if not user or not order:
            return False
        return not customer_has_prior_completed_order(user, exclude_order_id=order.pk)
    return True


def get_active_campaigns(*, on_date=None) -> list[LoyaltyCampaign]:
    on_date = on_date or timezone.localdate()
    return list(
        LoyaltyCampaign.objects.filter(
            is_active=True,
            start_date__lte=on_date,
            end_date__gte=on_date,
        ).order_by('-bonus_value', '-created_at')
    )


def calculate_points_with_campaign(
    base_points: int,
    tier_multiplier: Decimal,
    *,
    user,
    order: Order | None,
) -> tuple[int, LoyaltyCampaign | None]:
    if base_points <= 0:
        return 0, None

    tiered_points = int(
        (Decimal(base_points) * tier_multiplier).to_integral_value(rounding=ROUND_DOWN)
    )
    best_total = tiered_points
    best_campaign: LoyaltyCampaign | None = None

    for campaign in get_active_campaigns():
        if not campaign_is_eligible(campaign, user, order):
            continue

        if campaign.bonus_type == LoyaltyCampaign.BonusType.MULTIPLIER:
            total = int(
                (Decimal(base_points) * tier_multiplier * campaign.bonus_value).to_integral_value(
                    rounding=ROUND_DOWN
                )
            )
        else:
            total = tiered_points + int(campaign.bonus_value)

        if total > best_total:
            best_total = total
            best_campaign = campaign

    return max(best_total, 0), best_campaign
