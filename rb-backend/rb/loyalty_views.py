from decimal import Decimal

from rest_framework import serializers
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from rb.permissions import IsSuperAdmin
from rb.loyalty_config_services import (
    audit_model_field_changes,
    get_loyalty_expiry_config,
    get_loyalty_program_config,
    get_loyalty_redemption_config,
    get_loyalty_reporting_metrics,
    log_loyalty_setting_change,
    serialize_customer_redemption_rules,
)
from rb.loyalty_models import (
    LoyaltyExpiryConfig,
    LoyaltyProgramConfig,
    LoyaltyRedemptionConfig,
    LoyaltySettingsAuditLog,
    LoyaltyTierConfig,
    LoyaltyTransaction,
)
from rb.loyalty_services import (
    get_available_points_balance,
    resolve_tier_for_lifetime_points,
    sync_profile_loyalty_balance,
    validate_loyalty_redemption,
)
from rb.models import CustomerProfile


class LoyaltyProgramConfigSerializer(serializers.ModelSerializer):
    class Meta:
        model = LoyaltyProgramConfig
        fields = [
            'is_enabled',
            'points_per_currency_unit',
            'minimum_order_value_to_earn',
            'earn_base',
            'max_points_per_order',
            'max_points_per_day',
            'birthday_bonus_points',
            'discount_funded_by',
            'updated_at',
        ]
        read_only_fields = ['updated_at']


class LoyaltyTierConfigSerializer(serializers.ModelSerializer):
    tier_name = serializers.CharField(source='label')

    class Meta:
        model = LoyaltyTierConfig
        fields = [
            'id',
            'tier',
            'tier_name',
            'multiplier',
            'lifetime_points_threshold',
            'perks',
            'display_order',
            'is_active',
            'updated_at',
        ]
        read_only_fields = ['tier', 'updated_at']

    def validate(self, attrs):
        attrs = super().validate(attrs)
        instance = self.instance
        if instance and instance.tier == 'bronze':
            threshold = attrs.get('lifetime_points_threshold', instance.lifetime_points_threshold)
            if threshold != 0:
                raise serializers.ValidationError({
                    'lifetime_points_threshold': 'Bronze tier threshold must remain 0.',
                })
        return attrs


class LoyaltyRedemptionConfigSerializer(serializers.ModelSerializer):
    class Meta:
        model = LoyaltyRedemptionConfig
        fields = [
            'point_value_inr',
            'min_redeem_points',
            'redeem_increment',
            'max_redeem_percent_of_order',
            'updated_at',
        ]
        read_only_fields = ['updated_at']


class LoyaltyExpiryConfigSerializer(serializers.ModelSerializer):
    class Meta:
        model = LoyaltyExpiryConfig
        fields = [
            'expiry_duration',
            'expiry_unit',
            'expiry_warning_days',
            'updated_at',
        ]
        read_only_fields = ['updated_at']


class LoyaltySettingsAuditLogSerializer(serializers.ModelSerializer):
    admin_name = serializers.SerializerMethodField()

    class Meta:
        model = LoyaltySettingsAuditLog
        fields = [
            'id',
            'section',
            'field_name',
            'old_value',
            'new_value',
            'admin_name',
            'created_at',
        ]

    def get_admin_name(self, obj):
        if not obj.admin_user_id:
            return 'System'
        return obj.admin_user.full_name or obj.admin_user.username


class LoyaltyTransactionSerializer(serializers.ModelSerializer):
    order_number = serializers.SerializerMethodField()

    class Meta:
        model = LoyaltyTransaction
        fields = [
            'id',
            'transaction_type',
            'points',
            'order_number',
            'description',
            'created_at',
        ]

    def get_order_number(self, obj):
        return obj.order.order_number if obj.order_id else None


class CustomerLoyaltyConfigView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(serialize_customer_redemption_rules())


class CustomerLoyaltySummaryView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        profile, _ = CustomerProfile.objects.get_or_create(user=request.user)
        sync_profile_loyalty_balance(request.user)
        profile.refresh_from_db()

        tier = profile.loyalty_tier
        tier_config = resolve_tier_for_lifetime_points(profile.lifetime_points_earned)
        transactions = (
            LoyaltyTransaction.objects.filter(user=request.user)
            .select_related('order')
            .order_by('-created_at')[:50]
        )
        redemption_rules = serialize_customer_redemption_rules()

        return Response({
            'points_balance': profile.loyalty_points,
            'lifetime_points_earned': profile.lifetime_points_earned,
            'tier': tier.value if hasattr(tier, 'value') else str(tier),
            'tier_label': tier.label if hasattr(tier, 'label') else str(tier),
            'tier_perks': tier_config.perks if tier_config else [],
            'is_enabled': redemption_rules['is_enabled'],
            'redemption': redemption_rules,
            'transactions': LoyaltyTransactionSerializer(transactions, many=True).data,
        })


class LoyaltyRedemptionPreviewView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        points = int(request.data.get('points_to_redeem') or 0)
        payable = request.data.get('payable_amount')
        try:
            payable_amount = serializers.DecimalField(max_digits=10, decimal_places=2).to_internal_value(payable)
        except Exception:
            return Response({'detail': 'payable_amount is required.'}, status=400)

        balance = get_available_points_balance(request.user)
        try:
            discount = validate_loyalty_redemption(
                request.user,
                points,
                payable_amount,
                available_balance=balance,
            )
        except Exception as exc:
            detail = getattr(exc, 'message', str(exc))
            return Response({'detail': detail}, status=400)

        return Response({
            'points_to_redeem': points,
            'discount_amount': str(discount),
            'available_balance': balance,
        })


