from decimal import Decimal

from django.utils import timezone
from rest_framework import serializers

from rb.delivery_earnings_models import (
    AgentPayout,
    DeliveryAgentEarning,
    DeliveryPricingConfig,
    DeliveryPricingConfigLog,
    DeliveryTip,
    MilestoneRule,
    PeakHourRule,
    SpecialBonus,
)
from rb.delivery_earnings_services import (
    activate_pricing_config,
    agent_cod_collected_today,
    agent_delivery_count,
    agent_streak_days,
    build_or_refresh_weekly_payout,
    get_active_peak_rule,
    get_active_pricing_config,
    get_active_special_bonus,
    get_surge_multiplier,
    week_bounds,
)
from rb.order_models import DeliveryAgent, Order


class DeliveryPricingConfigSerializer(serializers.ModelSerializer):
    class Meta:
        model = DeliveryPricingConfig
        fields = [
            'id',
            'base_pay_per_delivery',
            'free_km',
            'pay_per_extra_km',
            'platform_fee',
            'lane_fee',
            'max_cod_per_day',
            'cod_deposit_day',
            'surge_multiplier',
            'surge_min_online_agents',
            'surge_min_pending_orders',
            'surge_active',
            'is_active',
            'created_at',
        ]
        read_only_fields = ['id', 'surge_active', 'is_active', 'created_at']


class DeliveryPricingConfigLogSerializer(serializers.ModelSerializer):
    changed_by_name = serializers.CharField(source='changed_by.full_name', read_only=True)

    class Meta:
        model = DeliveryPricingConfigLog
        fields = ['id', 'snapshot', 'changed_by_name', 'created_at']


