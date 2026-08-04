from __future__ import annotations

from datetime import timedelta
from decimal import Decimal

from dateutil.relativedelta import relativedelta
from django.db.models import Q, Sum
from django.utils import timezone

from rb.loyalty_models import (
    LoyaltyExpiryConfig,
    LoyaltyProgramConfig,
    LoyaltyRedemptionConfig,
    LoyaltySettingsAuditLog,
    LoyaltyTierConfig,
    LoyaltyTransaction,
)
from rb.models import CustomerProfile

SINGLETON_PK = 1

_DEFAULT_TIER_CONFIGS = (
    ('bronze', 'Bronze Member', Decimal('1.00'), 0, 1),
    ('silver', 'Silver Member', Decimal('1.50'), 1000, 2),
    ('gold', 'Gold Member', Decimal('1.50'), 2000, 3),
    ('platinum', 'Platinum Member', Decimal('2.00'), 5000, 4),
)


def ensure_loyalty_tier_configs() -> None:
    for tier, label, multiplier, threshold, display_order in _DEFAULT_TIER_CONFIGS:
        LoyaltyTierConfig.objects.update_or_create(
            tier=tier,
            defaults={
                'label': label,
                'multiplier': multiplier,
                'lifetime_points_threshold': threshold,
                'display_order': display_order,
                'is_active': True,
            },
        )


def ensure_loyalty_defaults() -> None:
    """Ensure singleton loyalty rows + tier ladder exist (tests / post-TransactionTestCase)."""
    get_loyalty_program_config()
    get_loyalty_redemption_config()
    get_loyalty_expiry_config()
    ensure_loyalty_tier_configs()


def get_loyalty_program_config() -> LoyaltyProgramConfig:
    config, _ = LoyaltyProgramConfig.objects.get_or_create(
        pk=SINGLETON_PK,
        defaults={
            'is_enabled': True,
            'points_per_currency_unit': Decimal('10.00'),
            'minimum_order_value_to_earn': Decimal('0.00'),
            'earn_base': LoyaltyProgramConfig.EarnBase.SUBTOTAL_EXCL_DELIVERY_TAX,
            # PENDING PRODUCT DECISION — default preserves current platform-funded GST treatment.
            'discount_funded_by': 'platform',
        },
    )
    return config


def get_loyalty_discount_funded_by() -> str:
    """Who funds loyalty redeem discounts for GST (config flag; product can flip later)."""
    funded = (get_loyalty_program_config().discount_funded_by or 'platform').strip().lower()
    return funded if funded in ('restaurant', 'platform') else 'platform'


def get_loyalty_redemption_config() -> LoyaltyRedemptionConfig:
    config, _ = LoyaltyRedemptionConfig.objects.get_or_create(
        pk=SINGLETON_PK,
        defaults={
            'point_value_inr': Decimal('1.00'),
            'min_redeem_points': 100,
            'redeem_increment': 50,
            'max_redeem_percent_of_order': Decimal('0.5000'),
        },
    )
    return config


def get_loyalty_expiry_config() -> LoyaltyExpiryConfig:
    config, _ = LoyaltyExpiryConfig.objects.get_or_create(
        pk=SINGLETON_PK,
        defaults={
            'expiry_duration': 12,
            'expiry_unit': LoyaltyExpiryConfig.ExpiryUnit.MONTHS,
            'expiry_warning_days': 7,
        },
    )
    return config


def expiry_delta_for_config(config: LoyaltyExpiryConfig | None = None) -> timedelta | relativedelta:
    config = config or get_loyalty_expiry_config()
    if config.expiry_unit == LoyaltyExpiryConfig.ExpiryUnit.MONTHS:
        return relativedelta(months=config.expiry_duration)
    return timedelta(days=config.expiry_duration)


def expiry_cutoff(as_of=None, config: LoyaltyExpiryConfig | None = None):
    as_of = as_of or timezone.now()
    delta = expiry_delta_for_config(config)
    return as_of - delta


