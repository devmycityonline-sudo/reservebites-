import math
from datetime import date, timedelta
from decimal import Decimal

from django.db import transaction
from django.db.models import Sum
from django.utils import timezone

from rb.delivery_earnings_models import (
    AgentMilestoneAchievement,
    AgentPayout,
    DeliveryAgentEarning,
    DeliveryPricingConfig,
    DeliveryPricingConfigLog,
    DeliveryTip,
    MilestoneRule,
    PeakHourRule,
    SpecialBonus,
)
from rb.business_timezone import business_localdate, filter_on_business_date, filter_on_business_date_range
from rb.order_models import DeliveryAgent, Order

WEEKDAY_NAMES = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
DEFAULT_DISTANCE_KM = Decimal('3.00')


def get_active_pricing_config():
    config = DeliveryPricingConfig.objects.filter(is_active=True).order_by('-created_at').first()
    if config:
        return config
    return DeliveryPricingConfig.objects.create(is_active=True)


def haversine_km(lat1, lon1, lat2, lon2):
    if None in (lat1, lon1, lat2, lon2):
        return None
    r = 6371.0
    phi1, phi2 = math.radians(float(lat1)), math.radians(float(lat2))
    dphi = math.radians(float(lat2) - float(lat1))
    dlambda = math.radians(float(lon2) - float(lon1))
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2) ** 2
    return Decimal(str(round(2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a)), 2)))


def calculate_delivery_distance_km(order):
    address = order.delivery_address
    if address and address.latitude and address.longitude:
        branch = order.branch
        if branch and branch.google_maps_link:
            pass
        return DEFAULT_DISTANCE_KM
    return DEFAULT_DISTANCE_KM


def resolve_delivery_agent(order):
    user = order.delivery_agent
    if not user:
        return None
    agent = getattr(user, 'delivery_agent_account', None)
    if agent:
        return agent
    return DeliveryAgent.objects.filter(user=user).first()


def get_active_peak_rule(now=None):
    now = now or timezone.localtime()
    weekday = WEEKDAY_NAMES[now.weekday()]
    current_time = now.time()
    for rule in PeakHourRule.objects.filter(is_active=True):
        days = [str(d).lower() for d in (rule.days or [])]
        if weekday not in days:
            continue
        if rule.start_time <= current_time <= rule.end_time:
            return rule
    return None


def get_active_special_bonus(now=None):
    now = now or timezone.now()
    return (
        SpecialBonus.objects.filter(
            is_active=True,
            start_datetime__lte=now,
            end_datetime__gte=now,
        )
        .order_by('-bonus_amount')
        .first()
    )


def compute_peak_bonus(config, rule):
    if not rule:
        return Decimal('0.00'), None
    if rule.bonus_type == PeakHourRule.BonusType.MULTIPLIER:
        return (config.base_pay_per_delivery * (rule.bonus_multiplier - Decimal('1'))).quantize(
            Decimal('0.01')
        ), rule
    return rule.bonus_amount, rule


def get_surge_multiplier(config):
    if config.surge_active:
        return config.surge_multiplier
    return Decimal('1.00')


def evaluate_surge_conditions(config):
    from rb.order_models import DeliveryAgentProfile

    online_agents = DeliveryAgentProfile.objects.filter(
        is_online=True,
        approval_status=DeliveryAgentProfile.ApprovalStatus.APPROVED,
    ).count()
    pending_orders = Order.objects.filter(
        service_type=Order.ServiceType.DELIVERY,
        status__in=[Order.Status.PENDING, Order.Status.CONFIRMED, Order.Status.PREPARING, Order.Status.READY],
        delivery_agent__isnull=True,
    ).count()
    should_surge = (
        online_agents < config.surge_min_online_agents
        or pending_orders >= config.surge_min_pending_orders
    )
    if config.surge_active != should_surge:
        config.surge_active = should_surge
        config.save(update_fields=['surge_active'])
    return should_surge, config.surge_multiplier if should_surge else Decimal('1.00')


def agent_delivery_count(agent, period='daily', on_date=None):
    # IST calendar day — not timezone.localdate() / created_at__date (UTC cutoff at 18:30 IST)
    on_date = on_date or business_localdate()
    qs = DeliveryAgentEarning.objects.filter(agent=agent)
    if period == 'daily':
        qs = filter_on_business_date(qs, 'created_at', on_date)
    elif period == 'weekly':
        week_start = on_date - timedelta(days=on_date.weekday())
        week_end = week_start + timedelta(days=6)
        qs = filter_on_business_date_range(
            qs, 'created_at', date_from=week_start, date_to=week_end
        )
    return qs.count()


