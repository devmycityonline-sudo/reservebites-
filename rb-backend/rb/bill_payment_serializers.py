from decimal import Decimal

from rest_framework import serializers

from rb.order_models import BillPayment


class BillPaymentCreateSerializer(serializers.Serializer):
    amount = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=Decimal('0.01'))
    method = serializers.ChoiceField(choices=BillPayment.Method.choices)
    reference_number = serializers.CharField(required=False, allow_blank=True, default='')


class BillPaymentSerializer(serializers.ModelSerializer):
    recorded_by_name = serializers.SerializerMethodField()

    class Meta:
        model = BillPayment
        fields = [
            'id',
            'bill_id',
            'order_id',
            'amount',
            'method',
            'reference_number',
            'recorded_at',
            'recorded_by',
            'recorded_by_name',
        ]
        read_only_fields = fields

    def get_recorded_by_name(self, obj):
        if not obj.recorded_by_id:
            return ''
        return obj.recorded_by.full_name or obj.recorded_by.email or ''

    def to_representation(self, instance):
        data = super().to_representation(instance)
        if data.get('amount') is not None:
            data['amount'] = str(Decimal(data['amount']).quantize(Decimal('0.01')))
        return data
