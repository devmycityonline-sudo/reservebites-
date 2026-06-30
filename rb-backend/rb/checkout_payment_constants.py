ONLINE_PAYMENT_METHODS = frozenset({'upi', 'card', 'online'})
OFFLINE_PAYMENT_METHODS = frozenset({'cash', 'cod'})


def reject_direct_online_payment(payment_method: str, context: dict) -> None:
    from rest_framework import serializers

    method = (payment_method or 'cash').strip().lower()
    if method in ONLINE_PAYMENT_METHODS and not context.get('allow_online_payment'):
        raise serializers.ValidationError({
            'payment_method': 'Online payments must use the checkout payment flow.',
        })


class CheckoutOrderType:
    DELIVERY_DINE_IN = 'delivery_dine_in'
    TAKEAWAY = 'takeaway'
    DRIVE_THROUGH = 'drive_through'
    POS = 'pos'

    CHOICES = (
        (DELIVERY_DINE_IN, 'Delivery / Dine-in'),
        (TAKEAWAY, 'Takeaway'),
        (DRIVE_THROUGH, 'Drive-through'),
        (POS, 'POS'),
    )
