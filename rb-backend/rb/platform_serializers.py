from rest_framework import serializers

from rb.media_url_utils import build_media_absolute_url_from_field
from rb.platform_models import PlatformBanner, PlatformCoupon, PlatformOffer, PlatformSettings, SupportTicket, TicketMessage


def absolute_media_url(request, file_field):
    return build_media_absolute_url_from_field(request, file_field)


class PlatformSettingsSerializer(serializers.ModelSerializer):
    PERCENT_FIELDS = (
        'commission_delivery',
        'commission_dine_in',
        'commission_takeaway',
        'commission_drive_through',
        'gst_percent',
    )
    NON_NEGATIVE_FIELDS = (
        'default_delivery_fee',
        'min_order_amount',
    )

    class Meta:
        model = PlatformSettings
        fields = [
            'commission_delivery',
            'commission_dine_in',
            'commission_takeaway',
            'commission_drive_through',
            'default_delivery_fee',
            'min_order_amount',
            'gst_percent',
            'feature_flag_drive_through',
            'feature_flag_dine_in',
            'feature_flag_takeaway',
            'updated_at',
        ]
        read_only_fields = ['updated_at']

    def validate(self, attrs):
        errors = {}
        for field in self.PERCENT_FIELDS:
            if field not in attrs:
                continue
            value = attrs[field]
            if value is None:
                continue
            if value < 0 or value > 100:
                errors[field] = 'Must be between 0 and 100.'
        for field in self.NON_NEGATIVE_FIELDS:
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


class PlatformBannerSerializer(serializers.ModelSerializer):
    image_url = serializers.SerializerMethodField()

    class Meta:
        model = PlatformBanner
        fields = [
            'id', 'title', 'image', 'image_url', 'link_url',
            'is_active', 'position', 'created_at',
        ]
        read_only_fields = ['id', 'created_at', 'image_url']

    def get_image_url(self, obj):
        return absolute_media_url(self.context.get('request'), obj.image)


class PlatformCouponSerializer(serializers.ModelSerializer):
    restaurant_name = serializers.CharField(source='restaurant.name', read_only=True, default=None)
    display_status = serializers.CharField(read_only=True)
    discount_label = serializers.SerializerMethodField()

    class Meta:
        model = PlatformCoupon
        fields = [
            'id',
            'code',
            'discount_type',
            'discount_value',
            'discount_funded_by',
            'max_discount',
            'min_order_amount',
            'valid_from',
            'valid_until',
            'usage_limit',
            'usage_count',
            'restaurant',
            'restaurant_name',
            'is_active',
            'display_status',
            'discount_label',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'usage_count', 'display_status', 'discount_label', 'created_at', 'updated_at']

    def get_discount_label(self, obj: PlatformCoupon) -> str:
        if obj.discount_type == PlatformCoupon.DiscountType.FREE_DELIVERY:
            label = 'Free delivery'
        elif obj.discount_type == PlatformCoupon.DiscountType.FLAT:
            label = f'₹{obj.discount_value} off'
        else:
            label = f'{obj.discount_value}% off'
            if obj.max_discount is not None:
                label += f' (max ₹{obj.max_discount})'
        if obj.min_order_amount and obj.min_order_amount > 0:
            label += f' on ₹{obj.min_order_amount}+'
        return label

    def validate_code(self, value: str) -> str:
        code = (value or '').strip().upper()
        if not code:
            raise serializers.ValidationError('Coupon code is required.')
        qs = PlatformCoupon.objects.filter(code__iexact=code)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError('This coupon code already exists.')
        return code

    def validate(self, attrs):
        discount_type = attrs.get('discount_type', getattr(self.instance, 'discount_type', None))
        discount_value = attrs.get('discount_value', getattr(self.instance, 'discount_value', 0))
        valid_from = attrs.get('valid_from', getattr(self.instance, 'valid_from', None))
        valid_until = attrs.get('valid_until', getattr(self.instance, 'valid_until', None))

        if discount_type == PlatformCoupon.DiscountType.PERCENT:
            if discount_value <= 0 or discount_value > 100:
                raise serializers.ValidationError({'discount_value': 'Percent must be between 1 and 100.'})
        elif discount_type == PlatformCoupon.DiscountType.FLAT:
            if discount_value <= 0:
                raise serializers.ValidationError({'discount_value': 'Flat discount must be greater than zero.'})

        if valid_from and valid_until and valid_until < valid_from:
            raise serializers.ValidationError({'valid_until': 'End date must be after start date.'})
        return attrs


class PlatformOfferSerializer(serializers.ModelSerializer):
    class Meta:
        model = PlatformOffer
        fields = [
            'id', 'title', 'description', 'discount_percent', 'min_order',
            'valid_until', 'is_active', 'applicable_to', 'created_at',
        ]
        read_only_fields = ['id', 'created_at']


class TicketMessageSerializer(serializers.ModelSerializer):
    sender_name = serializers.CharField(source='sender.full_name', read_only=True)
    sender_role = serializers.CharField(source='sender.role', read_only=True)

    class Meta:
        model = TicketMessage
        fields = ['id', 'sender', 'sender_name', 'sender_role', 'message', 'created_at']
        read_only_fields = ['id', 'sender', 'sender_name', 'sender_role', 'created_at']


class SupportTicketListSerializer(serializers.ModelSerializer):
    user_name = serializers.CharField(source='user.full_name', read_only=True)
    user_email = serializers.CharField(source='user.email', read_only=True)
    assigned_to_name = serializers.SerializerMethodField()
    is_overdue = serializers.SerializerMethodField()
    order_number = serializers.CharField(source='order.order_number', read_only=True, default=None)
    restaurant_name = serializers.CharField(source='order.restaurant.name', read_only=True, default=None)
    category_label = serializers.SerializerMethodField()

    class Meta:
        model = SupportTicket
        fields = [
            'id', 'ticket_number', 'user', 'user_name', 'user_email',
            'subject', 'category', 'category_label', 'status', 'priority',
            'order_id', 'order_number', 'restaurant_name',
            'assigned_to', 'assigned_to_name',
            'due_at', 'is_overdue', 'created_at', 'updated_at',
        ]

    def get_assigned_to_name(self, obj):
        return obj.assigned_to.full_name if obj.assigned_to else None

    def get_category_label(self, obj):
        if not obj.category:
            return ''
        return obj.get_category_display()

    def get_is_overdue(self, obj):
        from rb.support_sla import ticket_is_overdue

        return ticket_is_overdue(obj)


class SupportTicketDetailSerializer(SupportTicketListSerializer):
    messages = TicketMessageSerializer(many=True, read_only=True)

    class Meta(SupportTicketListSerializer.Meta):
        fields = SupportTicketListSerializer.Meta.fields + ['messages']
