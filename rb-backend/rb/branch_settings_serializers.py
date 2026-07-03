from decimal import Decimal

from django.contrib.auth.hashers import make_password
from rest_framework import serializers

from rb.branch_settings_services import DEFAULT_DELIVERY_FEE, DEFAULT_DELIVERY_FEE_TYPE
from rb.models import Branch


class BranchSettingsSerializer(serializers.ModelSerializer):
    has_pos_manager_pin = serializers.SerializerMethodField()

    class Meta:
        model = Branch
        fields = [
            'delivery_fee',
            'delivery_fee_type',
            'pos_service_charge_percent',
            'pos_gst_percent',
            'pos_gst_mode',
            'pos_discount_auto_limit_percent',
            'has_pos_manager_pin',
        ]

    def get_has_pos_manager_pin(self, obj) -> bool:
        return bool(obj.pos_manager_pin)

    def to_representation(self, instance):
        data = super().to_representation(instance)
        if data.get('delivery_fee') is None:
            data['delivery_fee'] = str(DEFAULT_DELIVERY_FEE)
        else:
            data['delivery_fee'] = str(Decimal(data['delivery_fee']).quantize(Decimal('0.01')))
        if not data.get('delivery_fee_type'):
            data['delivery_fee_type'] = DEFAULT_DELIVERY_FEE_TYPE
        if data.get('pos_discount_auto_limit_percent') is not None:
            data['pos_discount_auto_limit_percent'] = str(
                Decimal(data['pos_discount_auto_limit_percent']).quantize(Decimal('0.01')),
            )
        return data


class BranchSettingsUpdateSerializer(serializers.Serializer):
    delivery_fee = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=Decimal('0'), required=False)
    delivery_fee_type = serializers.ChoiceField(choices=['flat'], required=False)
    pos_discount_auto_limit_percent = serializers.DecimalField(
        max_digits=5,
        decimal_places=2,
        min_value=Decimal('0'),
        max_value=Decimal('100'),
        required=False,
    )
    pos_manager_pin = serializers.CharField(required=False, allow_blank=True, max_length=20, write_only=True)

    def validate_delivery_fee_type(self, value):
        return value or 'flat'

    def validate_pos_manager_pin(self, value):
        raw = (value or '').strip()
        if not raw:
            return ''
        if not raw.isdigit() or len(raw) < 4 or len(raw) > 8:
            raise serializers.ValidationError('Manager PIN must be 4–8 digits.')
        return raw
