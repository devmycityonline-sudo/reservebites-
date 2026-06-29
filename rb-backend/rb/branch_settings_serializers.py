from decimal import Decimal

from rest_framework import serializers

from rb.branch_settings_services import DEFAULT_DELIVERY_FEE, DEFAULT_DELIVERY_FEE_TYPE
from rb.models import Branch


class BranchSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = Branch
        fields = [
            'delivery_fee',
            'delivery_fee_type',
            'pos_service_charge_percent',
            'pos_gst_percent',
            'pos_gst_mode',
        ]

    def to_representation(self, instance):
        data = super().to_representation(instance)
        if data.get('delivery_fee') is None:
            data['delivery_fee'] = str(DEFAULT_DELIVERY_FEE)
        else:
            data['delivery_fee'] = str(Decimal(data['delivery_fee']).quantize(Decimal('0.01')))
        if not data.get('delivery_fee_type'):
            data['delivery_fee_type'] = DEFAULT_DELIVERY_FEE_TYPE
        return data


class BranchSettingsUpdateSerializer(serializers.Serializer):
    delivery_fee = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=Decimal('0'), required=False)
    delivery_fee_type = serializers.ChoiceField(choices=['flat'], required=False)

    def validate_delivery_fee_type(self, value):
        # Reserved for percent-based fees in a future release
        return value or 'flat'
