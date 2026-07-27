from datetime import timedelta

from django.db.models import Avg, Count, OuterRef, Q, Subquery
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from chatbot.context import build_context_query
from chatbot.matching import (
    ESCALATION_FALLBACK,
    OFF_TOPIC_VARIANTS,
    get_high_threshold,
    get_matcher,
    pick_off_topic_reply,
)
from chatbot.models import ChatMessage, ChatSession, SupportTicket
from chatbot.serializers import (
    AdminTicketReplySerializer,
    AdminTicketResolveSerializer,
    AskSerializer,
    ChatMessageSerializer,
    ChatSessionSerializer,
    FeedbackSerializer,
    RaiseTicketSerializer,
    SupportTicketDetailSerializer,
    SupportTicketListSerializer,
)
from chatbot.smalltalk import match_smalltalk
from rb.permissions import IsAdminOrAreaAdmin
from rb.restaurant_permissions import IsRestaurantOwner
from rb.utils import error_response, success_response, validation_error_response

SESSION_REUSE_MINUTES = 30


def _touch_session(session: ChatSession):
    session.last_activity_at = timezone.now()
    session.save(update_fields=['last_activity_at'])


def _get_or_create_session(owner, session_id=None, branch_id=None, *, new_session=False):
    branch = None
    if branch_id:
        from rb.models import Branch

        branch = Branch.objects.filter(
            id=branch_id,
            restaurant__owner=owner,
        ).first()

    # Explicit New Chat — always create a fresh session; old sessions stay in DB.
    if new_session:
        return ChatSession.objects.create(owner=owner, branch=branch), None

    if session_id:
        session = ChatSession.objects.filter(id=session_id, owner=owner).first()
        if session is None:
            return None, 'Session not found.'
        return session, None

    cutoff = timezone.now() - timedelta(minutes=SESSION_REUSE_MINUTES)
    session = (
        ChatSession.objects.filter(
            owner=owner,
            status__in=[ChatSession.Status.BOT_HANDLED, ChatSession.Status.ESCALATED],
            last_activity_at__gte=cutoff,
        )
        .order_by('-last_activity_at')
        .first()
    )
    if session:
        return session, None

    return ChatSession.objects.create(owner=owner, branch=branch), None


def _open_ticket_for_session(session: ChatSession, subject: str) -> SupportTicket:
    existing = (
        SupportTicket.objects.filter(
            session=session,
            status__in=[SupportTicket.Status.OPEN, SupportTicket.Status.IN_PROGRESS],
        )
        .order_by('-created_at')
        .first()
    )
    if existing:
        return existing

    subject_clean = (subject or 'Support request').strip()[:255]
    return SupportTicket.objects.create(
        session=session,
        owner=session.owner,
        branch=session.branch,
        subject=subject_clean or 'Support request',
        status=SupportTicket.Status.OPEN,
        priority=SupportTicket.Priority.MEDIUM,
    )