def agent_streak_days(agent, on_date=None):
    # IST calendar day — not timezone.localdate() / created_at__date (UTC cutoff at 18:30 IST)
    on_date = on_date or business_localdate()
    streak = 0
    cursor = on_date
    while True:
        if not filter_on_business_date(
            DeliveryAgentEarning.objects.filter(agent=agent),
            'created_at',
            cursor,
        ).exists():
            break
        streak += 1
        cursor -= timedelta(days=1)
    return streak


def check_milestone_bonus(agent, config):
    # IST calendar day for DateField achieved_on and daily counts
    today = business_localdate()
    for rule in MilestoneRule.objects.filter(is_active=True).order_by('-target_count'):
        achieved = AgentMilestoneAchievement.objects.filter(
            agent=agent,
            rule=rule,
            achieved_on=today,
        ).exists()
        if achieved:
            continue

        hit = False
        if rule.milestone_type == MilestoneRule.MilestoneType.DAILY_ORDERS:
            hit = agent_delivery_count(agent, 'daily', today) + 1 >= rule.target_count
        elif rule.milestone_type == MilestoneRule.MilestoneType.WEEKLY_ORDERS:
            hit = agent_delivery_count(agent, 'weekly', today) + 1 >= rule.target_count
        elif rule.milestone_type == MilestoneRule.MilestoneType.WEEKLY_STREAK:
            hit = agent_streak_days(agent, today) + 1 >= rule.target_count

        if hit:
            AgentMilestoneAchievement.objects.get_or_create(
                agent=agent,
                rule=rule,
                achieved_on=today,
            )
            return rule.bonus_amount, rule
    return Decimal('0.00'), None


def is_cod_order(order):
    return (order.payment_method or '').lower() in ('cash', 'cod')


@transaction.atomic
def calculate_and_save_earning(order):
    if order.service_type != Order.ServiceType.DELIVERY:
        return None
    if hasattr(order, 'agent_earning'):
        return order.agent_earning

    agent = resolve_delivery_agent(order)
    if not agent:
        return None

    config = get_active_pricing_config()
    evaluate_surge_conditions(config)
    now = timezone.localtime()

    distance_km = calculate_delivery_distance_km(order)
    base_pay = config.base_pay_per_delivery
    extra_km = max(Decimal('0.00'), distance_km - config.free_km)
    distance_pay = (extra_km * config.pay_per_extra_km).quantize(Decimal('0.01'))

    peak_rule = get_active_peak_rule(now)
    peak_bonus, peak_rule_ref = compute_peak_bonus(config, peak_rule)

    special = get_active_special_bonus(now)
    special_bonus = special.bonus_amount if special else Decimal('0.00')

    milestone_bonus, milestone_rule = check_milestone_bonus(agent, config)

    tip = DeliveryTip.objects.filter(order=order).first()
    tip_amount = tip.amount if tip else Decimal('0.00')

    surge_multiplier = get_surge_multiplier(config)
    subtotal = base_pay + distance_pay + peak_bonus + special_bonus + milestone_bonus + tip_amount
    gross = (subtotal * surge_multiplier).quantize(Decimal('0.01'))

    cod = is_cod_order(order)
    earning = DeliveryAgentEarning.objects.create(
        agent=agent,
        order=order,
        base_pay=base_pay,
        distance_km=distance_km,
        distance_pay=distance_pay,
        tip_amount=tip_amount,
        peak_bonus=peak_bonus,
        peak_rule=peak_rule_ref,
        special_bonus=special_bonus,
        special_bonus_ref=special,
        milestone_bonus=milestone_bonus,
        milestone_rule_ref=milestone_rule,
        surge_multiplier=surge_multiplier,
        gross_earning=gross,
        is_cod=cod,
        cod_amount=order.total_amount if cod else Decimal('0.00'),
        cod_collected=False,
        cod_collected_at=None,
    )
    return earning


