from datetime import timedelta
from decimal import Decimal, ROUND_DOWN

from django.db import transaction
from django.db.models import Sum
from django.utils import timezone

from rb.loyalty_campaign_services import calculate_points_with_campaign
from rb.business_timezone import business_localdate, filter_on_business_date
from rb.loyalty_config_services import (
    expiry_cutoff,
    expiry_delta_for_config,
    get_loyalty_expiry_config,
    get_loyalty_program_config,
    get_loyalty_redemption_config,
)
from rb.loyalty_models import (
    LoyaltyAdjustmentLog,
    LoyaltyProgramConfig,
    LoyaltyTierConfig,
    LoyaltyTransaction,
)
from rb.loyalty_notifications import (
    notify_loyalty_admin_adjustment,
    notify_loyalty_birthday_bonus,
    notify_loyalty_points_earned,
    notify_loyalty_points_redeemed,
    notify_loyalty_tier_upgraded,
)
from rb.models import CustomerProfile, Notification
from rb.order_models import Order


class LoyaltyRedemptionError(Exception):
    def __init__(self, message: str):
        self.message = message
        super().__init__(message)


class LoyaltyAdjustmentError(Exception):
    def __init__(self, message: str):
        self.message = message
        super().__init__(message)


EARN_STATUSES_BY_SERVICE: dict[str, set[str]] = {
    Order.ServiceType.DELIVERY: {Order.Status.DELIVERED, Order.Status.COMPLETED},
    Order.ServiceType.TAKEAWAY: {Order.Status.PICKED_UP, Order.Status.COMPLETED},
    Order.ServiceType.DRIVE_THROUGH: {Order.Status.PICKED_UP, Order.Status.COMPLETED},
    Order.ServiceType.DINE_IN: {Order.Status.COMPLETED},
}


def get_active_tier_configs() -> list[LoyaltyTierConfig]:
    return list(
        LoyaltyTierConfig.objects.filter(is_active=True).order_by(
            '-lifetime_points_threshold',
            '-display_order',
        )
    )


def resolve_tier_for_lifetime_points(lifetime_points: int) -> LoyaltyTierConfig | None:
    configs = get_active_tier_configs()
    if not configs:
        return None
    for config in configs:
        if lifetime_points >= config.lifetime_points_threshold:
            return config
    return configs[-1]


def get_tier_multiplier_for_profile(profile: CustomerProfile) -> Decimal:
    tier = resolve_tier_for_lifetime_points(profile.lifetime_points_earned)
    if tier is None:
        return Decimal('1.00')
    return tier.multiplier


def order_net_subtotal(order: Order) -> Decimal:
    subtotal = order.subtotal or Decimal('0')
    discount = order.discount_amount or Decimal('0')
    net = subtotal - discount
    return net if net > Decimal('0') else Decimal('0')


def order_earn_base_amount(order: Order) -> Decimal:
    program = get_loyalty_program_config()
    if program.earn_base == LoyaltyProgramConfig.EarnBase.TOTAL_INCL_DELIVERY_TAX:
        subtotal = order.subtotal or Decimal('0')
        discount = order.discount_amount or Decimal('0')
        delivery = order.delivery_fee or Decimal('0')
        tax = order.tax_amount or Decimal('0')
        total = subtotal - discount + delivery + tax
        return total if total > Decimal('0') else Decimal('0')
    return order_net_subtotal(order)


def _calculate_earn_points_raw(order: Order, profile: CustomerProfile) -> int:
    program = get_loyalty_program_config()
    if not program.is_enabled:
        return 0

    earn_base_amount = order_earn_base_amount(order)
    if earn_base_amount < program.minimum_order_value_to_earn:
        return 0
    if earn_base_amount <= 0:
        return 0
    if program.points_per_currency_unit <= 0:
        return 0

    base_points = int(
        (earn_base_amount / program.points_per_currency_unit).to_integral_value(rounding=ROUND_DOWN)
    )
    if base_points <= 0:
        return 0

    multiplier = get_tier_multiplier_for_profile(profile)
    earned, _campaign = calculate_points_with_campaign(
        base_points,
        multiplier,
        user=order.user,
        order=order,
    )
    return max(earned, 0)


