from rest_framework import serializers

from rb.device_provisioning_models import SuperadminPricingConfig
from rb.device_provisioning_services import (
    compute_branch_cost_breakdown,
    get_branch_device_quantities,
)


class SuperadminPricingConfigSerializer(serializers.ModelSerializer):
    PRICE_FIELDS = (
        'per_outlet_price',
        'kiosk_addon_price',
        'pos_addon_price',
        'kds_addon_price',
    )

    class Meta:
        model = SuperadminPricingConfig
        fields = (
            'per_outlet_price',
            'kiosk_addon_price',
            'pos_addon_price',
            'kds_addon_price',
            'is_configured',
            'updated_at',
        )
        read_only_fields = ('is_configured', 'updated_at')

    def validate(self, attrs):
        errors = {}
        for field in self.PRICE_FIELDS:
            if field not in attrs:
                continue
            value = attrs[field]
            if value is None:
                continue
            if value < 0:
                errors[field] = 'Must be zero or greater.'
        if errors:
            raise serializers.ValidationError(errors)
        return attrs

    def update(self, instance, validated_data):
        instance = super().update(instance, validated_data)
        instance.is_configured = instance.per_outlet_price > 0
        instance.save(update_fields=['is_configured'])
        return instance


class BranchDeviceAllocationReadSerializer(serializers.Serializer):
    kiosk_qty = serializers.IntegerField()
    pos_qty = serializers.IntegerField()
    kds_qty = serializers.IntegerField()
    monthly_cost = serializers.DecimalField(max_digits=12, decimal_places=2)


def serialize_branch_device_summary(branch, pricing=None):
    """Live cost from current pricing × current allocation quantities (never stored)."""
    pricing = pricing or SuperadminPricingConfig.get_solo()
    quantities = get_branch_device_quantities(branch)
    breakdown = compute_branch_cost_breakdown(quantities, pricing)
    return {
        'kiosk_qty': quantities['kiosk'],
        'pos_qty': quantities['pos'],
        'kds_qty': quantities['kds'],
        'outlet_fee': breakdown['outlet_fee'],
        'extra_kiosk_cost': breakdown['extra_kiosk_cost'],
        'extra_pos_cost': breakdown['extra_pos_cost'],
        'extra_kds_cost': breakdown['extra_kds_cost'],
        'monthly_cost': breakdown['monthly_cost'],
    }