class PeakHourRuleSerializer(serializers.ModelSerializer):
    class Meta:
        model = PeakHourRule
        fields = [
            'id',
            'name',
            'days',
            'start_time',
            'end_time',
            'bonus_amount',
            'bonus_multiplier',
            'bonus_type',
            'is_active',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']


class SpecialBonusSerializer(serializers.ModelSerializer):
    is_currently_active = serializers.BooleanField(read_only=True)

    class Meta:
        model = SpecialBonus
        fields = [
            'id',
            'name',
            'bonus_amount',
            'start_datetime',
            'end_datetime',
            'is_active',
            'is_currently_active',
            'created_at',
        ]
        read_only_fields = ['id', 'is_currently_active', 'created_at']


class MilestoneRuleSerializer(serializers.ModelSerializer):
    agents_hit_today = serializers.SerializerMethodField()

    class Meta:
        model = MilestoneRule
        fields = [
            'id',
            'name',
            'milestone_type',
            'target_count',
            'bonus_amount',
            'is_active',
            'agents_hit_today',
            'created_at',
        ]
        read_only_fields = ['id', 'agents_hit_today', 'created_at']

    def get_agents_hit_today(self, obj):
        from rb.business_timezone import business_localdate
        from rb.delivery_earnings_models import AgentMilestoneAchievement

        # IST calendar day for DateField achieved_on — not timezone.localdate() (UTC)
        return AgentMilestoneAchievement.objects.filter(
            rule=obj,
            achieved_on=business_localdate(),
        ).count()


class DeliveryAgentEarningSerializer(serializers.ModelSerializer):
    order_number = serializers.CharField(source='order.order_number', read_only=True)
    order_id = serializers.IntegerField(read_only=True)
    peak_rule_name = serializers.CharField(source='peak_rule.name', read_only=True, default=None)
    special_bonus_name = serializers.CharField(
        source='special_bonus_ref.name', read_only=True, default=None
    )
    milestone_rule_name = serializers.CharField(
        source='milestone_rule_ref.name', read_only=True, default=None
    )

    class Meta:
        model = DeliveryAgentEarning
        fields = [
            'id',
            'order_id',
            'order_number',
            'base_pay',
            'distance_km',
            'distance_pay',
            'tip_amount',
            'peak_bonus',
            'peak_rule_name',
            'special_bonus',
            'special_bonus_name',
            'milestone_bonus',
            'milestone_rule_name',
            'surge_multiplier',
            'gross_earning',
            'is_cod',
            'cod_amount',
            'cod_collected',
            'cod_collected_at',
            'cod_deposited',
            'cod_deposited_at',
            'cod_deposit_reference',
            'status',
            'created_at',
        ]


class AgentPayoutSerializer(serializers.ModelSerializer):
    agent_name = serializers.CharField(source='agent.name', read_only=True)

    class Meta:
        model = AgentPayout
        fields = [
            'id',
            'agent',
            'agent_name',
            'week_start',
            'week_end',
            'total_deliveries',
            'total_gross_earning',
            'total_cod_collected',
            'total_cod_deposited',
            'cod_outstanding',
            'net_payout',
            'status',
            'paid_at',
            'payment_reference',
            'hold_reason',
            'notes',
            'created_at',
        ]


class CodOutstandingSerializer(serializers.Serializer):
    agent_id = serializers.IntegerField()
    agent_name = serializers.CharField()
    agent_phone = serializers.CharField()
    cod_outstanding = serializers.DecimalField(max_digits=12, decimal_places=2)
    oldest_pending_days = serializers.IntegerField()
    pending_orders = serializers.IntegerField()


class DeliveryTipCreateSerializer(serializers.Serializer):
    amount = serializers.DecimalField(max_digits=8, decimal_places=2, min_value=Decimal('1'))

    def validate(self, attrs):
        order = self.context['order']
        if order.service_type != Order.ServiceType.DELIVERY:
            raise serializers.ValidationError('Tips are only allowed on delivery orders.')
        if order.status not in (Order.Status.DELIVERED, Order.Status.COMPLETED):
            raise serializers.ValidationError('Order must be delivered before tipping.')
        if not order.delivered_at:
            raise serializers.ValidationError('Order delivery time is missing.')
        if timezone.now() - order.delivered_at > timezone.timedelta(minutes=30):
            raise serializers.ValidationError('Tip window expired (30 minutes after delivery).')
        if hasattr(order, 'delivery_tip'):
            raise serializers.ValidationError('Tip already added for this order.')
        if not order.delivery_agent:
            raise serializers.ValidationError('No delivery agent assigned to this order.')
        return attrs

    def create(self, validated_data):
        from rb.delivery_earnings_services import apply_tip_to_earning, resolve_delivery_agent

        order = self.context['order']
        agent = resolve_delivery_agent(order)
        if not agent:
            raise serializers.ValidationError('Delivery agent account not found.')
        tip = DeliveryTip.objects.create(
            order=order,
            agent=agent,
            amount=validated_data['amount'],
        )
        apply_tip_to_earning(order, tip.amount)
        return tip


class AgentEarningsSummarySerializer(serializers.Serializer):
    total_earned = serializers.DecimalField(max_digits=12, decimal_places=2)
    orders_completed = serializers.IntegerField()
    cod_pending = serializers.DecimalField(max_digits=12, decimal_places=2)
    surge_active = serializers.BooleanField()
    surge_multiplier = serializers.DecimalField(max_digits=4, decimal_places=2)


def serialize_milestone_progress(agent):
    from rb.business_timezone import business_localdate

    # IST calendar day — not timezone.localdate() (UTC cutoff at 18:30 IST)
    today = business_localdate()
    daily_count = agent_delivery_count(agent, 'daily', today)
    weekly_count = agent_delivery_count(agent, 'weekly', today)
    streak = agent_streak_days(agent, today)

    progress = []
    for rule in MilestoneRule.objects.filter(is_active=True):
        current = 0
        if rule.milestone_type == MilestoneRule.MilestoneType.DAILY_ORDERS:
            current = daily_count
        elif rule.milestone_type == MilestoneRule.MilestoneType.WEEKLY_ORDERS:
            current = weekly_count
        elif rule.milestone_type == MilestoneRule.MilestoneType.WEEKLY_STREAK:
            current = streak
        progress.append(
            {
                'id': rule.id,
                'name': rule.name,
                'milestone_type': rule.milestone_type,
                'target_count': rule.target_count,
                'bonus_amount': str(rule.bonus_amount),
                'current_count': current,
                'progress_percent': min(100, int((current / rule.target_count) * 100)) if rule.target_count else 0,
            }
        )
    return progress


def serialize_active_rules_preview():
    peak = get_active_peak_rule()
    special = get_active_special_bonus()
    config = get_active_pricing_config()
    names = []
    if peak:
        names.append(peak.name)
    if special:
        names.append(special.name)
    if config.surge_active:
        names.append(f'Surge {config.surge_multiplier}x')
    return names
