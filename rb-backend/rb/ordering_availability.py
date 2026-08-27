"""Branch ordering availability — operating hours + temporary closure."""

from zoneinfo import ZoneInfo

from django.utils import timezone
from rest_framework import serializers

from rb.restaurant_closure_utils import is_restaurant_temporarily_closed

IST = ZoneInfo('Asia/Kolkata')


def _branch_open_by_operating_hours(branch) -> bool:
    """True when branch is within operating hours (ignores temporary closure)."""
    from rb.operating_hours_utils import is_open_now

    if not branch:
        return False

    hours_map = branch.operating_hours or {}
    if not hours_map:
        hours_map = branch.restaurant.operating_hours or {}
    if not hours_map:
        return True

    now = timezone.now().astimezone(IST)
    return is_open_now(hours_map, now)


def is_branch_open(branch) -> bool:
    """True when branch is active, not temporarily closed, and within operating hours."""
    if not branch or not branch.is_active:
        return False

    if is_restaurant_temporarily_closed(branch.restaurant):
        return False

    return _branch_open_by_operating_hours(branch)


# Backward-compatible alias used across listing/detail serializers.
_is_branch_open = is_branch_open


def _ordering_unavailable_message(*, temporarily_closed: bool, field: str | None) -> str:
    if temporarily_closed:
        base = 'This restaurant is temporarily closed.'
    else:
        base = 'This restaurant is currently closed.'
    if field == 'branch_id':
        return f'{base} You can browse the menu, but ordering is unavailable right now.'
    return f'{base} Ordering is unavailable right now.'


def assert_branch_accepting_customer_orders(branch, *, field: str | None = None) -> None:
    """
    Raise DRF ValidationError when the branch cannot accept customer orders.

    Covers temporary owner closure and outside operating hours.
    """
    if not branch:
        if field:
            raise serializers.ValidationError({field: 'Branch not found.'})
        raise serializers.ValidationError('Branch is required.')

    if not branch.is_active:
        if field:
            raise serializers.ValidationError({field: 'Branch is not active.'})
        raise serializers.ValidationError('Branch is not active.')

    if is_restaurant_temporarily_closed(branch.restaurant):
        message = _ordering_unavailable_message(temporarily_closed=True, field=field)
        if field:
            raise serializers.ValidationError({field: message})
        raise serializers.ValidationError(message)

    if not _branch_open_by_operating_hours(branch):
        message = _ordering_unavailable_message(temporarily_closed=False, field=field)
        if field:
            raise serializers.ValidationError({field: message})
        raise serializers.ValidationError(message)
