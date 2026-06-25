from rest_framework import serializers

from rb.platform_models import PlatformBanner, PlatformOffer, PlatformSettings, SupportTicket, TicketMessage


def absolute_media_url(request, file_field):
    if not file_field:
        return None
    try:
        url = file_field.url
    except (ValueError, AttributeError):
        return None
    if request and url and not url.startswith(('http://', 'https://')):
        return request.build_absolute_uri(url)
    return url


class PlatformSettingsSerializer(serializers.ModelSerializer):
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

    class Meta:
        model = SupportTicket
        fields = [
            'id', 'ticket_number', 'user', 'user_name', 'user_email',
            'subject', 'status', 'priority', 'assigned_to', 'assigned_to_name',
            'created_at', 'updated_at',
        ]

    def get_assigned_to_name(self, obj):
        return obj.assigned_to.full_name if obj.assigned_to else None


class SupportTicketDetailSerializer(SupportTicketListSerializer):
    messages = TicketMessageSerializer(many=True, read_only=True)

    class Meta(SupportTicketListSerializer.Meta):
        fields = SupportTicketListSerializer.Meta.fields + ['messages']
