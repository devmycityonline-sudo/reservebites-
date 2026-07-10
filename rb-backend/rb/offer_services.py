import re
from decimal import Decimal

from django.utils import timezone

from rb.offer_models import Offer, OfferRedemption
from rb.offer_schedule_utils import offer_is_active_now

OFFER_NOT_AVAILABLE_MESSAGE = "This offer isn't available right now."
OFFER_STACKING_MESSAGE = (
    'Only one offer can be applied per order — remove the current one first.'
)
OFFER_LIMIT_RACE_TOTAL_MESSAGE = (
    'This offer just reached its usage limit — please remove it and try again.'
)
OFFER_LIMIT_RACE_USER_MESSAGE = (
    'This offer just reached your usage limit — please remove it and try again.'
)
PHONE_REQUIRED_FOR_OFFER_MESSAGE = (
    'Phone number is required to apply this offer.'
)


class OfferLimitExceededError(Exception):
    """Raised when authoritative redemption-time cap checks fail under row lock."""

    def __init__(self, message: str):
        self.message = message
        super().__init__(message)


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


def reject_offer_stacking(
    *,
    existing_offer_code: str | None,
    new_offer_code: str | None,
) -> str | None:
    """Return an error message when a second distinct offer is attempted."""
    existing = (existing_offer_code or '').strip()
    new = (new_offer_code or '').strip()
    if not existing or not new:
        return None
    if existing.lower() == new.lower():
        return None
    return OFFER_STACKING_MESSAGE


def build_offer_cart_context(
    *,
    line_items=None,
    cart_items=None,
    menu_item_ids=None,
    category_ids=None,
):
    """
    Build cart context for offer pricing.

    Returns menu_item_ids (legacy repeated-per-unit list), category_ids, quantities,
    and base_prices keyed by menu item id.
    """
    quantities: dict[int, int] = {}
    base_prices: dict[int, Decimal] = {}
    category_ids_out: list[int] = []
    menu_ids_repeated: list[int] = []

    if line_items:
        for line in line_items:
            menu_item = line.get('menu_item')
            if not menu_item:
                continue
            qty = int(line.get('quantity') or 1)
            quantities[menu_item.id] = quantities.get(menu_item.id, 0) + qty
            base_prices[menu_item.id] = _as_decimal(menu_item.base_price)
            if menu_item.category_id:
                category_ids_out.append(menu_item.category_id)
            menu_ids_repeated.extend([menu_item.id] * qty)

    if cart_items:
        for cart_item in cart_items:
            menu_item = cart_item.menu_item
            qty = int(cart_item.quantity or 1)
            quantities[menu_item.id] = quantities.get(menu_item.id, 0) + qty
            base_prices[menu_item.id] = _as_decimal(menu_item.base_price)
            if menu_item.category_id:
                category_ids_out.append(menu_item.category_id)
            menu_ids_repeated.extend([menu_item.id] * qty)

    if menu_item_ids and not quantities:
        for raw_id in menu_item_ids:
            item_id = int(raw_id)
            quantities[item_id] = quantities.get(item_id, 0) + 1
            menu_ids_repeated.append(item_id)

    if category_ids:
        category_ids_out.extend(int(x) for x in category_ids)

    return {
        'menu_item_ids': menu_ids_repeated or [int(x) for x in (menu_item_ids or [])],
        'category_ids': category_ids_out,
        'quantities': quantities,
        'base_prices': base_prices,
    }


def _percentage_or_flat(amount: Decimal, offer: Offer) -> Decimal:
    value = _as_decimal(offer.discount_value)
    if offer.discount_type == Offer.DiscountType.PERCENTAGE:
        return (amount * value / Decimal('100')).quantize(Decimal('0.01'))
    return value