def calculate_earn_points(order: Order, profile: CustomerProfile) -> int:
    raw_points = _calculate_earn_points_raw(order, profile)
    if raw_points <= 0:
        return 0
    capped_points, _, _ = apply_earn_abuse_caps(order.user, raw_points)
    return capped_points


def get_points_earned_in_rolling_day(user, *, as_of=None) -> int:
    as_of = as_of or timezone.now()
    window_start = as_of - timedelta(hours=24)
    total = (
        LoyaltyTransaction.objects.filter(
            user=user,
            transaction_type__in=LoyaltyTransaction.DAILY_CAP_TYPES,
            created_at__gte=window_start,
            created_at__lte=as_of,
        ).aggregate(total=Sum('points'))['total']
        or 0
    )
    return int(total)


def apply_earn_abuse_caps(user, raw_points: int, *, as_of=None) -> tuple[int, int | None, str]:
    if raw_points <= 0:
        return 0, None, ''

    program = get_loyalty_program_config()
    points = raw_points
    cap_reasons: list[str] = []

    if program.max_points_per_order and points > program.max_points_per_order:
        points = program.max_points_per_order
        cap_reasons.append('per_order')

    if program.max_points_per_day:
        earned_in_window = get_points_earned_in_rolling_day(user, as_of=as_of)
        remaining_daily = max(0, program.max_points_per_day - earned_in_window)
        if points > remaining_daily:
            points = remaining_daily
            if 'per_day' not in cap_reasons:
                cap_reasons.append('per_day')

    before_cap = raw_points if points < raw_points else None
    cap_applied = ','.join(cap_reasons)
    return max(points, 0), before_cap, cap_applied


def get_available_points_balance(user) -> int:
    remaining = (
        LoyaltyTransaction.objects.filter(
            user=user,
            transaction_type__in=LoyaltyTransaction.SPENDABLE_LOT_TYPES,
            points_remaining__gt=0,
        ).aggregate(total=Sum('points_remaining'))['total']
        or 0
    )
    return int(remaining)


def sync_profile_loyalty_balance(user) -> CustomerProfile:
    profile, _ = CustomerProfile.objects.get_or_create(user=user)
    profile.loyalty_points = get_available_points_balance(user)
    profile.save(update_fields=['loyalty_points', 'updated_at'])
    return profile


def is_loyalty_earn_transition(order: Order, old_status: str, new_status: str) -> bool:
    if not new_status or new_status == old_status:
        return False
    earn_statuses = EARN_STATUSES_BY_SERVICE.get(order.service_type, set())
    if new_status not in earn_statuses:
        return False
    if old_status in earn_statuses:
        return False
    return True


def _resolve_campaign_for_order(order: Order, profile: CustomerProfile):
    program = get_loyalty_program_config()
    if not program.is_enabled:
        return None, 0

    earn_base_amount = order_earn_base_amount(order)
    if earn_base_amount < program.minimum_order_value_to_earn or earn_base_amount <= 0:
        return None, 0
    if program.points_per_currency_unit <= 0:
        return None, 0

    base_points = int(
        (earn_base_amount / program.points_per_currency_unit).to_integral_value(rounding=ROUND_DOWN)
    )
    if base_points <= 0:
        return None, 0

    multiplier = get_tier_multiplier_for_profile(profile)
    _, campaign = calculate_points_with_campaign(
        base_points,
        multiplier,
        user=order.user,
        order=order,
    )
    return campaign, base_points