def _apply_loyalty_settings_patch(admin_user, data: dict) -> dict:
    updated: dict = {}

    if 'program' in data:
        program = get_loyalty_program_config()
        serializer = LoyaltyProgramConfigSerializer(program, data=data['program'], partial=True)
        serializer.is_valid(raise_exception=True)
        validated = serializer.validated_data
        audit_model_field_changes(admin_user, program, validated, section='program')
        serializer.save()
        updated['program'] = serializer.data

    if 'redemption' in data:
        redemption = get_loyalty_redemption_config()
        serializer = LoyaltyRedemptionConfigSerializer(redemption, data=data['redemption'], partial=True)
        serializer.is_valid(raise_exception=True)
        validated = serializer.validated_data
        audit_model_field_changes(admin_user, redemption, validated, section='redemption')
        serializer.save()
        updated['redemption'] = serializer.data

    if 'expiry' in data:
        expiry = get_loyalty_expiry_config()
        serializer = LoyaltyExpiryConfigSerializer(expiry, data=data['expiry'], partial=True)
        serializer.is_valid(raise_exception=True)
        validated = serializer.validated_data
        audit_model_field_changes(admin_user, expiry, validated, section='expiry')
        serializer.save()
        updated['expiry'] = serializer.data

    if 'tiers' in data:
        tier_payload = data['tiers']
        if not isinstance(tier_payload, list):
            raise serializers.ValidationError({'tiers': 'tiers must be a list.'})
        updated_tiers = []
        for item in tier_payload:
            tier_id = item.get('id')
            if not tier_id:
                continue
            config = LoyaltyTierConfig.objects.filter(pk=tier_id).first()
            if not config:
                continue
            serializer = LoyaltyTierConfigSerializer(config, data=item, partial=True)
            serializer.is_valid(raise_exception=True)
            validated = serializer.validated_data
            if config.tier == 'bronze' and validated.get('lifetime_points_threshold', config.lifetime_points_threshold) != 0:
                raise serializers.ValidationError({
                    'lifetime_points_threshold': 'Bronze tier threshold must remain 0.',
                })
            for field_name, new_value in validated.items():
                log_loyalty_setting_change(
                    admin_user,
                    section='tier',
                    field_name=f'{config.tier}.{field_name}',
                    old_value=getattr(config, field_name),
                    new_value=new_value,
                )
            serializer.save()
            updated_tiers.append(serializer.data)
        updated['tiers'] = updated_tiers

    return updated


class AdminLoyaltySettingsView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def get(self, request):
        program = get_loyalty_program_config()
        redemption = get_loyalty_redemption_config()
        expiry = get_loyalty_expiry_config()
        tiers = LoyaltyTierConfig.objects.order_by('display_order', 'lifetime_points_threshold')
        audit_log = LoyaltySettingsAuditLog.objects.select_related('admin_user').order_by('-created_at')[:50]

        return Response({
            'program': LoyaltyProgramConfigSerializer(program).data,
            'tiers': LoyaltyTierConfigSerializer(tiers, many=True).data,
            'redemption': LoyaltyRedemptionConfigSerializer(redemption).data,
            'expiry': LoyaltyExpiryConfigSerializer(expiry).data,
            'metrics': get_loyalty_reporting_metrics(),
            'audit_log': LoyaltySettingsAuditLogSerializer(audit_log, many=True).data,
        })

    def patch(self, request):
        try:
            updated = _apply_loyalty_settings_patch(request.user, request.data)
        except serializers.ValidationError as exc:
            return Response(exc.detail, status=400)

        if not updated:
            return Response({'detail': 'No settings provided.'}, status=400)

        return AdminLoyaltySettingsView.get(self, request)


# Backward-compatible tier endpoints
class AdminLoyaltyTierConfigListView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def get(self, request):
        configs = LoyaltyTierConfig.objects.order_by('display_order', 'lifetime_points_threshold')
        return Response(LoyaltyTierConfigSerializer(configs, many=True).data)

    def patch(self, request):
        payload = request.data if isinstance(request.data, dict) else {}
        tiers = request.data if isinstance(request.data, list) else payload.get('tiers', [])
        try:
            updated = _apply_loyalty_settings_patch(request.user, {'tiers': tiers})
        except serializers.ValidationError as exc:
            return Response(exc.detail, status=400)
        return Response(updated.get('tiers', []))


class AdminLoyaltyTierConfigDetailView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def patch(self, request, pk):
        config = LoyaltyTierConfig.objects.filter(pk=pk).first()
        if not config:
            return Response({'detail': 'Not found.'}, status=404)
        item = dict(request.data)
        item['id'] = pk
        try:
            updated = _apply_loyalty_settings_patch(request.user, {'tiers': [item]})
        except serializers.ValidationError as exc:
            return Response(exc.detail, status=400)
        tiers = updated.get('tiers', [])
        return Response(tiers[0] if tiers else {})
