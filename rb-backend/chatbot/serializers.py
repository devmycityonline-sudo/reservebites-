from rest_framework import serializers

from chatbot.models import ChatbotFAQ, ChatMessage, ChatSession, SupportTicket


class ChatbotFAQSerializer(serializers.ModelSerializer):
    class Meta:
        model = ChatbotFAQ
        fields = (
            'id',
            'question',
            'answer',
            'category',
            'keywords',
            'is_active',
            'source',
            'created_at',
            'updated_at',
        )
        read_only_fields = ('id', 'source', 'created_at', 'updated_at')


class ChatMessageSerializer(serializers.ModelSerializer):
    class Meta:
        model = ChatMessage
        fields = (
            'id',
            'session',
            'sender',
            'message',
            'matched_faq',
            'confidence_score',
            'used_context',
            'reply_tier',
            'star_rating',
            'created_at',
        )
        read_only_fields = fields


class FeedbackSerializer(serializers.Serializer):
    message_id = serializers.IntegerField()
    star_rating = serializers.IntegerField(min_value=1, max_value=5)


class ChatSessionSerializer(serializers.ModelSerializer):
    message_count = serializers.IntegerField(read_only=True, required=False)
    last_message = serializers.SerializerMethodField()
    owner_name = serializers.SerializerMethodField()
    owner_email = serializers.SerializerMethodField()
    branch_name = serializers.SerializerMethodField()
    open_ticket_id = serializers.SerializerMethodField()

    class Meta:
        model = ChatSession
        fields = (
            'id',
            'status',
            'branch',
            'branch_name',
            'owner',
            'owner_name',
            'owner_email',
            'started_at',
            'last_activity_at',
            'message_count',
            'last_message',
            'open_ticket_id',
        )
        read_only_fields = fields

    def get_last_message(self, obj):
        msg = getattr(obj, 'latest_message', None)
        if msg is None:
            msg = obj.messages.order_by('-created_at').first()
        if not msg:
            return None
        return {
            'id': msg.id,
            'sender': msg.sender,
            'message': msg.message[:160],
            'created_at': msg.created_at,
        }

    def get_owner_name(self, obj):
        user = getattr(obj, 'owner', None)
        if not user:
            return ''
        return (user.full_name or user.username or user.email or '').strip()

    def get_owner_email(self, obj):
        user = getattr(obj, 'owner', None)
        return getattr(user, 'email', '') or ''

    def get_branch_name(self, obj):
        branch = getattr(obj, 'branch', None)
        return getattr(branch, 'name', None)

    def get_open_ticket_id(self, obj):
        tid = getattr(obj, 'open_ticket_id', None)
        if tid:
            return tid
        ticket = (
            obj.tickets.filter(
                status__in=['open', 'in_progress'],
            )
            .order_by('-created_at')
            .first()
        )
        return ticket.id if ticket else None


class AskSerializer(serializers.Serializer):
    session_id = serializers.UUIDField(required=False, allow_null=True)
    message = serializers.CharField(max_length=2000, trim_whitespace=True)
    branch_id = serializers.IntegerField(required=False, allow_null=True)
    new_session = serializers.BooleanField(required=False, default=False)

    def validate_message(self, value):
        if not (value or '').strip():
            raise serializers.ValidationError('Message cannot be empty.')
        return value.strip()


class RaiseTicketSerializer(serializers.Serializer):
    session_id = serializers.UUIDField()
    bot_message_id = serializers.IntegerField(required=False, allow_null=True)
    owner_message_id = serializers.IntegerField(required=False, allow_null=True)


class SupportTicketListSerializer(serializers.ModelSerializer):
    owner_name = serializers.SerializerMethodField()
    owner_email = serializers.EmailField(source='owner.email', read_only=True)
    branch_name = serializers.CharField(source='branch.name', read_only=True, default=None)
    assigned_admin_name = serializers.SerializerMethodField()
    last_message_preview = serializers.SerializerMethodField()
    category = serializers.SerializerMethodField()

    class Meta:
        model = SupportTicket
        fields = (
            'id',
            'session',
            'subject',
            'status',
            'priority',
            'owner',
            'owner_name',
            'owner_email',
            'branch',
            'branch_name',
            'assigned_admin',
            'assigned_admin_name',
            'category',
            'last_message_preview',
            'created_at',
            'resolved_at',
        )

    def get_owner_name(self, obj):
        user = obj.owner
        return (user.full_name or user.username or user.email or '').strip()

    def get_assigned_admin_name(self, obj):
        admin = obj.assigned_admin
        if not admin:
            return None
        return (admin.full_name or admin.username or admin.email or '').strip()

    def get_last_message_preview(self, obj):
        msg = getattr(obj, 'latest_session_message', None)
        if msg is None:
            msg = obj.session.messages.order_by('-created_at').first()
        if not msg:
            return ''
        return msg.message[:140]

    def get_category(self, obj):
        faq_msg = (
            obj.session.messages.filter(matched_faq__isnull=False)
            .select_related('matched_faq')
            .order_by('-created_at')
            .first()
        )
        if faq_msg and faq_msg.matched_faq_id:
            return faq_msg.matched_faq.category
        return 'general'


class SupportTicketDetailSerializer(SupportTicketListSerializer):
    messages = serializers.SerializerMethodField()
    resolution_notes = serializers.CharField(read_only=True)

    class Meta(SupportTicketListSerializer.Meta):
        fields = SupportTicketListSerializer.Meta.fields + (
            'messages',
            'resolution_notes',
        )

    def get_messages(self, obj):
        messages = obj.session.messages.select_related('matched_faq').order_by('created_at')
        return ChatMessageSerializer(messages, many=True).data


class AdminTicketReplySerializer(serializers.Serializer):
    message = serializers.CharField(max_length=5000, trim_whitespace=True)

    def validate_message(self, value):
        if not (value or '').strip():
            raise serializers.ValidationError('Message cannot be empty.')
        return value.strip()


class AdminTicketResolveSerializer(serializers.Serializer):
    resolution_notes = serializers.CharField(
        required=False,
        allow_blank=True,
        max_length=5000,
        default='',
    )