def log_loyalty_setting_change(
    admin_user,
    *,
    section: str,
    field_name: str,
    old_value,
    new_value,
) -> LoyaltySettingsAuditLog | None:
    old_text = '' if old_value is None else str(old_value)
    new_text = '' if new_value is None else str(new_value)
    if old_text == new_text:
        return None
    return LoyaltySettingsAuditLog.objects.create(
        admin_user=admin_user,
        section=section,
        field_name=field_name,
        old_value=old_text,
        new_value=new_text,
    )


def audit_model_field_changes(admin_user, instance, validated_data, *, section: str) -> list[LoyaltySettingsAuditLog]:
    logs: list[LoyaltySettingsAuditLog] = []
    for field_name, new_value in validated_data.items():
        old_value = getattr(instance, field_name)
        log = log_loyalty_setting_change(
            admin_user,
            section=section,
            field_name=field_name,
            old_value=old_value,
            new_value=new_value,
        )
        if log:
            logs.append(log)
    return logs


def get_tier_cohort_metrics() -> list[dict]:
    redemption = get_loyalty_redemption_config()
    tiers = list(LoyaltyTierConfig.objects.filter(is_active=True).order_by('lifetime_points_threshold'))
    cohorts: list[dict] = []

    for index, tier in enumerate(tiers):
        next_threshold = tiers[index + 1].lifetime_points_threshold if index + 1 < len(tiers) else None
        members = CustomerProfile.objects.filter(lifetime_points_earned__gte=tier.lifetime_points_threshold)
        if next_threshold is not None:
            members = members.filter(lifetime_points_earned__lt=next_threshold)

        active_members = members.filter(
            Q(loyalty_points__gt=0) | Q(lifetime_points_earned__gt=0)
        ).count()
        user_ids = list(members.values_list('user_id', flat=True))
        outstanding = 0
        if user_ids:
            outstanding = (
                LoyaltyTransaction.objects.filter(
                    user_id__in=user_ids,
                    transaction_type__in=LoyaltyTransaction.SPENDABLE_LOT_TYPES,
                    points_remaining__gt=0,
                ).aggregate(total=Sum('points_remaining'))['total']
                or 0
            )
        outstanding = int(outstanding)
        liability = (Decimal(outstanding) * redemption.point_value_inr).quantize(Decimal('0.01'))
        cohorts.append({
            'tier': tier.tier,
            'tier_label': tier.label,
            'active_members': active_members,
            'total_points_outstanding': outstanding,
            'liability_inr': str(liability),
        })
    return cohorts


def get_loyalty_reporting_metrics() -> dict:
    redemption = get_loyalty_redemption_config()
    outstanding = (
        LoyaltyTransaction.objects.filter(
            transaction_type__in=LoyaltyTransaction.SPENDABLE_LOT_TYPES,
            points_remaining__gt=0,
        ).aggregate(total=Sum('points_remaining'))['total']
        or 0
    )
    outstanding = int(outstanding)
    active_members = CustomerProfile.objects.filter(
        Q(loyalty_points__gt=0) | Q(lifetime_points_earned__gt=0)
    ).count()
    liability = (Decimal(outstanding) * redemption.point_value_inr).quantize(Decimal('0.01'))
    return {
        'active_members': active_members,
        'total_points_outstanding': outstanding,
        'liability_inr': str(liability),
        'tier_cohorts': get_tier_cohort_metrics(),
    }


def serialize_customer_redemption_rules() -> dict:
    program = get_loyalty_program_config()
    redemption = get_loyalty_redemption_config()
    return {
        'is_enabled': program.is_enabled,
        'point_value_inr': str(redemption.point_value_inr),
        'min_redeem_points': redemption.min_redeem_points,
        'redeem_increment': redemption.redeem_increment,
        'max_redeem_percent_of_order': str(redemption.max_redeem_percent_of_order),
    }
