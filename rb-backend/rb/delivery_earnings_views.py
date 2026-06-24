from decimal import Decimal

from django.db.models import Max, Min, Q, Sum
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from rb.delivery_agent_utils import ensure_delivery_agent_profile
from rb.delivery_earnings_models import (
    AgentPayout,
    DeliveryAgentEarning,
    DeliveryPricingConfig,
    DeliveryPricingConfigLog,
    MilestoneRule,
    PeakHourRule,
    SpecialBonus,
)
from rb.delivery_earnings_serializers import (
    AgentEarningsSummarySerializer,
    AgentPayoutSerializer,
    CodOutstandingSerializer,
    DeliveryAgentEarningSerializer,
    DeliveryPricingConfigLogSerializer,
    DeliveryPricingConfigSerializer,
    DeliveryTipCreateSerializer,
    MilestoneRuleSerializer,
    PeakHourRuleSerializer,
    SpecialBonusSerializer,
    serialize_active_rules_preview,
    serialize_milestone_progress,
)
from rb.delivery_earnings_services import (
    activate_pricing_config,
    agent_cod_collected_today,
    build_or_refresh_weekly_payout,
    evaluate_surge_conditions,
    get_active_pricing_config,
    get_surge_multiplier,
    week_bounds,
)
from rb.order_models import DeliveryAgent, Order
from rb.permissions import IsSuperAdmin
from rb.utils import error_response, success_response, validation_error_response


def _get_agent_for_user(user):
    agent = getattr(user, 'delivery_agent_account', None)
    if agent:
        return agent
    profile = ensure_delivery_agent_profile(user)
    if not profile:
        return None
    return DeliveryAgent.objects.filter(user=user).first()


class AdminDeliveryPricingConfigView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def get(self, request):
        config = get_active_pricing_config()
        logs = DeliveryPricingConfigLog.objects.filter(config=config).order_by('-created_at')[:20]
        return success_response(
            {
                'config': DeliveryPricingConfigSerializer(config).data,
                'active_rules_preview': serialize_active_rules_preview(),
                'history': DeliveryPricingConfigLogSerializer(logs, many=True).data,
            }
        )

    def post(self, request):
        config = get_active_pricing_config()
        serializer = DeliveryPricingConfigSerializer(config, data=request.data, partial=True)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        config = serializer.save()
        activate_pricing_config(config, request.user)
        return success_response(
            DeliveryPricingConfigSerializer(config).data,
            message='Pricing config updated',
        )


class AdminPeakHourRuleListView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def get(self, request):
        rules = PeakHourRule.objects.all()
        return success_response(
            {
                'results': PeakHourRuleSerializer(rules, many=True).data,
                'active_now': serialize_active_rules_preview(),
            }
        )

    def post(self, request):
        serializer = PeakHourRuleSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        rule = serializer.save()
        return success_response(
            PeakHourRuleSerializer(rule).data,
            message='Peak hour rule created',
            status=status.HTTP_201_CREATED,
        )