def maybe_award_loyalty_points(order: Order, old_status: str, new_status: str) -> LoyaltyTransaction | None:
    if not order.user_id:
        return None
    if not get_loyalty_program_config().is_enabled:
        return None
    if not is_loyalty_earn_transition(order, old_status or '', new_status):
        return None
    if LoyaltyTransaction.objects.filter(
        order=order,
        transaction_type=LoyaltyTransaction.Type.EARN,
    ).exists():
        return None

    profile, _ = CustomerProfile.objects.get_or_create(user_id=order.user_id)
    raw_points = _calculate_earn_points_raw(order, profile)
    if raw_points <= 0:
        return None

    points, points_before_cap, cap_applied = apply_earn_abuse_caps(order.user, raw_points)
    if points <= 0:
        return None

    campaign, _base_points = _resolve_campaign_for_order(order, profile)
    old_tier = resolve_tier_for_lifetime_points(profile.lifetime_points_earned)
    multiplier = get_tier_multiplier_for_profile(profile)
    earn_amount = order_earn_base_amount(order)
    description = f'Earned from order {order.order_number}'
    if campaign:
        description = f'{description} (campaign: {campaign.name})'
    if cap_applied:
        description = (
            f'{description} (capped from {points_before_cap} due to {cap_applied})'
        )

    with transaction.atomic():
        earn_txn = LoyaltyTransaction.objects.create(
            user_id=order.user_id,
            transaction_type=LoyaltyTransaction.Type.EARN,
            points=points,
            points_remaining=points,
            order=order,
            campaign=campaign,
            tier_multiplier=multiplier,
            earn_base_amount=earn_amount,
            points_before_cap=points_before_cap,
            cap_applied=cap_applied,
            description=description,
        )
        profile.lifetime_points_earned += points
        profile.save(update_fields=['lifetime_points_earned', 'updated_at'])
        sync_profile_loyalty_balance(order.user)

    notify_loyalty_points_earned(
        user=order.user,
        points=points,
        order_number=order.order_number,
    )

    new_tier = resolve_tier_for_lifetime_points(profile.lifetime_points_earned)
    if (
        new_tier
        and old_tier
        and new_tier.lifetime_points_threshold > old_tier.lifetime_points_threshold
    ):
        notify_loyalty_tier_upgraded(user=order.user, tier_label=new_tier.label)

    return earn_txn


def apply_manual_loyalty_adjustment(
    admin_user,
    customer,
    *,
    points_delta: int,
    reason: str,
) -> LoyaltyAdjustmentLog:
    reason = (reason or '').strip()
    if not reason:
        raise LoyaltyAdjustmentError('A reason is required for manual adjustments.')
    if points_delta == 0:
        raise LoyaltyAdjustmentError('Adjustment amount must be non-zero.')

    with transaction.atomic():
        if points_delta > 0:
            txn = LoyaltyTransaction.objects.create(
                user=customer,
                transaction_type=LoyaltyTransaction.Type.ADMIN_ADJUSTMENT,
                points=points_delta,
                points_remaining=points_delta,
                description=f'Admin credit: {reason}',
            )
        else:
            debit_amount = abs(points_delta)
            _consume_points_fifo(customer, debit_amount)
            txn = LoyaltyTransaction.objects.create(
                user=customer,
                transaction_type=LoyaltyTransaction.Type.ADMIN_ADJUSTMENT,
                points=debit_amount,
                description=f'Admin debit: {reason}',
            )

        log = LoyaltyAdjustmentLog.objects.create(
            admin_user=admin_user,
            customer=customer,
            points_delta=points_delta,
            reason=reason,
            transaction=txn,
        )
        sync_profile_loyalty_balance(customer)

    notify_loyalty_admin_adjustment(
        user=customer,
        points_delta=points_delta,
        reason=reason,
    )
    return log


