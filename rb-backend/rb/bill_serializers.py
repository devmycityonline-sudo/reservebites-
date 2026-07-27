from decimal import Decimal

from rest_framework import serializers

from rb.order_models import Bill, Order


class BillSerializer(serializers.ModelSerializer):
    order_id = serializers.IntegerField(source='order.id', read_only=True)
    delivery_fee = serializers.SerializerMethodField()
    platform_fee = serializers.SerializerMethodField()
    balance_due = serializers.SerializerMethodField()
    amount_paid = serializers.SerializerMethodField()
    cgst_percent = serializers.SerializerMethodField()
    cgst_amount = serializers.SerializerMethodField()
    sgst_percent = serializers.SerializerMethodField()
    sgst_amount = serializers.SerializerMethodField()
    igst_percent = serializers.SerializerMethodField()
    igst_amount = serializers.SerializerMethodField()
    cess_amount = serializers.SerializerMethodField()
    gst_mode = serializers.SerializerMethodField()

    class Meta:
        model = Bill
        fields = [
            'id',
            'order_id',
            'subtotal',
            'service_charge_percent',
            'service_charge_amount',
            'gst_percent',
            'gst_amount',
            'gst_mode',
            'cgst_percent',
            'cgst_amount',
            'sgst_percent',
            'sgst_amount',
            'igst_percent',
            'igst_amount',
            'cess_amount',
            'discount_amount',
            'discount_type',
            'discount_value',
            'discount_reason',
            'delivery_fee',
            'platform_fee',
            'total',
            'amount_paid',
            'balance_due',
            'status',
            'paid_at',
            'created_at',
        ]

    def _order(self, obj: Bill) -> Order:
        return obj.order

    def get_gst_mode(self, obj: Bill) -> str:
        order = self._order(obj)
        if (order.igst_amount or Decimal('0')) > 0:
            return 'inter_state'
        return 'intra_state'

    def get_cgst_amount(self, obj: Bill) -> str:
        return str((self._order(obj).cgst_amount or Decimal('0')).quantize(Decimal('0.01')))

    def get_sgst_amount(self, obj: Bill) -> str:
        return str((self._order(obj).sgst_amount or Decimal('0')).quantize(Decimal('0.01')))

    def get_igst_amount(self, obj: Bill) -> str:
        return str((self._order(obj).igst_amount or Decimal('0')).quantize(Decimal('0.01')))

    def get_cess_amount(self, obj: Bill) -> str:
        return str((self._order(obj).cess_amount or Decimal('0')).quantize(Decimal('0.01')))

    def get_cgst_percent(self, obj: Bill) -> str:
        """Blended display % from snapshot amounts (not flat branch rate)."""
        order = self._order(obj)
        taxable = order.taxable_value or Decimal('0')
        if taxable <= 0:
            return '0.00'
        return str(
            ((order.cgst_amount or Decimal('0')) / taxable * Decimal('100')).quantize(Decimal('0.01'))
        )

    def get_sgst_percent(self, obj: Bill) -> str:
        order = self._order(obj)
        taxable = order.taxable_value or Decimal('0')
        if taxable <= 0:
            return '0.00'
        return str(
            ((order.sgst_amount or Decimal('0')) / taxable * Decimal('100')).quantize(Decimal('0.01'))
        )

    def get_igst_percent(self, obj: Bill) -> str:
        order = self._order(obj)
        taxable = order.taxable_value or Decimal('0')
        if taxable <= 0:
            return '0.00'
        return str(
            ((order.igst_amount or Decimal('0')) / taxable * Decimal('100')).quantize(Decimal('0.01'))
        )

    def get_delivery_fee(self, obj: Bill) -> str:
        if obj.delivery_fee is not None and obj.delivery_fee > 0:
            return str(obj.delivery_fee)
        return str(obj.order.delivery_fee or Decimal('0'))

    def get_amount_paid(self, obj: Bill) -> str:
        from rb.bill_payment_services import _bill_amount_paid

        paid = obj.amount_paid if obj.amount_paid and obj.amount_paid > 0 else _bill_amount_paid(obj)
        return str(paid)

    def get_balance_due(self, obj: Bill) -> str:
        from rb.bill_payment_services import _bill_balance_due

        return str(_bill_balance_due(obj))

    def get_platform_fee(self, obj: Bill) -> str:
        return str(obj.order.platform_fee or Decimal('0'))

    def to_representation(self, instance):
        data = super().to_representation(instance)
        for key in (
            'subtotal',
            'service_charge_percent',
            'service_charge_amount',
            'gst_percent',
            'gst_amount',
            'discount_amount',
            'total',
        ):
            if key in data and data[key] is not None:
                data[key] = str(data[key])
        return data