class ChatbotAskView(APIView):
    permission_classes = [IsAuthenticated, IsRestaurantOwner]

    def post(self, request):
        serializer = AskSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        data = serializer.validated_data
        session, err = _get_or_create_session(
            request.user,
            session_id=data.get('session_id'),
            branch_id=data.get('branch_id'),
            new_session=bool(data.get('new_session')),
        )
        if err:
            return error_response(err, status=status.HTTP_404_NOT_FOUND)

        owner_msg = ChatMessage.objects.create(
            session=session,
            sender=ChatMessage.Sender.OWNER,
            message=data['message'],
        )

        # 1) Greeting / small-talk
        smalltalk = match_smalltalk(data['message'])
        if smalltalk:
            bot_msg = ChatMessage.objects.create(
                session=session,
                sender=ChatMessage.Sender.BOT,
                message=smalltalk['reply'],
                confidence_score=smalltalk['confidence'],
                reply_tier='greeting',
            )
            if session.status != ChatSession.Status.ESCALATED:
                session.status = ChatSession.Status.BOT_HANDLED
                session.save(update_fields=['status'])
            _touch_session(session)
            return success_response(
                {
                    'session_id': str(session.id),
                    'reply': bot_msg.message,
                    'confidence': smalltalk['confidence'],
                    'tier': 'greeting',
                    'ticket_id': None,
                    'message_id': bot_msg.id,
                    'owner_message_id': owner_msg.id,
                    'used_context': False,
                }
            )

        # 2) Follow-up context carry (before FAQ match)
        match_query, used_context, prior_faq = build_context_query(
            data['message'],
            session.id,
        )
        if used_context:
            owner_msg.used_context = True
            owner_msg.save(update_fields=['used_context'])

        # 3) FAQ matcher (same-category rematch for follow-ups)
        matcher = get_matcher()
        result = matcher.match(match_query)
        if used_context and prior_faq and result.get('tier') != 'answered':
            cat_result = matcher.match(match_query, category=prior_faq.category)
            if cat_result.get('confidence', 0) >= result.get('confidence', 0):
                result = cat_result
            # Still weak: return the prior topic answer (already the conversation subject)
            if result.get('tier') != 'answered':
                result = {
                    'faq_id': prior_faq.id,
                    'answer': prior_faq.answer,
                    'confidence': 1.0,
                    'category': prior_faq.category,
                    'tier': 'answered',
                    'question': prior_faq.question,
                    'matched_faq_id': prior_faq.id,
                }

        tier = result['tier']
        confidence = result['confidence']
        matched_faq_id = result.get('matched_faq_id')
        ticket_id = None

        faq = None
        if matched_faq_id and tier in ('answered', 'escalated'):
            from chatbot.models import ChatbotFAQ

            faq = ChatbotFAQ.objects.filter(id=matched_faq_id).first()

        if tier == 'answered':
            bot_msg = ChatMessage.objects.create(
                session=session,
                sender=ChatMessage.Sender.BOT,
                message=result['answer'],
                matched_faq=faq,
                confidence_score=confidence,
                used_context=used_context,
                reply_tier='answered',
            )
            if session.status != ChatSession.Status.ESCALATED:
                session.status = ChatSession.Status.BOT_HANDLED
                session.save(update_fields=['status'])
        elif tier == 'escalated':
            bot_msg = ChatMessage.objects.create(
                session=session,
                sender=ChatMessage.Sender.BOT,
                message=ESCALATION_FALLBACK,
                matched_faq=faq,
                confidence_score=confidence,
                used_context=used_context,
                reply_tier='escalated',
            )
            ticket = _open_ticket_for_session(session, data['message'])
            ticket_id = ticket.id
            session.status = ChatSession.Status.ESCALATED
            session.save(update_fields=['status'])
        else:
            last_bot = (
                session.messages.filter(sender=ChatMessage.Sender.BOT)
                .order_by('-created_at')
                .values_list('message', flat=True)
                .first()
            )
            # Prefer matcher-specific declines (e.g. Swiggy/Zomato) over random variants.
            matched_decline = (result.get('answer') or '').strip()
            if matched_decline and matched_decline not in OFF_TOPIC_VARIANTS:
                off_topic_reply = matched_decline
            else:
                off_topic_reply = pick_off_topic_reply(avoid=last_bot)
            bot_msg = ChatMessage.objects.create(
                session=session,
                sender=ChatMessage.Sender.BOT,
                message=off_topic_reply,
                confidence_score=confidence,
                used_context=used_context,
                reply_tier='off_topic',
            )
            if session.status != ChatSession.Status.ESCALATED:
                session.status = ChatSession.Status.BOT_HANDLED
                session.save(update_fields=['status'])

        _touch_session(session)
        return success_response(
            {
                'session_id': str(session.id),
                'reply': bot_msg.message,
                'confidence': confidence,
                'tier': tier,
                'ticket_id': ticket_id,
                'message_id': bot_msg.id,
                'owner_message_id': owner_msg.id,
                'category': result.get('category'),
                'used_context': used_context,
            }
        )