def award_birthday_bonuses(*, as_of=None) -> int:
    as_of = as_of or timezone.now()
    program = get_loyalty_program_config()
    bonus_points = program.birthday_bonus_points
    if not bonus_points:
        return 0

    # IST calendar day — not timezone.localdate() (TIME_ZONE=UTC → wrong after 18:30 IST)
    today = business_localdate()
    profiles = CustomerProfile.objects.filter(
        date_of_birth__isnull=False,
        date_of_birth__month=today.month,
        date_of_birth__day=today.day,
    ).select_related('user')

    awarded = 0
    for profile in profiles:
        already_awarded = filter_on_business_date(
            LoyaltyTransaction.objects.filter(
                user=profile.user,
                transaction_type=LoyaltyTransaction.Type.BIRTHDAY_BONUS,
            ),
            'created_at',
            today,
        ).exists()
        if already_awarded:
            continue

        points, points_before_cap, cap_applied = apply_earn_abuse_caps(
            profile.user,
            bonus_points,
            as_of=as_of,
        )
        if points <= 0:
            continue

        description = 'Birthday bonus'
        if cap_applied:
            description = f'{description} (capped from {points_before_cap} due to {cap_applied})'

        with transaction.atomic():
            LoyaltyTransaction.objects.create(
                user=profile.user,
                transaction_type=LoyaltyTransaction.Type.BIRTHDAY_BONUS,
                points=points,
                points_remaining=points,
                points_before_cap=points_before_cap,
                cap_applied=cap_applied,
                description=description,
            )
            sync_profile_loyalty_balance(profile.user)

        notify_loyalty_birthday_bonus(user=profile.user, points=points)
        awarded += 1

    return awarded


def compute_payable_before_loyalty(
    *,
    subtotal: Decimal,
    delivery_fee: Decimal,
    tax_amount: Decimal,
    discount_amount: Decimal,
) -> Decimal:
    payable = subtotal + delivery_fee + tax_amount - discount_amount
    return payable if payable > Decimal('0') else Decimal('0')


def validate_loyalty_redemption(
    user,
    points_to_redeem: int,
    payable_amount: Decimal,
    *,
    available_balance: int | None = None,
) -> Decimal:
    if points_to_redeem <= 0:
        return Decimal('0')

    program = get_loyalty_program_config()
    if not program.is_enabled:
        raise LoyaltyRedemptionError('Loyalty program is currently disabled.')

    redemption = get_loyalty_redemption_config()
    balance = available_balance if available_balance is not None else get_available_points_balance(user)

    if points_to_redeem < redemption.min_redeem_points:
        raise LoyaltyRedemptionError(
            f'Minimum redemption is {redemption.min_redeem_points} points.',
        )
    if points_to_redeem % redemption.redeem_increment != 0:
        raise LoyaltyRedemptionError(
            f'Redeem points in increments of {redemption.redeem_increment}.',
        )
    if points_to_redeem > balance:
        raise LoyaltyRedemptionError('Insufficient loyalty points.')

    discount = (Decimal(points_to_redeem) * redemption.point_value_inr).quantize(Decimal('0.01'))
    max_discount = (payable_amount * redemption.max_redeem_percent_of_order).quantize(Decimal('0.01'))
    cap_percent = int(redemption.max_redeem_percent_of_order * 100)
    if discount > max_discount:
        raise LoyaltyRedemptionError(
            f'Redemption exceeds {cap_percent}% of the order payable amount.',
        )

    if discount > payable_amount:
        raise LoyaltyRedemptionError('Redemption exceeds order payable amount.')

    return discount


def _consume_points_fifo(user, points_to_consume: int) -> None:
    remaining = points_to_consume
    lots = (
        LoyaltyTransaction.objects.select_for_update()
        .filter(
            user=user,
            transaction_type__in=LoyaltyTransaction.SPENDABLE_LOT_TYPES,
            points_remaining__gt=0,
        )
        .order_by('created_at', 'id')
    )
    for lot in lots:
        if remaining <= 0:
            break
        take = min(lot.points_remaining, remaining)
        lot.points_remaining -= take
        lot.save(update_fields=['points_remaining'])
        remaining -= take
    if remaining > 0:
        raise LoyaltyRedemptionError('Insufficient loyalty points.')