class AdminPeakHourRuleDetailView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def get_object(self, pk):
        return PeakHourRule.objects.filter(pk=pk).first()

    def put(self, request, pk):
        rule = self.get_object(pk)
        if not rule:
            return error_response('Rule not found.', status=status.HTTP_404_NOT_FOUND)
        serializer = PeakHourRuleSerializer(rule, data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        rule = serializer.save()
        return success_response(PeakHourRuleSerializer(rule).data, message='Rule updated')

    def delete(self, request, pk):
        rule = self.get_object(pk)
        if not rule:
            return error_response('Rule not found.', status=status.HTTP_404_NOT_FOUND)
        rule.delete()
        return success_response({}, message='Rule deleted')


class AdminSpecialBonusListView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def get(self, request):
        bonuses = SpecialBonus.objects.all()
        return success_response(SpecialBonusSerializer(bonuses, many=True).data)

    def post(self, request):
        serializer = SpecialBonusSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        bonus = serializer.save(created_by=request.user)
        return success_response(
            SpecialBonusSerializer(bonus).data,
            message='Special bonus created',
            status=status.HTTP_201_CREATED,
        )


class AdminSpecialBonusDetailView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def put(self, request, pk):
        bonus = SpecialBonus.objects.filter(pk=pk).first()
        if not bonus:
            return error_response('Bonus not found.', status=status.HTTP_404_NOT_FOUND)
        serializer = SpecialBonusSerializer(bonus, data=request.data, partial=True)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        bonus = serializer.save()
        return success_response(SpecialBonusSerializer(bonus).data, message='Bonus updated')

    def delete(self, request, pk):
        bonus = SpecialBonus.objects.filter(pk=pk).first()
        if not bonus:
            return error_response('Bonus not found.', status=status.HTTP_404_NOT_FOUND)
        bonus.delete()
        return success_response({}, message='Bonus deleted')


class AdminMilestoneRuleListView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def get(self, request):
        rules = MilestoneRule.objects.all()
        return success_response(MilestoneRuleSerializer(rules, many=True).data)

    def post(self, request):
        serializer = MilestoneRuleSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        rule = serializer.save()
        return success_response(
            MilestoneRuleSerializer(rule).data,
            message='Milestone rule created',
            status=status.HTTP_201_CREATED,
        )


class AdminMilestoneRuleDetailView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def put(self, request, pk):
        rule = MilestoneRule.objects.filter(pk=pk).first()
        if not rule:
            return error_response('Rule not found.', status=status.HTTP_404_NOT_FOUND)
        serializer = MilestoneRuleSerializer(rule, data=request.data, partial=True)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        rule = serializer.save()
        return success_response(MilestoneRuleSerializer(rule).data, message='Rule updated')

    def delete(self, request, pk):
        rule = MilestoneRule.objects.filter(pk=pk).first()
        if not rule:
            return error_response('Rule not found.', status=status.HTTP_404_NOT_FOUND)
        rule.delete()
        return success_response({}, message='Rule deleted')


class AdminDeliveryEarningsListView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def get(self, request):
        qs = DeliveryAgentEarning.objects.select_related(
            'agent', 'order', 'peak_rule', 'special_bonus_ref', 'milestone_rule_ref'
        ).order_by('-created_at')
        if agent_id := request.query_params.get('agent_id'):
            qs = qs.filter(agent_id=agent_id)
        return success_response(DeliveryAgentEarningSerializer(qs[:200], many=True).data)


class AdminPayoutListView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def get(self, request):
        qs = AgentPayout.objects.select_related('agent').order_by('-week_start')
        if week := request.query_params.get('week_start'):
            qs = qs.filter(week_start=week)
        return success_response(AgentPayoutSerializer(qs, many=True).data)


class AdminPayoutApproveView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def post(self, request, pk):
        payout = AgentPayout.objects.filter(pk=pk).first()
        if not payout:
            return error_response('Payout not found.', status=status.HTTP_404_NOT_FOUND)
        payout.status = AgentPayout.Status.PAID
        payout.paid_at = timezone.now()
        payout.payment_reference = request.data.get('payment_reference', '')
        payout.save(update_fields=['status', 'paid_at', 'payment_reference'])
        DeliveryAgentEarning.objects.filter(
            agent=payout.agent,
            created_at__date__gte=payout.week_start,
            created_at__date__lte=payout.week_end,
        ).update(status=DeliveryAgentEarning.Status.PAID)
        return success_response(AgentPayoutSerializer(payout).data, message='Payout approved')


class AdminPayoutHoldView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def post(self, request, pk):
        payout = AgentPayout.objects.filter(pk=pk).first()
        if not payout:
            return error_response('Payout not found.', status=status.HTTP_404_NOT_FOUND)
        reason = request.data.get('reason', '').strip()
        if not reason:
            return error_response('Hold reason is required.', status=status.HTTP_400_BAD_REQUEST)
        payout.status = AgentPayout.Status.HELD
        payout.hold_reason = reason
        payout.save(update_fields=['status', 'hold_reason'])
        return success_response(AgentPayoutSerializer(payout).data, message='Payout held')


class AdminBulkApprovePayoutsView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def post(self, request):
        ids = request.data.get('payout_ids', [])
        updated = 0
        for payout in AgentPayout.objects.filter(pk__in=ids, status=AgentPayout.Status.PENDING):
            payout.status = AgentPayout.Status.PAID
            payout.paid_at = timezone.now()
            payout.save(update_fields=['status', 'paid_at'])
            updated += 1
        return success_response({'updated': updated}, message=f'{updated} payouts approved')


class AdminCodOutstandingView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def get(self, request):
        rows = []
        for agent in DeliveryAgent.objects.filter(status=DeliveryAgent.Status.APPROVED):
            pending = DeliveryAgentEarning.objects.filter(
                agent=agent,
                is_cod=True,
                cod_collected=True,
                cod_deposited=False,
            )
            outstanding = pending.aggregate(total=Sum('cod_amount'))['total'] or Decimal('0.00')
            if outstanding <= 0:
                continue
            oldest = pending.aggregate(oldest=Min('cod_collected_at'))['oldest']
            days = (timezone.now() - oldest).days if oldest else 0
            rows.append(
                {
                    'agent_id': agent.id,
                    'agent_name': agent.name,
                    'agent_phone': agent.phone,
                    'cod_outstanding': outstanding,
                    'oldest_pending_days': days,
                    'pending_orders': pending.count(),
                }
            )
        return success_response(CodOutstandingSerializer(rows, many=True).data)


class AdminMarkCodDepositedView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def post(self, request, agent_id):
        reference = request.data.get('reference', '').strip()
        earnings = DeliveryAgentEarning.objects.filter(
            agent_id=agent_id,
            is_cod=True,
            cod_collected=True,
            cod_deposited=False,
        )
        if not earnings.exists():
            return error_response('No pending COD for this agent.', status=status.HTTP_404_NOT_FOUND)
        now = timezone.now()
        earnings.update(
            cod_deposited=True,
            cod_deposited_at=now,
            cod_deposit_reference=reference,
        )
        agent = DeliveryAgent.objects.get(pk=agent_id)
        build_or_refresh_weekly_payout(agent)
        return success_response({'updated': earnings.count()}, message='COD marked as deposited')


class AdminSurgeToggleView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def post(self, request):
        config = get_active_pricing_config()
        if 'surge_active' in request.data:
            config.surge_active = bool(request.data['surge_active'])
            config.save(update_fields=['surge_active'])
        else:
            evaluate_surge_conditions(config)
        return success_response(DeliveryPricingConfigSerializer(config).data)


class AgentEarningsTodayView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        agent = _get_agent_for_user(request.user)
        if not agent:
            return error_response('Agent profile not found.', status=status.HTTP_404_NOT_FOUND)
        today = timezone.localdate()
        earnings = DeliveryAgentEarning.objects.filter(
            agent=agent,
            created_at__date=today,
        ).select_related('order', 'peak_rule', 'special_bonus_ref', 'milestone_rule_ref')
        total = earnings.aggregate(total=Sum('gross_earning'))['total'] or Decimal('0.00')
        cod_pending = earnings.filter(is_cod=True, cod_deposited=False).aggregate(
            total=Sum('cod_amount')
        )['total'] or Decimal('0.00')
        config = get_active_pricing_config()
        evaluate_surge_conditions(config)
        return success_response(
            {
                'summary': {
                    'total_earned': total,
                    'orders_completed': earnings.count(),
                    'cod_pending': cod_pending,
                    'surge_active': config.surge_active,
                    'surge_multiplier': get_surge_multiplier(config),
                },
                'orders': DeliveryAgentEarningSerializer(earnings, many=True).data,
            }
        )


class AgentEarningsWeekView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        agent = _get_agent_for_user(request.user)
        if not agent:
            return error_response('Agent profile not found.', status=status.HTTP_404_NOT_FOUND)
        week_start, week_end = week_bounds()
        payout = build_or_refresh_weekly_payout(agent)
        config = get_active_pricing_config()
        return success_response(
            {
                'week_start': week_start.isoformat(),
                'week_end': week_end.isoformat(),
                'payout': AgentPayoutSerializer(payout).data,
                'cod_deposit_day': config.cod_deposit_day,
            }
        )


class AgentEarningsHistoryView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        agent = _get_agent_for_user(request.user)
        if not agent:
            return error_response('Agent profile not found.', status=status.HTTP_404_NOT_FOUND)
        earnings = DeliveryAgentEarning.objects.filter(agent=agent).select_related('order')[:100]
        return success_response(DeliveryAgentEarningSerializer(earnings, many=True).data)


class AgentMilestonesView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        agent = _get_agent_for_user(request.user)
        if not agent:
            return error_response('Agent profile not found.', status=status.HTTP_404_NOT_FOUND)
        return success_response(serialize_milestone_progress(agent))


class AgentCodPendingView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        agent = _get_agent_for_user(request.user)
        if not agent:
            return error_response('Agent profile not found.', status=status.HTTP_404_NOT_FOUND)
        pending = DeliveryAgentEarning.objects.filter(
            agent=agent,
            is_cod=True,
            cod_collected=True,
            cod_deposited=False,
        ).select_related('order')
        total = pending.aggregate(total=Sum('cod_amount'))['total'] or Decimal('0.00')
        config = get_active_pricing_config()
        return success_response(
            {
                'total_outstanding': total,
                'max_cod_per_day': config.max_cod_per_day,
                'collected_today': agent_cod_collected_today(agent),
                'orders': DeliveryAgentEarningSerializer(pending, many=True).data,
            }
        )


class AgentMarkCodCollectedView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, order_id):
        agent = _get_agent_for_user(request.user)
        if not agent:
            return error_response('Agent profile not found.', status=status.HTTP_404_NOT_FOUND)
        earning = DeliveryAgentEarning.objects.filter(
            agent=agent,
            order_id=order_id,
            is_cod=True,
        ).first()
        if not earning:
            return error_response('COD earning not found.', status=status.HTTP_404_NOT_FOUND)
        config = get_active_pricing_config()
        if agent_cod_collected_today(agent) + earning.cod_amount > config.max_cod_per_day:
            return error_response('Daily COD collection limit exceeded.', status=status.HTTP_400_BAD_REQUEST)
        earning.cod_collected = True
        earning.cod_collected_at = timezone.now()
        earning.save(update_fields=['cod_collected', 'cod_collected_at'])
        return success_response(DeliveryAgentEarningSerializer(earning).data)


