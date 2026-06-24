from decimal import Decimal

from django.utils import timezone

from rb.offer_models import Offer, OfferRedemption


def _as_decimal(value) -> Decimal:
    if value is None:
        return Decimal('0')
    if isinstance(value, Decimal):
        return value
    return Decimal(str(value))


def get_offer_status(offer: Offer) -> str:
    now = timezone.now()
    if now > offer.end_date:
        return 'expired'
    if not offer.is_active:
        return 'inactive'
    if now < offer.start_date:
        return 'scheduled'
    return 'active'


def format_discount_label(offer: Offer) -> str:
    if offer.type == Offer.OfferType.FREE_DELIVERY:
        return 'Free Delivery'
    if offer.type == Offer.OfferType.BOGO:
        buy = offer.buy_quantity or 1
        get = offer.get_quantity or 1
        return f'Buy {buy} Get {get}'
    if offer.discount_type == Offer.DiscountType.PERCENTAGE:
        return f'{offer.discount_value:.0f}%'
    return f'₹{offer.discount_value:.0f}'


def calculate_discount_amount(
    offer: Offer,
    *,
    subtotal: Decimal,
    delivery_fee: Decimal = Decimal('0'),
    cart_menu_item_ids: list | None = None,
    cart_category_ids: list | None = None,
) -> Decimal:
    subtotal = _as_decimal(subtotal)
    delivery_fee = _as_decimal(delivery_fee)
    cart_menu_item_ids = [int(x) for x in (cart_menu_item_ids or [])]
    cart_category_ids = [int(x) for x in (cart_category_ids or [])]
    applicable = [int(x) for x in (offer.applicable_to or [])]

    discount = Decimal('0')

    if offer.type == Offer.OfferType.FREE_DELIVERY:
        min_order = _as_decimal(offer.min_order_value)
        if min_order and subtotal < min_order:
            return Decimal('0')
        return delivery_fee

    if offer.type in (Offer.OfferType.MIN_ORDER, Offer.OfferType.FLAT):
        min_order = _as_decimal(offer.min_order_value)
        if min_order and subtotal < min_order:
            return Decimal('0')
        discount = _percentage_or_flat(subtotal, offer)
    elif offer.type == Offer.OfferType.CATEGORY:
        if not applicable or not cart_category_ids:
            return Decimal('0')
        if not any(cat_id in applicable for cat_id in cart_category_ids):
            return Decimal('0')
        discount = _percentage_or_flat(subtotal, offer)
    elif offer.type == Offer.OfferType.ITEM:
        if not applicable or not cart_menu_item_ids:
            return Decimal('0')
        if not any(item_id in applicable for item_id in cart_menu_item_ids):
            return Decimal('0')
        discount = _percentage_or_flat(subtotal, offer)
    elif offer.type == Offer.OfferType.BOGO:
        if not applicable or not cart_menu_item_ids:
            return Decimal('0')
        if not any(item_id in applicable for item_id in cart_menu_item_ids):
            return Decimal('0')
        discount = _percentage_or_flat(subtotal, offer)

    cap = _as_decimal(offer.max_discount_cap)
    if cap > 0 and discount > cap:
        discount = cap
    return discount.quantize(Decimal('0.01'))


def _percentage_or_flat(amount: Decimal, offer: Offer) -> Decimal:
    value = _as_decimal(offer.discount_value)
    if offer.discount_type == Offer.DiscountType.PERCENTAGE:
        return (amount * value / Decimal('100')).quantize(Decimal('0.01'))
    return value


def offer_applies_to_service(offer: Offer, service_type: str | None) -> bool:
    allowed = list(offer.service_types or [])
    if not allowed:
        return True
    if not service_type:
        return True
    from rb.customer_serializers import normalize_service_type

    normalized = normalize_service_type(service_type)
    return any(normalize_service_type(t) == normalized for t in allowed)


def validate_offer_for_checkout(
    offer: Offer,
    *,
    user,
    subtotal,
    delivery_fee=Decimal('0'),
    cart_menu_item_ids=None,
    cart_category_ids=None,
    service_type=None,
):
    now = timezone.now()
    errors = []

    if not offer.is_active:
        errors.append('This offer is not active.')
    if now < offer.start_date:
        errors.append('This offer is not valid yet.')
    if now > offer.end_date:
        errors.append('This offer has expired.')
    if not offer_applies_to_service(offer, service_type):
        errors.append('This offer is not valid for your order type.')
    if offer.max_total_uses is not None and offer.total_used_count >= offer.max_total_uses:
        errors.append('This offer has reached its usage limit.')

    if user and user.is_authenticated and offer.max_uses_per_user is not None:
        user_uses = OfferRedemption.objects.filter(offer=offer, user=user).count()
        if user_uses >= offer.max_uses_per_user:
            errors.append('You have already used this offer the maximum number of times.')

    subtotal_dec = _as_decimal(subtotal)
    min_order = _as_decimal(offer.min_order_value)
    if min_order and subtotal_dec < min_order:
        errors.append(f'Minimum order value of ₹{min_order:.0f} required.')

    discount = calculate_discount_amount(
        offer,
        subtotal=subtotal_dec,
        delivery_fee=_as_decimal(delivery_fee),
        cart_menu_item_ids=cart_menu_item_ids,
        cart_category_ids=cart_category_ids,
    )

    if offer.type != Offer.OfferType.FREE_DELIVERY and discount <= 0:
        if not errors:
            errors.append('This offer does not apply to your cart.')

    return {
        'valid': len(errors) == 0,
        'errors': errors,
        'discount_amount': discount,
        'free_delivery': offer.type == Offer.OfferType.FREE_DELIVERY and discount > 0,
    }
