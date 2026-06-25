from django.contrib.auth import get_user_model
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from rb.admin_permissions import HasAdminPermission
from rb.platform_models import SupportTicket, TicketMessage
from rb.platform_serializers import (
    SupportTicketDetailSerializer,
    SupportTicketListSerializer,
    TicketMessageSerializer,
)

User = get_user_model()


class AdminSupportTicketListView(APIView):
    permission_classes = [HasAdminPermission('support.manage')]

    def get(self, request):
        qs = SupportTicket.objects.select_related('user', 'assigned_to').all()

        status_filter = (request.query_params.get('status') or '').strip()
        if status_filter and status_filter != 'all':
            qs = qs.filter(status=status_filter)

        priority_filter = (request.query_params.get('priority') or '').strip()
        if priority_filter and priority_filter != 'all':
            qs = qs.filter(priority=priority_filter)

        serializer = SupportTicketListSerializer(qs, many=True)
        return Response({'results': serializer.data})


class AdminSupportTicketDetailView(APIView):
    permission_classes = [HasAdminPermission('support.manage')]

    def get(self, request, pk):
        ticket = get_object_or_404(
            SupportTicket.objects.select_related('user', 'assigned_to').prefetch_related(
                'messages__sender'
            ),
            pk=pk,
        )
        return Response(SupportTicketDetailSerializer(ticket).data)

    def patch(self, request, pk):
        ticket = get_object_or_404(SupportTicket, pk=pk)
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

        if 'assigned_to' in request.data:
            assigned_id = request.data['assigned_to']
            if assigned_id in (None, '', 0):
                ticket.assigned_to = None
            else:
                admin_user = User.objects.filter(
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

        ticket = SupportTicket.objects.select_related('user', 'assigned_to').prefetch_related(
            'messages__sender'
        ).get(pk=pk)
        return Response(SupportTicketDetailSerializer(ticket).data)


class AdminSupportTicketReplyView(APIView):
    permission_classes = [HasAdminPermission('support.manage')]

    def post(self, request, pk):
        ticket = get_object_or_404(SupportTicket, pk=pk)
        message_text = (request.data.get('message') or '').strip()
        if not message_text:
            return Response({'message': 'Message is required.'}, status=status.HTTP_400_BAD_REQUEST)

        msg = TicketMessage.objects.create(
            ticket=ticket,
            sender=request.user,
            message=message_text,
        )
        if ticket.status == SupportTicket.Status.OPEN:
            ticket.status = SupportTicket.Status.IN_PROGRESS
            ticket.save(update_fields=['status', 'updated_at'])

        return Response(
            TicketMessageSerializer(msg).data,
            status=status.HTTP_201_CREATED,
        )


class AdminSupportAdminsListView(APIView):
    """Assignable admins for ticket assignment dropdown."""

    permission_classes = [HasAdminPermission('support.manage')]

    def get(self, request):
        admins = User.objects.filter(
            role__in=[User.Role.SUPER_ADMIN, User.Role.AREA_ADMIN],
            is_active=True,
        ).order_by('full_name')
        return Response({
            'results': [
                {'id': u.id, 'name': u.full_name, 'email': u.email or ''}
                for u in admins
            ],
        })
