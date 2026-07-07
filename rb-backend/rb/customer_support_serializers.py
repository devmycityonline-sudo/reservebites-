from rest_framework import serializers

from rb.platform_models import SupportTicket, TicketMessage


class CustomerSupportTicketListSerializer(serializers.ModelSerializer):
    order_number = serializers.CharField(source='order.order_number', read_only=True, default=None)
    restaurant_name = serializers.CharField(source='order.restaurant.name', read_only=True, default=None)
    category_label = serializers.SerializerMethodField()

    class Meta:
        model = SupportTicket
        fields = [
            'id',
            'ticket_number',
            'subject',
            'category',
            'category_label',
            'status',
            'order_id',
            'order_number',
            'restaurant_name',
            'due_at',
            'created_at',
            'updated_at',
        ]
        read_only_fields = fields

    def get_category_label(self, obj):
        if not obj.category:
            return ''
        return obj.get_category_display()


class CustomerSupportTicketCreateSerializer(serializers.Serializer):
    order_id = serializers.IntegerField()
    category = serializers.ChoiceField(choices=SupportTicket.Category.choices)
    description = serializers.CharField(min_length=10, max_length=4000)

    def validate_order_id(self, value):
        from rb.order_models import Order

        user = self.context['request'].user
        order = Order.objects.select_related('restaurant').filter(pk=value, user=user).first()
        if order is None:
            raise serializers.ValidationError('Order not found.')
        self.context['order'] = order
        return value

    def validate(self, attrs):
        order = self.context.get('order')
        if order is None:
            return attrs
        active = SupportTicket.objects.filter(
            user=self.context['request'].user,
            order=order,
            status__in=[SupportTicket.Status.OPEN, SupportTicket.Status.IN_PROGRESS],
        ).exists()
        if active:
            raise serializers.ValidationError(
                'You already have an open support request for this order. Check My Support Tickets.'
            )
        return attrs


class CustomerTicketMessageSerializer(serializers.ModelSerializer):
    sender_name = serializers.CharField(source='sender.full_name', read_only=True)
    is_staff = serializers.SerializerMethodField()

    class Meta:
        model = TicketMessage
        fields = ['id', 'sender_name', 'is_staff', 'message', 'created_at']
        read_only_fields = fields

    def get_is_staff(self, obj):
        from rb.models import User

        return obj.sender.role != User.Role.CUSTOMER


class CustomerSupportTicketDetailSerializer(CustomerSupportTicketListSerializer):
    messages = CustomerTicketMessageSerializer(many=True, read_only=True)
    order_total = serializers.CharField(source='order.total_amount', read_only=True, default=None)

    class Meta(CustomerSupportTicketListSerializer.Meta):
        fields = CustomerSupportTicketListSerializer.Meta.fields + ['order_total', 'messages']
