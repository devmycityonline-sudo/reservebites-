from django.contrib.auth import get_user_model
from django.db.models import Case, IntegerField, Q, When
from django.utils import timezone
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from rb.admin_permissions import HasAdminPermission
from rb.admin_scope import support_admins_queryset_for_admin, support_tickets_queryset_for_admin
from rb.platform_models import SupportTicket, TicketMessage
from rb.models import Notification, User
from rb.support_sla import due_at_for_priority
from rb.support_ticket_realtime import broadcast_support_ticket_status
from rb.support_ticket_services import create_support_ticket_message
from rb.platform_serializers import (
    SupportTicketDetailSerializer,
    SupportTicketListSerializer,
    TicketMessageSerializer,
)

UserModel = get_user_model()


class AdminSupportTicketListView(APIView):
    permission_classes = [HasAdminPermission('support.manage')]

    def get(self, request):
        qs = support_tickets_queryset_for_admin(request.user)

        status_filter = (request.query_params.get('status') or '').strip()
        if status_filter and status_filter != 'all':
            qs = qs.filter(status=status_filter)

        priority_filter = (request.query_params.get('priority') or '').strip()
        if priority_filter and priority_filter != 'all':
            qs = qs.filter(priority=priority_filter)

        now = timezone.now()
        if str(request.query_params.get('overdue', '')).lower() in {'1', 'true', 'yes'}:
            qs = qs.exclude(status__in=[SupportTicket.Status.RESOLVED, SupportTicket.Status.CLOSED]).filter(
                due_at__lt=now,
            )

        # Overdue open tickets first, then soonest due, then newest created.
        qs = qs.annotate(
            _overdue_rank=Case(
                When(
                    ~Q(status__in=[SupportTicket.Status.RESOLVED, SupportTicket.Status.CLOSED]),
                    due_at__isnull=False,
                    due_at__lt=now,
                    then=0,
                ),
                default=1,
                output_field=IntegerField(),
            ),
        ).order_by('_overdue_rank', 'due_at', '-created_at')

        serializer = SupportTicketListSerializer(qs, many=True)
        return Response({'results': serializer.data})


class AdminSupportTicketDetailView(APIView):
    permission_classes = [HasAdminPermission('support.manage')]

    def get(self, request, pk):
        ticket = support_tickets_queryset_for_admin(request.user).filter(pk=pk).select_related(
            'user', 'assigned_to'
        ).prefetch_related('messages__sender').first()
        if not ticket:
            return Response({'detail': 'Ticket not found.'}, status=status.HTTP_404_NOT_FOUND)
        return Response(SupportTicketDetailSerializer(ticket).data)

    def patch(self, request, pk):
        ticket = support_tickets_queryset_for_admin(request.user).filter(pk=pk).first()
        if not ticket:
            return Response({'detail': 'Ticket not found.'}, status=status.HTTP_404_NOT_FOUND)
        update_fields = []

        if 'status' in request.data:
            status_val = request.data['status']
            valid = {c[0] for c in SupportTicket.Status.choices}
            if status_val not in valid:
                return Response({'status': 'Invalid status.'}, status=status.HTTP_400_BAD_REQUEST)
            ticket.status = status_val
            update_fields.append('status')

        if 'priority' in request.data:
            priority_val = request.data['priority']
            valid = {c[0] for c in SupportTicket.Priority.choices}
            if priority_val not in valid:
                return Response({'priority': 'Invalid priority.'}, status=status.HTTP_400_BAD_REQUEST)
            ticket.priority = priority_val
            update_fields.append('priority')
            ticket.due_at = due_at_for_priority(priority_val, anchor=ticket.created_at)
            update_fields.append('due_at')

        if 'assigned_to' in request.data:
            if request.user.role != User.Role.SUPER_ADMIN:
                return Response(
                    {'assigned_to': 'Only super admin can reassign tickets.'},
                    status=status.HTTP_403_FORBIDDEN,
                )
            assigned_id = request.data['assigned_to']
            previous_assigned_to_id = ticket.assigned_to_id
            if assigned_id in (None, '', 0):
                ticket.assigned_to = None
            else:
                admin_user = UserModel.objects.filter(
                    pk=assigned_id,
                    role__in=[User.Role.SUPER_ADMIN, User.Role.AREA_ADMIN],
                ).first()
                if not admin_user:
                    return Response(
                        {'assigned_to': 'Invalid admin user.'},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                ticket.assigned_to = admin_user
            update_fields.append('assigned_to')

        if update_fields:
            ticket.save(update_fields=update_fields + ['updated_at'])
            if 'status' in update_fields:
                broadcast_support_ticket_status(ticket)
            if (
                'assigned_to' in update_fields
                and ticket.assigned_to_id
                and ticket.assigned_to_id != previous_assigned_to_id
            ):
                Notification.objects.create(
                    user=ticket.assigned_to,
                    type=Notification.NotificationType.RESERVATION_UPDATE,
                    title='Support ticket assigned',
                    message=f'{ticket.ticket_number} has been assigned to you.',
                    redirect_url='/admin/support',
                )

        ticket = SupportTicket.objects.select_related('user', 'assigned_to').prefetch_related(
            'messages__sender'
        ).get(pk=pk)
        return Response(SupportTicketDetailSerializer(ticket).data)


class AdminSupportTicketReplyView(APIView):
    permission_classes = [HasAdminPermission('support.manage')]

    def post(self, request, pk):
        ticket = support_tickets_queryset_for_admin(request.user).filter(pk=pk).first()
        if not ticket:
            return Response({'detail': 'Ticket not found.'}, status=status.HTTP_404_NOT_FOUND)
        message_text = (request.data.get('message') or '').strip()
        if not message_text:
            return Response({'message': 'Message is required.'}, status=status.HTTP_400_BAD_REQUEST)

        msg = create_support_ticket_message(
            ticket=ticket,
            sender=request.user,
            message_text=message_text,
            from_customer=False,
        )

        return Response(
            TicketMessageSerializer(msg).data,
            status=status.HTTP_201_CREATED,
        )


class AdminSupportAdminsListView(APIView):
    """Assignable admins for ticket assignment dropdown."""

    permission_classes = [HasAdminPermission('support.manage')]

    def get(self, request):
        admins = support_admins_queryset_for_admin(request.user)
        return Response({
            'results': [
                {'id': u.id, 'name': u.full_name, 'email': u.email or ''}
                for u in admins
            ],
        })