class AgentMarkCodDepositedView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, order_id):
        agent = _get_agent_for_user(request.user)
        if not agent:
            return error_response('Agent profile not found.', status=status.HTTP_404_NOT_FOUND)
        reference = request.data.get('reference', '').strip()
        if not reference:
            return error_response('Deposit reference (UTR) is required.', status=status.HTTP_400_BAD_REQUEST)
        earning = DeliveryAgentEarning.objects.filter(
            agent=agent,
            order_id=order_id,
            is_cod=True,
            cod_collected=True,
            cod_deposited=False,
        ).first()
        if not earning:
            return error_response('Pending COD not found.', status=status.HTTP_404_NOT_FOUND)
        earning.cod_deposited = True
        earning.cod_deposited_at = timezone.now()
        earning.cod_deposit_reference = reference
        earning.save(update_fields=['cod_deposited', 'cod_deposited_at', 'cod_deposit_reference'])
        build_or_refresh_weekly_payout(agent)
        return success_response(DeliveryAgentEarningSerializer(earning).data)


class AgentPayoutHistoryView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        agent = _get_agent_for_user(request.user)
        if not agent:
            return error_response('Agent profile not found.', status=status.HTTP_404_NOT_FOUND)
        payouts = AgentPayout.objects.filter(agent=agent).order_by('-week_start')
        return success_response(AgentPayoutSerializer(payouts, many=True).data)


class CustomerDeliveryTipView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, order_number):
        order = Order.objects.filter(
            order_number=order_number,
            user=request.user,
        ).first()
        if not order:
            return error_response('Order not found.', status=status.HTTP_404_NOT_FOUND)
        serializer = DeliveryTipCreateSerializer(
            data=request.data,
            context={'order': order, 'request': request},
        )
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        tip = serializer.save()
        return success_response(
            {'amount': str(tip.amount), 'order_number': order.order_number},
            message='Thank you for your tip!',
            status=status.HTTP_201_CREATED,
        )
