from decimal import Decimal

from rb.models import Notification


def notify_loyalty_points_earned(*, user, points: int, order_number: str) -> None:
    Notification.objects.create(
        user=user,
        type=Notification.NotificationType.LOYALTY_POINTS_EARNED,
        title='Loyalty points earned',
        message=f'You earned {points} points from your order {order_number}.',
        redirect_url='/profile',
    )


def notify_loyalty_tier_upgraded(*, user, tier_label: str) -> None:
    Notification.objects.create(
        user=user,
        type=Notification.NotificationType.LOYALTY_TIER_UPGRADED,
        title='Loyalty tier upgraded',
        message=f"You've reached {tier_label}.",
        redirect_url='/profile',
    )


def notify_loyalty_points_redeemed(*, user, points: int, discount_inr: Decimal, order_number: str) -> None:
    discount_display = discount_inr.quantize(Decimal('0.01'))
    Notification.objects.create(
        user=user,
        type=Notification.NotificationType.LOYALTY_POINTS_REDEEMED,
        title='Loyalty points redeemed',
        message=f'Redeemed {points} points for ₹{discount_display:.0f} off on order {order_number}.',
        redirect_url='/profile',
    )


def notify_loyalty_admin_adjustment(*, user, points_delta: int, reason: str) -> None:
    if points_delta > 0:
        message = f'{points_delta} loyalty points were added to your account. Reason: {reason}'
    else:
        message = f'{abs(points_delta)} loyalty points were deducted from your account. Reason: {reason}'
    Notification.objects.create(
        user=user,
        type=Notification.NotificationType.LOYALTY_ADMIN_ADJUSTMENT,
        title='Loyalty points updated',
        message=message,
        redirect_url='/profile',
    )


def notify_loyalty_birthday_bonus(*, user, points: int) -> None:
    Notification.objects.create(
        user=user,
        type=Notification.NotificationType.LOYALTY_BIRTHDAY_BONUS,
        title='Happy birthday!',
        message=f'We added {points} birthday bonus points to your account.',
        redirect_url='/profile',
    )