def apply_tip_to_earning(order, tip_amount):
    earning = getattr(order, 'agent_earning', None)
    if not earning:
        earning = calculate_and_save_earning(order)
    if not earning:
        return None
    earning.tip_amount = tip_amount
    subtotal = (
        earning.base_pay
        + earning.distance_pay
        + earning.peak_bonus
        + earning.special_bonus
        + earning.milestone_bonus
        + tip_amount
    )
    earning.gross_earning = (subtotal * earning.surge_multiplier).quantize(Decimal('0.01'))
    earning.save(update_fields=['tip_amount', 'gross_earning'])
    return earning


def agent_cod_collected_today(agent):
    # IST calendar day — not timezone.localdate() / created_at__date (UTC cutoff at 18:30 IST)
    today = business_localdate()
    return (
        filter_on_business_date(
            DeliveryAgentEarning.objects.filter(
                agent=agent,
                is_cod=True,
                cod_collected=True,
            ),
            'created_at',
            today,
        ).aggregate(total=Sum('cod_amount'))['total']
        or Decimal('0.00')
    )


def week_bounds(on_date=None):
    # IST calendar day — not timezone.localdate() (UTC cutoff at 18:30 IST)
    on_date = on_date or business_localdate()
    start = on_date - timedelta(days=on_date.weekday())
    end = start + timedelta(days=6)
    return start, end


def build_or_refresh_weekly_payout(agent, on_date=None):
    week_start, week_end = week_bounds(on_date)
    earnings = filter_on_business_date_range(
        DeliveryAgentEarning.objects.filter(agent=agent),
        'created_at',
        date_from=week_start,
        date_to=week_end,
    )
    total_gross = earnings.aggregate(total=Sum('gross_earning'))['total'] or Decimal('0.00')
    cod_collected = earnings.filter(is_cod=True).aggregate(total=Sum('cod_amount'))['total'] or Decimal('0.00')
    cod_deposited = earnings.filter(is_cod=True, cod_deposited=True).aggregate(
        total=Sum('cod_amount')
    )['total'] or Decimal('0.00')
    cod_outstanding = cod_collected - cod_deposited
    net_payout = total_gross - cod_outstanding

    payout, _created = AgentPayout.objects.update_or_create(
        agent=agent,
        week_start=week_start,
        week_end=week_end,
        defaults={
            'total_deliveries': earnings.count(),
            'total_gross_earning': total_gross,
            'total_cod_collected': cod_collected,
            'total_cod_deposited': cod_deposited,
            'cod_outstanding': max(Decimal('0.00'), cod_outstanding),
            'net_payout': net_payout,
        },
    )
    return payout


def mark_agent_payout_as_paid(payout: AgentPayout, *, payment_reference: str | None = None) -> AgentPayout:
    """Approve a weekly agent payout and mark that week's earnings as PAID."""
    payout.status = AgentPayout.Status.PAID
    payout.paid_at = timezone.now()
    update_fields = ['status', 'paid_at']
    if payment_reference is not None:
        payout.payment_reference = payment_reference
        update_fields.append('payment_reference')
    payout.save(update_fields=update_fields)
    # IST day bounds for week_start/week_end DateFields — not created_at__date (UTC)
    filter_on_business_date_range(
        DeliveryAgentEarning.objects.filter(agent=payout.agent),
        'created_at',
        date_from=payout.week_start,
        date_to=payout.week_end,
    ).update(status=DeliveryAgentEarning.Status.PAID)
    return payout


def log_pricing_config_change(config, user):
    DeliveryPricingConfigLog.objects.create(
        config=config,
        changed_by=user,
        snapshot={
            'base_pay_per_delivery': str(config.base_pay_per_delivery),
            'free_km': str(config.free_km),
            'pay_per_extra_km': str(config.pay_per_extra_km),
            'platform_fee': str(config.platform_fee),
            'lane_fee': str(config.lane_fee),
            'max_cod_per_day': str(config.max_cod_per_day),
            'cod_deposit_day': config.cod_deposit_day,
            'surge_multiplier': str(config.surge_multiplier),
            'surge_min_online_agents': config.surge_min_online_agents,
            'surge_min_pending_orders': config.surge_min_pending_orders,
            'surge_active': config.surge_active,
        },
    )


def activate_pricing_config(config, user):
    DeliveryPricingConfig.objects.filter(is_active=True).exclude(pk=config.pk).update(is_active=False)
    config.is_active = True
    config.created_by = user
    config.save(update_fields=['is_active', 'created_by'])
    log_pricing_config_change(config, user)
    return config