def _resolve_bogo_rules(offer: Offer) -> dict:
    rules = offer.rules if isinstance(offer.rules, dict) else {}
    buy_ids = rules.get('buy_item_ids') or offer.applicable_to or []
    get_ids = rules.get('get_item_ids')
    if get_ids is None or get_ids == []:
        get_ids = buy_ids
    return {
        'buy_item_ids': [int(x) for x in buy_ids],
        'get_item_ids': [int(x) for x in get_ids],
        'buy_quantity': int(rules.get('buy_quantity') or offer.buy_quantity or 1),
        'get_quantity': int(rules.get('get_quantity') or offer.get_quantity or 1),
        'get_discount_percent': int(rules.get('get_discount_percent', 100)),
    }


def _load_base_prices(item_ids: list[int], base_prices: dict[int, Decimal]) -> dict[int, Decimal]:
    resolved = dict(base_prices)
    missing = [item_id for item_id in item_ids if item_id not in resolved]
    if not missing:
        return resolved

    from menu.models import MenuItem

    for menu_item in MenuItem.objects.filter(id__in=missing):
        resolved[menu_item.id] = _as_decimal(menu_item.base_price)
    return resolved


def _calculate_bogo_discount(
    offer: Offer,
    *,
    cart_quantities: dict[int, int],
    base_prices: dict[int, Decimal],
) -> Decimal:
    """
    BOGO discount based on MenuItem.base_price for discounted units.

    Partial buy eligibility yields zero discount (strict threshold) to avoid
    exploitable rounding from awarding fractional sets.
    """
    config = _resolve_bogo_rules(offer)
    buy_ids = config['buy_item_ids']
    get_ids = config['get_item_ids']
    buy_quantity = max(config['buy_quantity'], 1)
    get_quantity = max(config['get_quantity'], 1)
    get_discount_percent = max(min(config['get_discount_percent'], 100), 0)

    if not buy_ids:
        return Decimal('0')

    total_buy_units = sum(cart_quantities.get(item_id, 0) for item_id in buy_ids)
    if total_buy_units < buy_quantity:
        return Decimal('0')

    entitled_get_units = (total_buy_units // buy_quantity) * get_quantity
    if entitled_get_units <= 0:
        return Decimal('0')

    all_item_ids = list(set(get_ids))
    resolved_prices = _load_base_prices(all_item_ids, base_prices)

    get_unit_prices: list[Decimal] = []
    for item_id in get_ids:
        qty = cart_quantities.get(item_id, 0)
        if qty <= 0:
            continue
        unit_price = resolved_prices.get(item_id, Decimal('0'))
        get_unit_prices.extend([unit_price] * qty)

    if not get_unit_prices:
        return Decimal('0')

    get_unit_prices.sort()
    units_to_discount = min(entitled_get_units, len(get_unit_prices))
    discount = Decimal('0')
    discount_rate = Decimal(get_discount_percent) / Decimal('100')
    for unit_price in get_unit_prices[:units_to_discount]:
        discount += unit_price * discount_rate

    return discount.quantize(Decimal('0.01'))


def _cart_has_combo_match(applicable: list[int], cart_menu_item_ids: list[int]) -> bool:
    if not applicable or not cart_menu_item_ids:
        return False
    if not any(item_id in applicable for item_id in cart_menu_item_ids):
        return False

    from menu.models import MenuItem

    combo_ids = set(
        MenuItem.objects.filter(
            id__in=[int(x) for x in applicable],
            item_type=MenuItem.ItemType.COMBO,
        ).values_list('id', flat=True)
    )
    if not combo_ids:
        return False
    return any(item_id in combo_ids for item_id in cart_menu_item_ids)


def compute_offer_discount(
    offer: Offer,
    *,
    subtotal: Decimal,
    delivery_fee: Decimal = Decimal('0'),
    cart_menu_item_ids: list | None = None,
    cart_category_ids: list | None = None,
    cart_quantities: dict[int, int] | None = None,
    base_prices: dict[int, Decimal] | None = None,
    line_items=None,
    cart_items=None,
    service_type: str | None = None,
) -> Decimal:
    """Channel-agnostic offer discount computation."""
    del service_type  # eligibility handled in validate_offer_for_checkout

    subtotal = _as_decimal(subtotal)
    delivery_fee = _as_decimal(delivery_fee)

    if line_items is not None or cart_items is not None:
        context = build_offer_cart_context(
            line_items=line_items,
            cart_items=cart_items,
            menu_item_ids=cart_menu_item_ids,
            category_ids=cart_category_ids,
        )
        cart_menu_item_ids = context['menu_item_ids']
        cart_category_ids = context['category_ids']
        cart_quantities = context['quantities']
        base_prices = context['base_prices']

    cart_menu_item_ids = [int(x) for x in (cart_menu_item_ids or [])]
    cart_category_ids = [int(x) for x in (cart_category_ids or [])]
    cart_quantities = cart_quantities or {}
    base_prices = base_prices or {}

    if not cart_quantities and cart_menu_item_ids:
        for item_id in cart_menu_item_ids:
            cart_quantities[item_id] = cart_quantities.get(item_id, 0) + 1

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
    elif offer.type in (Offer.OfferType.ITEM, Offer.OfferType.COMBO):
        if not applicable or not cart_menu_item_ids:
            return Decimal('0')
        if offer.type == Offer.OfferType.COMBO:
            if not _cart_has_combo_match(applicable, cart_menu_item_ids):
                return Decimal('0')
        elif not any(item_id in applicable for item_id in cart_menu_item_ids):
            return Decimal('0')
        discount = _percentage_or_flat(subtotal, offer)
    elif offer.type == Offer.OfferType.BOGO:
        discount = _calculate_bogo_discount(
            offer,
            cart_quantities=cart_quantities,
            base_prices=base_prices,
        )

    cap = _as_decimal(offer.max_discount_cap)
    if cap > 0 and discount > cap:
        discount = cap
    return discount.quantize(Decimal('0.01'))


def calculate_discount_amount(
    offer: Offer,
    *,
    subtotal: Decimal,
    delivery_fee: Decimal = Decimal('0'),
    cart_menu_item_ids: list | None = None,
    cart_category_ids: list | None = None,
    line_items=None,
    cart_items=None,
    cart_quantities: dict[int, int] | None = None,
    base_prices: dict[int, Decimal] | None = None,
) -> Decimal:
    """Backward-compatible alias for compute_offer_discount."""
    return compute_offer_discount(
        offer,
        subtotal=subtotal,
        delivery_fee=delivery_fee,
        cart_menu_item_ids=cart_menu_item_ids,
        cart_category_ids=cart_category_ids,
        line_items=line_items,
        cart_items=cart_items,
        cart_quantities=cart_quantities,
        base_prices=base_prices,
    )


def normalize_offer_phone(raw: str | None) -> str:
    """Normalize to a 10-digit local phone for per-user offer caps."""
    if not raw:
        return ''
    digits = re.sub(r'\D', '', str(raw).strip())
    if len(digits) < 10:
        return ''
    return digits[-10:]


def _is_synthetic_offer_user(user) -> bool:
    username = getattr(user, 'username', '') or ''
    return username.startswith('kiosk-guest-branch-')


def _should_enforce_per_user_via_user_account(user) -> bool:
    """App customers use the user FK; staff/kiosk synthetic accounts do not."""
    if not user or not getattr(user, 'is_authenticated', False):
        return False
    if _is_synthetic_offer_user(user):
        return False
    from rb.models import User

    return getattr(user, 'role', None) == User.Role.CUSTOMER


def _count_per_user_redemptions(offer: Offer, *, user=None, customer_phone: str | None = None) -> int:
    phone_norm = normalize_offer_phone(customer_phone)
    if phone_norm:
        return OfferRedemption.objects.filter(offer=offer, redeemed_by_phone=phone_norm).count()
    if _should_enforce_per_user_via_user_account(user):
        return OfferRedemption.objects.filter(offer=offer, user=user).count()
    return 0


def _per_user_limit_reached(offer: Offer, *, user=None, customer_phone: str | None = None) -> bool:
    if offer.max_uses_per_user is None:
        return False
    return _count_per_user_redemptions(offer, user=user, customer_phone=customer_phone) >= offer.max_uses_per_user


def offer_applies_to_service(offer: Offer, service_type: str | None) -> bool:
    allowed = list(offer.service_types or [])
    if not allowed:
        return True
    if not service_type:
        return False
    from rb.customer_serializers import normalize_service_type

    normalized = normalize_service_type(service_type)
    return any(normalize_service_type(t) == normalized for t in allowed)


def offer_applies_to_branch(offer: Offer, branch_id: int | None) -> bool:
    """Ensure an offer can be used for the selected branch."""
    if not branch_id:
        return True

    try:
        scoped_branch_ids = [int(x) for x in (offer.branch_ids or []) if int(x) > 0]
    except (TypeError, ValueError):
        return False

    if scoped_branch_ids:
        return int(branch_id) in scoped_branch_ids

    try:
        normalized_ids = [int(x) for x in (offer.applicable_to or []) if int(x) > 0]
    except (TypeError, ValueError):
        return False

    if not normalized_ids:
        return True

    from menu.models import MenuCategory, MenuItem

    if offer.type == Offer.OfferType.CATEGORY:
        return MenuCategory.objects.filter(
            id__in=normalized_ids,
            branch_id=branch_id,
            is_active=True,
            is_disabled_by_admin=False,
        ).exists()

    if offer.type in (Offer.OfferType.ITEM, Offer.OfferType.BOGO):
        return MenuItem.objects.filter(
            id__in=normalized_ids,
            branch_id=branch_id,
            is_active=True,
            is_available=True,
        ).exists()

    if offer.type == Offer.OfferType.COMBO:
        return MenuItem.objects.filter(
            id__in=normalized_ids,
            branch_id=branch_id,
            item_type=MenuItem.ItemType.COMBO,
            is_active=True,
            is_available=True,
        ).exists()

    return (
        MenuItem.objects.filter(
            id__in=normalized_ids,
            branch_id=branch_id,
            is_active=True,
            is_available=True,
        ).exists()
        or MenuCategory.objects.filter(
            id__in=normalized_ids,
            branch_id=branch_id,
            is_active=True,
            is_disabled_by_admin=False,
        ).exists()
    )


def validate_offer_for_checkout(
    offer: Offer,
    *,
    user,
    subtotal,
    delivery_fee=Decimal('0'),
    cart_menu_item_ids=None,
    cart_category_ids=None,
    line_items=None,
    cart_items=None,
    service_type=None,
    customer_phone: str | None = None,
    existing_offer_code: str | None = None,
    offer_code: str | None = None,
):
    errors = []

    stacking_error = reject_offer_stacking(
        existing_offer_code=existing_offer_code,
        new_offer_code=offer_code or offer.code,
    )
    if stacking_error:
        errors.append(stacking_error)

    if not offer_is_active_now(offer):
        errors.append(OFFER_NOT_AVAILABLE_MESSAGE)
    if not offer_applies_to_service(offer, service_type):
        errors.append('This offer is not valid for your order type.')
    if offer.max_total_uses is not None and offer.total_used_count >= offer.max_total_uses:
        errors.append('This offer has reached its usage limit.')

    if offer.max_uses_per_user is not None:
        phone_norm = normalize_offer_phone(customer_phone)
        if phone_norm:
            if _per_user_limit_reached(offer, customer_phone=phone_norm):
                errors.append('You have already used this offer the maximum number of times.')
        elif _should_enforce_per_user_via_user_account(user):
            if _per_user_limit_reached(offer, user=user):
                errors.append('You have already used this offer the maximum number of times.')
        else:
            errors.append(PHONE_REQUIRED_FOR_OFFER_MESSAGE)

    subtotal_dec = _as_decimal(subtotal)
    min_order = _as_decimal(offer.min_order_value)
    if min_order and subtotal_dec < min_order:
        errors.append(f'Minimum order value of ₹{min_order:.0f} required.')

    discount = compute_offer_discount(
        offer,
        subtotal=subtotal_dec,
        delivery_fee=_as_decimal(delivery_fee),
        cart_menu_item_ids=cart_menu_item_ids,
        cart_category_ids=cart_category_ids,
        line_items=line_items,
        cart_items=cart_items,
        service_type=service_type,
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


def record_offer_redemption(
    offer: Offer,
    user,
    order,
    *,
    customer_phone: str | None = None,
) -> None:
    from django.db import transaction
    from django.db.models import F

    phone_norm = normalize_offer_phone(customer_phone)

    with transaction.atomic():
        locked = Offer.objects.select_for_update().get(pk=offer.pk)
        if locked.max_total_uses is not None and locked.total_used_count >= locked.max_total_uses:
            raise OfferLimitExceededError(OFFER_LIMIT_RACE_TOTAL_MESSAGE)

        if locked.max_uses_per_user is not None:
            if phone_norm:
                if _per_user_limit_reached(locked, customer_phone=phone_norm):
                    raise OfferLimitExceededError(OFFER_LIMIT_RACE_USER_MESSAGE)
            elif _should_enforce_per_user_via_user_account(user):
                if _per_user_limit_reached(locked, user=user):
                    raise OfferLimitExceededError(OFFER_LIMIT_RACE_USER_MESSAGE)
            else:
                raise OfferLimitExceededError(PHONE_REQUIRED_FOR_OFFER_MESSAGE)

        # Known limitation: app redemptions use user FK; POS/Kiosk use redeemed_by_phone.
        # The same person could redeem on app and again at a counter with a different phone.
        OfferRedemption.objects.create(
            offer=locked,
            user=user,
            order=order,
            redeemed_by_phone=phone_norm or None,
        )
        Offer.objects.filter(pk=locked.pk).update(
            total_used_count=F('total_used_count') + 1,
        )
        if not order.offer_id:
            order.offer = locked
            order.offer_code = locked.code
            order.save(update_fields=['offer', 'offer_code'])


def apply_offer_redemption_at_checkout(
    offer: Offer,
    user,
    order,
    *,
    customer_phone: str | None = None,
) -> None:
    """Record redemption at checkout; map authoritative cap failures to API errors."""
    try:
        record_offer_redemption(offer, user, order, customer_phone=customer_phone)
    except OfferLimitExceededError as exc:
        from rest_framework import serializers

        raise serializers.ValidationError({'offer_code': exc.message}) from exc


def collect_menu_ids_from_line_items(line_items) -> tuple[list[int], list[int]]:
    context = build_offer_cart_context(line_items=line_items)
    return context['menu_item_ids'], context['category_ids']


def resolve_offer_for_order(
    offer_code: str,
    *,
    user,
    restaurant_id,
    subtotal,
    delivery_fee=Decimal('0'),
    line_items=None,
    menu_item_ids=None,
    category_ids=None,
    service_type=None,
    customer_phone: str | None = None,
    existing_offer_code: str | None = None,
):
    """
    Validate an offer code for checkout. Returns (offer, discount_amount, free_delivery).
    Raises ValueError with message on invalid code or failed validation.
    """
    code = (offer_code or '').strip()
    if not code:
        return None, Decimal('0'), False

    offer = Offer.objects.filter(
        restaurant_id=restaurant_id,
        code__iexact=code,
    ).first()
    if not offer:
        raise ValueError('Invalid offer code.')

    if menu_item_ids is None and category_ids is None and line_items is not None:
        menu_item_ids, category_ids = collect_menu_ids_from_line_items(line_items)

    result = validate_offer_for_checkout(
        offer,
        user=user,
        subtotal=subtotal,
        delivery_fee=delivery_fee,
        cart_menu_item_ids=menu_item_ids or [],
        cart_category_ids=category_ids or [],
        line_items=line_items,
        service_type=service_type,
        customer_phone=customer_phone,
        existing_offer_code=existing_offer_code,
        offer_code=code,
    )
    if not result['valid']:
        raise ValueError(result['errors'][0] if result['errors'] else 'Invalid offer code.')

    return offer, result['discount_amount'], result['free_delivery']