class ChatbotRaiseTicketView(APIView):
    """Manual escalate — owner can raise a ticket from any bot reply."""

    permission_classes = [IsAuthenticated, IsRestaurantOwner]

    def post(self, request):
        serializer = RaiseTicketSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        data = serializer.validated_data
        session = ChatSession.objects.filter(
            id=data['session_id'],
            owner=request.user,
        ).first()
        if session is None:
            return error_response('Session not found.', status=status.HTTP_404_NOT_FOUND)

        owner_msg = None
        owner_message_id = data.get('owner_message_id')
        bot_message_id = data.get('bot_message_id')

        if owner_message_id:
            owner_msg = session.messages.filter(
                id=owner_message_id,
                sender=ChatMessage.Sender.OWNER,
            ).first()
        elif bot_message_id:
            bot_msg = session.messages.filter(
                id=bot_message_id,
                sender=ChatMessage.Sender.BOT,
            ).first()
            if bot_msg:
                owner_msg = (
                    session.messages.filter(
                        sender=ChatMessage.Sender.OWNER,
                        created_at__lte=bot_msg.created_at,
                    )
                    .order_by('-created_at')
                    .first()
                )

        if owner_msg is None:
            owner_msg = (
                session.messages.filter(sender=ChatMessage.Sender.OWNER)
                .order_by('-created_at')
                .first()
            )

        if owner_msg is None:
            return error_response(
                'No question found in this chat to raise a ticket for.',
                status=status.HTTP_400_BAD_REQUEST,
            )

        before_ids = set(
            SupportTicket.objects.filter(
                session=session,
                status__in=[SupportTicket.Status.OPEN, SupportTicket.Status.IN_PROGRESS],
            ).values_list('id', flat=True)
        )
        ticket = _open_ticket_for_session(session, owner_msg.message)
        reused = ticket.id in before_ids

        confirm = f'Forwarded to our support team — ticket #{ticket.id}'
        bot_msg = ChatMessage.objects.create(
            session=session,
            sender=ChatMessage.Sender.BOT,
            message=confirm,
            reply_tier='escalated',
        )
        session.status = ChatSession.Status.ESCALATED
        session.save(update_fields=['status'])
        _touch_session(session)

        return success_response(
            {
                'session_id': str(session.id),
                'ticket_id': ticket.id,
                'reused': reused,
                'reply': confirm,
                'message_id': bot_msg.id,
                'owner_message_id': owner_msg.id,
                'subject': ticket.subject,
            },
            status=status.HTTP_201_CREATED if not reused else status.HTTP_200_OK,
        )


class ChatbotFeedbackView(APIView):
    """Persist 1–5 star rating on an answered bot ChatMessage."""

    permission_classes = [IsAuthenticated, IsRestaurantOwner]

    def post(self, request):
        serializer = FeedbackSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        message_id = serializer.validated_data['message_id']
        star_rating = serializer.validated_data['star_rating']

        msg = (
            ChatMessage.objects.select_related('session')
            .filter(id=message_id, sender=ChatMessage.Sender.BOT)
            .first()
        )
        if msg is None:
            return error_response('Message not found.', status=status.HTTP_404_NOT_FOUND)
        if msg.session.owner_id != request.user.id:
            return error_response('Forbidden.', status=status.HTTP_403_FORBIDDEN)

        high = get_high_threshold()
        is_answered = msg.reply_tier == 'answered' or (
            not msg.reply_tier
            and msg.matched_faq_id is not None
            and msg.confidence_score is not None
            and float(msg.confidence_score) >= high
        )
        if not is_answered:
            return error_response(
                'Only answered FAQ replies can be rated.',
                status=status.HTTP_400_BAD_REQUEST,
            )

        msg.star_rating = star_rating
        msg.save(update_fields=['star_rating'])
        return success_response(
            {
                'message_id': msg.id,
                'star_rating': msg.star_rating,
                'session_id': str(msg.session_id),
            }
        )


class AdminChatbotFeedbackStatsView(APIView):
    """Read-only rating analytics for FAQ quality review."""

    permission_classes = [IsAuthenticated, IsAdminOrAreaAdmin]

    def get(self, request):
        high = get_high_threshold()
        rated = ChatMessage.objects.filter(
            sender=ChatMessage.Sender.BOT,
            star_rating__isnull=False,
        )
        total = rated.count()
        avg = rated.aggregate(avg=Avg('star_rating'))['avg']
        distribution = {str(i): 0 for i in range(1, 6)}
        for row in rated.values('star_rating').annotate(count=Count('id')):
            key = str(row['star_rating'])
            if key in distribution:
                distribution[key] = row['count']

        low_rated = (
            rated.filter(star_rating__lte=2)
            .select_related('session__owner', 'matched_faq')
            .order_by('-created_at')[:20]
        )
        recent_low = []
        for m in low_rated:
            owner = m.session.owner
            # Prefer the preceding owner question as the "query"
            owner_q = (
                ChatMessage.objects.filter(
                    session_id=m.session_id,
                    sender=ChatMessage.Sender.OWNER,
                    created_at__lte=m.created_at,
                )
                .order_by('-created_at')
                .values_list('message', flat=True)
                .first()
            )
            recent_low.append(
                {
                    'message_id': m.id,
                    'star_rating': m.star_rating,
                    'bot_reply': m.message[:240],
                    'owner_question': (owner_q or '')[:240],
                    'faq_id': m.matched_faq_id,
                    'faq_question': m.matched_faq.question[:160] if m.matched_faq_id else None,
                    'owner_name': (owner.full_name or owner.email or '').strip(),
                    'session_id': str(m.session_id),
                    'created_at': m.created_at,
                }
            )

        answered_unrated = ChatMessage.objects.filter(
            sender=ChatMessage.Sender.BOT,
            reply_tier='answered',
            star_rating__isnull=True,
        ).count()
        # Legacy rows without reply_tier
        if answered_unrated == 0:
            answered_unrated = ChatMessage.objects.filter(
                sender=ChatMessage.Sender.BOT,
                matched_faq__isnull=False,
                confidence_score__gte=high,
                star_rating__isnull=True,
                reply_tier='',
            ).count()

        return success_response(
            {
                'total_ratings': total,
                'average_rating': round(float(avg), 2) if avg is not None else None,
                'distribution': distribution,
                'answered_unrated_count': answered_unrated,
                'recent_low_rated': recent_low,
            }
        )


