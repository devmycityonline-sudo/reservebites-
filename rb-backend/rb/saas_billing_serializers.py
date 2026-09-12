from rest_framework import serializers

from rb.saas_billing_models import (
    AddonModule,
    BranchAddonSubscription,
    Invoice,
    InvoiceLineItem,
    PricingOffer,
    RestaurantSubscription,
    SaaSBillingConfig,
    SubscriptionPlan,
)


class SubscriptionPlanSerializer(serializers.ModelSerializer):
    class Meta:
        model = SubscriptionPlan
        fields = (
            'id',
            'name',
            'tier',
            'description',
            'price_monthly_per_branch',
            'price_annual_per_branch',
            'included_kds',
            'included_pos',
            'included_kiosk',
            'included_branches',
            'included_captain_app',
            'max_orders_per_month',
            'is_active',
            'sort_order',
            'razorpay_plan_id_monthly',
            'razorpay_plan_id_annual',
            'created_at',
            'updated_at',
        )
        read_only_fields = ('created_at', 'updated_at')


class AddonModuleSerializer(serializers.ModelSerializer):
    class Meta:
        model = AddonModule
        fields = (
            'id',
            'code',
            'name',
            'description',
            'billing_unit',
            'price_monthly',
            'price_annual',
            'is_active',
            'created_at',
            'updated_at',
        )
        read_only_fields = ('created_at', 'updated_at')


class PricingOfferSerializer(serializers.ModelSerializer):
    is_valid = serializers.SerializerMethodField()

    class Meta:
        model = PricingOffer
        fields = (
            'id',
            'name',
            'applies_to',
            'plan',
            'addon',
            'discount_type',
            'discount_value',
            'valid_from',
            'valid_to',
            'free_duration_months',
            'free_duration_days',
            'coupon_code',
            'max_redemptions',
            'times_redeemed',
            'is_active',
            'is_valid',
            'created_at',
            'updated_at',
        )
        read_only_fields = ('times_redeemed', 'created_at', 'updated_at', 'is_valid')

    def get_is_valid(self, obj):
        return obj.is_valid_now()

    def validate(self, attrs):
        code = (attrs.get('coupon_code') or '').strip()
        if 'coupon_code' in attrs:
            attrs['coupon_code'] = code
        return attrs


class RestaurantSubscriptionSerializer(serializers.ModelSerializer):
    plan_detail = SubscriptionPlanSerializer(source='plan', read_only=True)
    write_allowed = serializers.BooleanField(source='is_write_allowed', read_only=True)
    trial_days_remaining = serializers.IntegerField(read_only=True)

    class Meta:
        model = RestaurantSubscription
        fields = (
            'id',
            'restaurant',
            'plan',
            'plan_detail',
            'billing_cycle',
            'status',
            'trial_ends_at',
            'current_period_start',
            'current_period_end',
            'next_billing_date',
            'auto_renew',
            'cancel_at_period_end',
            'write_allowed',
            'trial_days_remaining',
            'razorpay_subscription_id',
            'created_at',
            'updated_at',
        )
        read_only_fields = (
            'restaurant',
            'status',
            'trial_ends_at',
            'current_period_start',
            'current_period_end',
            'next_billing_date',
            'razorpay_subscription_id',
            'created_at',
            'updated_at',
            'write_allowed',
            'trial_days_remaining',
        )


class BranchAddonSubscriptionSerializer(serializers.ModelSerializer):
    addon_detail = AddonModuleSerializer(source='addon', read_only=True)
    branch_name = serializers.CharField(source='branch.name', read_only=True)

    class Meta:
        model = BranchAddonSubscription
        fields = (
            'id',
            'branch',
            'branch_name',
            'addon',
            'addon_detail',
            'quantity',
            'is_active',
            'activated_at',
            'deactivated_at',
            'created_at',
            'updated_at',
        )
        read_only_fields = ('activated_at', 'deactivated_at', 'created_at', 'updated_at')


class InvoiceLineItemSerializer(serializers.ModelSerializer):
    branch_name = serializers.CharField(source='branch.name', read_only=True, default=None)

    class Meta:
        model = InvoiceLineItem
        fields = (
            'id',
            'branch',
            'branch_name',
            'item_type',
            'description',
            'quantity',
            'unit_price',
            'discount_applied',
            'line_total',
        )


