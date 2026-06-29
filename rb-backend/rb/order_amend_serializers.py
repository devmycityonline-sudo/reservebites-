from decimal import Decimal

from rest_framework import serializers

from rb.order_models import OrderAmendment, SplitBill, SplitBillPayment
from rb.takeaway_serializers import TakeawayOrderItemInputSerializer


class OrderAmendAddItemSerializer(TakeawayOrderItemInputSerializer):
    pass


class OrderAmendRemoveItemSerializer(serializers.Serializer):
    order_item_id = serializers.IntegerField()
    quantity = serializers.IntegerField(min_value=1)


class OrderAmendSerializer(serializers.Serializer):
    add_items = OrderAmendAddItemSerializer(many=True, required=False, default=list)
    remove_items = OrderAmendRemoveItemSerializer(many=True, required=False, default=list)
    note = serializers.CharField(required=False, allow_blank=True, default='')


class OrderAmendmentSerializer(serializers.ModelSerializer):
    amended_by_name = serializers.SerializerMethodField()
    added_count = serializers.SerializerMethodField()
    removed_count = serializers.SerializerMethodField()

    class Meta:
        model = OrderAmendment
        fields = [
            'id',
            'amend_number',
            'added_items',
            'removed_items',
            'note',
            'amended_by',
            'amended_by_name',
            'amended_at',
            'added_count',
            'removed_count',
        ]

    def get_amended_by_name(self, obj):
        if not obj.amended_by_id:
            return ''
        return obj.amended_by.full_name or obj.amended_by.email or ''

    def get_added_count(self, obj):
        return len(obj.added_items or [])

    def get_removed_count(self, obj):
        return len(obj.removed_items or [])


class SplitBillItemAllocationSerializer(serializers.Serializer):
    order_item_id = serializers.IntegerField()
    quantity = serializers.IntegerField(min_value=1)


class SplitBillInputSerializer(serializers.Serializer):
    label = serializers.CharField(max_length=50, required=False, allow_blank=True, default='')
    items = SplitBillItemAllocationSerializer(many=True)


class CreateSplitBillsSerializer(serializers.Serializer):
    splits = SplitBillInputSerializer(many=True)


class SplitBillPaymentCreateSerializer(serializers.Serializer):
    amount = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=Decimal('0.01'))
    method = serializers.ChoiceField(choices=SplitBillPayment.Method.choices)
    reference_number = serializers.CharField(required=False, allow_blank=True, default='')


class SplitBillPaymentSerializer(serializers.ModelSerializer):
    recorded_by_name = serializers.SerializerMethodField()

    class Meta:
        model = SplitBillPayment
        fields = [
            'id',
            'split_bill_id',
            'amount',
            'method',
            'reference_number',
            'recorded_at',
            'recorded_by',
            'recorded_by_name',
        ]

    def get_recorded_by_name(self, obj):
        if not obj.recorded_by_id:
            return ''
        return obj.recorded_by.full_name or obj.recorded_by.email or ''

    def to_representation(self, instance):
        data = super().to_representation(instance)
        if data.get('amount') is not None:
            data['amount'] = str(Decimal(data['amount']).quantize(Decimal('0.01')))
        return data


class SplitBillSerializer(serializers.ModelSerializer):
    payments = SplitBillPaymentSerializer(many=True, read_only=True)
    balance_due = serializers.SerializerMethodField()
    amount_paid = serializers.SerializerMethodField()

    class Meta:
        model = SplitBill
        fields = [
            'id',
            'parent_order_id',
            'split_index',
            'label',
            'item_allocations',
            'subtotal',
            'service_charge_amount',
            'gst_amount',
            'delivery_fee',
            'discount_amount',
            'total',
            'amount_paid',
            'balance_due',
            'status',
            'paid_at',
            'created_at',
            'payments',
        ]

    def get_amount_paid(self, obj):
        from rb.split_bill_services import _split_amount_paid

        return str(_split_amount_paid(obj))

    def get_balance_due(self, obj):
        from rb.split_bill_services import _split_balance_due

        return str(_split_balance_due(obj))

    def to_representation(self, instance):
        data = super().to_representation(instance)
        for key in (
            'subtotal',
            'service_charge_amount',
            'gst_amount',
            'delivery_fee',
            'discount_amount',
            'total',
        ):
            if key in data and data[key] is not None:
                data[key] = str(data[key])
        return data
