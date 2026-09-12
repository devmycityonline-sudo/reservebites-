"""Premium restaurant listing — visibility boost after partner opt-in / approval."""

from __future__ import annotations

from datetime import timedelta

from django.utils import timezone

PREMIUM_LISTING_BADGE = 'Premium'


def get_premium_listing_duration_days() -> int:
    from rb.saas_billing_models import SaaSBillingConfig

    days = int(SaaSBillingConfig.get_solo().premium_listing_duration_days or 30)
    return max(days, 1)


def is_premium_listing_active(restaurant) -> bool:
    tier = getattr(restaurant, 'listing_tier', None) or ''
    if tier != 'premium':
        return False
    until = getattr(restaurant, 'listing_boost_until', None)
    if until is None:
        return True
    return until > timezone.now()


def activate_premium_listing(restaurant, *, duration_days: int | None = None) -> None:
    days = duration_days if duration_days is not None else get_premium_listing_duration_days()
    restaurant.premium_listing_requested = False
    restaurant.listing_tier = restaurant.ListingTier.PREMIUM
    restaurant.listing_boost_until = timezone.now() + timedelta(days=days)
    restaurant.save(
        update_fields=['premium_listing_requested', 'listing_tier', 'listing_boost_until'],
    )


def activate_premium_listing_on_approval(restaurant) -> bool:
    """Activate reserved premium listing when a pending partner is approved."""
    if not getattr(restaurant, 'premium_listing_requested', False):
        return False
    activate_premium_listing(restaurant)
    return True


def request_premium_listing(restaurant) -> None:
    """Owner opt-in — activates immediately when already approved, else queues for approval."""
    restaurant.premium_listing_requested = True
    update_fields = ['premium_listing_requested']
    if (
        restaurant.approval_status == restaurant.ApprovalStatus.APPROVED
        and restaurant.is_active
        and is_premium_listing_active(restaurant) is False
    ):
        activate_premium_listing(restaurant)
        return
    restaurant.save(update_fields=update_fields)


def expire_premium_listings() -> int:
    from rb.models import Restaurant

    now = timezone.now()
    expired_qs = Restaurant.objects.filter(
        listing_tier=Restaurant.ListingTier.PREMIUM,
        listing_boost_until__isnull=False,
        listing_boost_until__lte=now,
    )
    count = expired_qs.count()
    if count:
        expired_qs.update(
            listing_tier=Restaurant.ListingTier.STANDARD,
            listing_boost_until=None,
        )
    return count


def premium_listing_status_payload(restaurant) -> dict:
    active = is_premium_listing_active(restaurant)
    until = getattr(restaurant, 'listing_boost_until', None)
    return {
        'is_active': active,
        'is_requested': bool(getattr(restaurant, 'premium_listing_requested', False)),
        'badge_label': PREMIUM_LISTING_BADGE if active else None,
        'boost_until': until.isoformat() if until else None,
        'duration_days': get_premium_listing_duration_days(),
    }