def redeem_loyalty_points(
    user,
    *,
    points_to_redeem: int,
    idempotency_key: str,
    order: Order,
) -> LoyaltyTransaction | None:
    if points_to_redeem <= 0:
        return None

    existing = LoyaltyTransaction.objects.filter(
        user=user,
        transaction_type=LoyaltyTransaction.Type.REDEEM,
        idempotency_key=idempotency_key,
    ).first()
    if existing:
        return existing

    with transaction.atomic():
        _consume_points_fifo(user, points_to_redeem)
        redeem_txn = LoyaltyTransaction.objects.create(
            user=user,
            transaction_type=LoyaltyTransaction.Type.REDEEM,
            points=points_to_redeem,
            order=order,
            idempotency_key=idempotency_key,
            description=f'Redeemed on order {order.order_number}',
        )
        sync_profile_loyalty_balance(user)

    redemption = get_loyalty_redemption_config()
    discount_inr = (Decimal(points_to_redeem) * redemption.point_value_inr).quantize(Decimal('0.01'))
    notify_loyalty_points_redeemed(
        user=user,
        points=points_to_redeem,
        discount_inr=discount_inr,
        order_number=order.order_number,
    )
    return redeem_txn


def expire_loyalty_points(*, as_of=None) -> int:
    as_of = as_of or timezone.now()
    expiry_config = get_loyalty_expiry_config()
    cutoff = expiry_cutoff(as_of=as_of, config=expiry_config)
    expired_total = 0

    lots = (
        LoyaltyTransaction.objects.filter(
            transaction_type=LoyaltyTransaction.Type.EARN,
            points_remaining__gt=0,
            created_at__lt=cutoff,
        )
        .select_related('user')
        .order_by('created_at', 'id')
    )

    duration_label = f'{expiry_config.expiry_duration} {expiry_config.expiry_unit}'
    for lot in lots:
        expired_points = lot.points_remaining
        if expired_points <= 0:
            continue
        with transaction.atomic():
            lot.points_remaining = 0
            lot.save(update_fields=['points_remaining'])
            LoyaltyTransaction.objects.create(
                user=lot.user,
                transaction_type=LoyaltyTransaction.Type.EXPIRE,
                points=expired_points,
                related_earn=lot,
                description=f'Points expired after {duration_label}',
            )
            sync_profile_loyalty_balance(lot.user)
        expired_total += expired_points

    return expired_total


def warn_expiring_loyalty_points(*, as_of=None) -> int:
    as_of = as_of or timezone.now()
    expiry_config = get_loyalty_expiry_config()
    if expiry_config.expiry_warning_days <= 0:
        return 0

    delta = expiry_delta_for_config(expiry_config)
    warning_sent = 0
    lots = (
        LoyaltyTransaction.objects.filter(
            transaction_type=LoyaltyTransaction.Type.EARN,
            points_remaining__gt=0,
            expiry_warning_sent_at__isnull=True,
        )
        .select_related('user')
        .order_by('created_at', 'id')
    )

    for lot in lots:
        expires_at = lot.created_at + delta
        if expires_at <= as_of:
            continue
        days_until_expiry = (expires_at - as_of).days
        if days_until_expiry > expiry_config.expiry_warning_days:
            continue

        with transaction.atomic():
            lot.expiry_warning_sent_at = as_of
            lot.save(update_fields=['expiry_warning_sent_at'])
            Notification.objects.create(
                user=lot.user,
                type=Notification.NotificationType.LOYALTY_POINTS_EXPIRING,
                title='Loyalty points expiring soon',
                message=(
                    f'{lot.points_remaining} loyalty points will expire on '
                    f'{expires_at.strftime("%b %d, %Y")}. Use them before they are lost.'
                ),
                redirect_url='/profile',
            )
        warning_sent += 1

    return warning_sent


def estimate_points_for_order(order: Order, user) -> int:
    profile, _ = CustomerProfile.objects.get_or_create(user=user)
    return calculate_earn_points(order, profile)


def serialize_customer_loyalty_summary(user) -> dict:
    profile, _ = CustomerProfile.objects.get_or_create(user=user)
    sync_profile_loyalty_balance(user)
    profile.refresh_from_db()
    tier_config = resolve_tier_for_lifetime_points(profile.lifetime_points_earned)
    tier = profile.loyalty_tier
    return {
        'points_balance': profile.loyalty_points,
        'lifetime_points_earned': profile.lifetime_points_earned,
        'tier': tier.value if hasattr(tier, 'value') else str(tier),
        'tier_label': tier.label if hasattr(tier, 'label') else str(tier),
        'tier_perks': tier_config.perks if tier_config else [],
    }