class InvoiceSerializer(serializers.ModelSerializer):
    line_items = InvoiceLineItemSerializer(many=True, read_only=True)

    class Meta:
        model = Invoice
        fields = (
            'id',
            'restaurant',
            'period_start',
            'period_end',
            'billing_cycle',
            'subtotal',
            'discount_total',
            'gst_amount',
            'grand_total',
            'status',
            'razorpay_invoice_id',
            'razorpay_addon_payment_link',
            'generated_at',
            'paid_at',
            'line_items',
        )


class ActivateAddonsOnlySerializer(serializers.Serializer):
    billing_cycle = serializers.ChoiceField(choices=['monthly', 'annual'])
    coupon_code = serializers.CharField(required=False, allow_blank=True, default='')


class ActivateSubscriptionSerializer(serializers.Serializer):
    plan_id = serializers.IntegerField()
    billing_cycle = serializers.ChoiceField(choices=['monthly', 'annual'])
    coupon_code = serializers.CharField(required=False, allow_blank=True, default='')
    razorpay_plan_id = serializers.CharField(
        required=False,
        allow_blank=True,
        default='',
        help_text='Razorpay plan id for base-plan subscription (configured per RB plan).',
    )


class UpsertBranchAddonSerializer(serializers.Serializer):
    branch_id = serializers.IntegerField()
    addon_id = serializers.IntegerField()
    quantity = serializers.IntegerField(min_value=0)
    confirm_proration = serializers.BooleanField(default=False)


class RedeemCouponSerializer(serializers.Serializer):
    coupon_code = serializers.CharField()


class SaaSBillingConfigSerializer(serializers.ModelSerializer):
    manual_offline_billing_enabled_by_name = serializers.SerializerMethodField()

    class Meta:
        model = SaaSBillingConfig
        fields = (
            'trial_period_days',
            'trial_enabled',
            'past_due_grace_days',
            'manual_offline_billing',
            'manual_offline_billing_reason',
            'manual_offline_billing_enabled_at',
            'manual_offline_billing_enabled_by',
            'manual_offline_billing_enabled_by_name',
            'updated_at',
        )
        read_only_fields = (
            'manual_offline_billing_enabled_at',
            'manual_offline_billing_enabled_by',
            'manual_offline_billing_enabled_by_name',
            'updated_at',
        )

    def get_manual_offline_billing_enabled_by_name(self, obj):
        user = obj.manual_offline_billing_enabled_by
        if user is None:
            return None
        return user.full_name or user.username or user.email

    def validate(self, attrs):
        instance = self.instance
        enabling = attrs.get('manual_offline_billing')
        reason = (attrs.get('manual_offline_billing_reason') or '').strip()
        if instance is not None:
            was_enabled = bool(instance.manual_offline_billing)
            will_enable = bool(enabling) if enabling is not None else was_enabled
            if will_enable and not was_enabled and not reason:
                raise serializers.ValidationError(
                    {
                        'manual_offline_billing_reason': (
                            'A reason is required when enabling manual offline billing.'
                        ),
                    }
                )
            if will_enable and not reason and (enabling is True or was_enabled):
                existing_reason = (instance.manual_offline_billing_reason or '').strip()
                if not existing_reason:
                    raise serializers.ValidationError(
                        {
                            'manual_offline_billing_reason': (
                                'A reason is required while manual offline billing is enabled.'
                            ),
                        }
                    )
        elif enabling and not reason:
            raise serializers.ValidationError(
                {
                    'manual_offline_billing_reason': (
                        'A reason is required when enabling manual offline billing.'
                    ),
                }
            )
        return attrs

    def validate_trial_period_days(self, value):
        if value < 1:
            raise serializers.ValidationError('Trial period must be at least 1 day.')
        if value > 365:
            raise serializers.ValidationError('Trial period cannot exceed 365 days.')
        return value

    def validate_past_due_grace_days(self, value):
        if value < 0:
            raise serializers.ValidationError('Grace days cannot be negative.')
        if value > 30:
            raise serializers.ValidationError('Grace days cannot exceed 30.')
        return value