class ChatbotHistoryView(APIView):
    permission_classes = [IsAuthenticated, IsRestaurantOwner]

    def get(self, request, session_id):
        session = ChatSession.objects.filter(id=session_id).first()
        if session is None:
            return error_response('Session not found.', status=status.HTTP_404_NOT_FOUND)
        if session.owner_id != request.user.id:
            return error_response('Forbidden.', status=status.HTTP_403_FORBIDDEN)

        messages = session.messages.select_related('matched_faq').order_by('created_at')
        return success_response(
            {
                'session': ChatSessionSerializer(session).data,
                'messages': ChatMessageSerializer(messages, many=True).data,
            }
        )


class ChatbotSessionListView(APIView):
    permission_classes = [IsAuthenticated, IsRestaurantOwner]

    def get(self, request):
        sessions = (
            ChatSession.objects.filter(owner=request.user)
            .select_related('branch', 'owner')
            .annotate(message_count=Count('messages'))
            .order_by('-last_activity_at')[:50]
        )
        return success_response(ChatSessionSerializer(sessions, many=True).data)


class AdminChatbotSessionListView(APIView):
    permission_classes = [IsAuthenticated, IsAdminOrAreaAdmin]

    def get(self, request):
        search = (request.query_params.get('search') or '').strip()
        status_filter = (request.query_params.get('status') or '').strip()
        qs = (
            ChatSession.objects.select_related('owner', 'branch')
            .annotate(
                message_count=Count('messages'),
                open_ticket_id=Subquery(
                    SupportTicket.objects.filter(
                        session_id=OuterRef('pk'),
                        status__in=[
                            SupportTicket.Status.OPEN,
                            SupportTicket.Status.IN_PROGRESS,
                        ],
                    )
                    .order_by('-created_at')
                    .values('id')[:1]
                ),
            )
            .order_by('-last_activity_at')
        )
        if status_filter:
            qs = qs.filter(status=status_filter)
        if search:
            qs = qs.filter(
                Q(owner__email__icontains=search)
                | Q(owner__full_name__icontains=search)
                | Q(branch__name__icontains=search)
            )

        try:
            page = max(1, int(request.query_params.get('page', 1)))
            page_size = min(50, max(1, int(request.query_params.get('page_size', 20))))
        except (TypeError, ValueError):
            page, page_size = 1, 20

        total = qs.count()
        start = (page - 1) * page_size
        items = list(qs[start : start + page_size])
        return success_response(
            {
                'results': ChatSessionSerializer(items, many=True).data,
                'count': total,
                'page': page,
                'page_size': page_size,
            }
        )


class AdminChatbotSessionDetailView(APIView):
    permission_classes = [IsAuthenticated, IsAdminOrAreaAdmin]

    def get(self, request, session_id):
        session = (
            ChatSession.objects.select_related('owner', 'branch')
            .annotate(message_count=Count('messages'))
            .filter(id=session_id)
            .first()
        )
        if session is None:
            return error_response('Session not found.', status=status.HTTP_404_NOT_FOUND)
        messages = session.messages.select_related('matched_faq').order_by('created_at')
        open_ticket = (
            session.tickets.filter(
                status__in=[SupportTicket.Status.OPEN, SupportTicket.Status.IN_PROGRESS],
            )
            .order_by('-created_at')
            .first()
        )
        return success_response(
            {
                'session': ChatSessionSerializer(session).data,
                'messages': ChatMessageSerializer(messages, many=True).data,
                'open_ticket_id': open_ticket.id if open_ticket else None,
            }
        )


