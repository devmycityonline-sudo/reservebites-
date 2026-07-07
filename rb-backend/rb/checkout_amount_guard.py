"""Checkout payment amount guards — prevent fulfilling at a stale total."""

from __future__ import annotations

from decimal import Decimal

from rest_framework import serializers

# Allow one-paisa rounding drift between session snapshot and recomputed cart total.
CHECKOUT_AMOUNT_TOLERANCE = Decimal('0.01')

CART_TOTAL_CHANGED_MESSAGE = (
    'Cart total changed since payment was initiated. Please refresh your cart and try again.'
)


def checkout_amounts_match(expected: Decimal, stored: Decimal) -> bool:
    return abs(Decimal(expected) - Decimal(stored)) <= CHECKOUT_AMOUNT_TOLERANCE


def assert_checkout_amount_matches(expected: Decimal, stored: Decimal) -> None:
    if checkout_amounts_match(expected, stored):
        return
    raise serializers.ValidationError({
        'cart_total_changed': CART_TOTAL_CHANGED_MESSAGE,
        'detail': CART_TOTAL_CHANGED_MESSAGE,
    })


def is_cart_total_changed_error(exc: serializers.ValidationError) -> bool:
    detail = exc.detail
    if isinstance(detail, dict) and detail.get('cart_total_changed'):
        return True
    text = str(detail).lower()
    return 'cart total changed' in text or 'changed since payment' in text