class AdminChatbotTicketListView(APIView):
    permission_classes = [IsAuthenticated, IsAdminOrAreaAdmin]

    def get(self, request):
        qs = SupportTicket.objects.select_related(
            'owner',
            'branch',
            'assigned_admin',
            'session',
        ).order_by('-created_at')

        status_filter = request.query_params.get('status')
        priority = request.query_params.get('priority')
        category = request.query_params.get('category')
        search = (request.query_params.get('search') or '').strip()

        if status_filter:
            qs = qs.filter(status=status_filter)
        if priority:
            qs = qs.filter(priority=priority)
        if search:
            qs = qs.filter(
                Q(subject__icontains=search)
                | Q(owner__email__icontains=search)
                | Q(owner__full_name__icontains=search)
            )

        latest_msg = ChatMessage.objects.filter(session_id=OuterRef('session_id')).order_by(
            '-created_at'
        )
        qs = qs.annotate(
            latest_preview=Subquery(latest_msg.values('message')[:1]),
        )

        if category:
            session_ids = (
                ChatMessage.objects.filter(matched_faq__category=category)
                .values_list('session_id', flat=True)
                .distinct()
            )
            qs = qs.filter(session_id__in=session_ids)

        try:
            page = max(1, int(request.query_params.get('page', 1)))
            page_size = min(50, max(1, int(request.query_params.get('page_size', 20))))
        except (TypeError, ValueError):
            page, page_size = 1, 20

        total = qs.count()
        start = (page - 1) * page_size
        items = list(qs[start : start + page_size])
        return success_response(
            {
                'results': SupportTicketListSerializer(items, many=True).data,
                'count': total,
                'page': page,
                'page_size': page_size,
            }
        )


class AdminChatbotTicketDetailView(APIView):
    permission_classes = [IsAuthenticated, IsAdminOrAreaAdmin]

    def get(self, request, ticket_id):
        ticket = (
            SupportTicket.objects.select_related(
                'owner',
                'branch',
                'assigned_admin',
                'session',
            )
            .filter(id=ticket_id)
            .first()
        )
        if ticket is None:
            return error_response('Ticket not found.', status=status.HTTP_404_NOT_FOUND)
        return success_response(SupportTicketDetailSerializer(ticket).data)


class AdminChatbotTicketReplyView(APIView):
    permission_classes = [IsAuthenticated, IsAdminOrAreaAdmin]

    def post(self, request, ticket_id):
        ticket = get_object_or_404(SupportTicket, id=ticket_id)
        serializer = AdminTicketReplySerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        msg = ChatMessage.objects.create(
            session=ticket.session,
            sender=ChatMessage.Sender.ADMIN,
            message=serializer.validated_data['message'],
        )
        if ticket.status == SupportTicket.Status.OPEN:
            ticket.status = SupportTicket.Status.IN_PROGRESS
            ticket.assigned_admin = request.user
            ticket.save(update_fields=['status', 'assigned_admin'])
        _touch_session(ticket.session)
        return success_response(ChatMessageSerializer(msg).data, status=status.HTTP_201_CREATED)


class AdminChatbotTicketResolveView(APIView):
    permission_classes = [IsAuthenticated, IsAdminOrAreaAdmin]

    def post(self, request, ticket_id):
        ticket = get_object_or_404(
            SupportTicket.objects.select_related('session'),
            id=ticket_id,
        )
        serializer = AdminTicketResolveSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        notes = (serializer.validated_data.get('resolution_notes') or '').strip()

        ticket.status = SupportTicket.Status.RESOLVED
        ticket.resolved_at = timezone.now()
        ticket.resolution_notes = notes
        if ticket.assigned_admin_id is None:
            ticket.assigned_admin = request.user
        ticket.save(
            update_fields=['status', 'resolved_at', 'resolution_notes', 'assigned_admin']
        )
        ticket.session.status = ChatSession.Status.RESOLVED
        ticket.session.save(update_fields=['status'])
        _touch_session(ticket.session)

        return success_response(SupportTicketDetailSerializer(ticket).data)
