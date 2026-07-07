from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from rb.customer_support_serializers import (
    CustomerSupportTicketCreateSerializer,
    CustomerSupportTicketDetailSerializer,
    CustomerSupportTicketListSerializer,
    CustomerTicketMessageSerializer,
)
from rb.platform_models import SupportTicket, TicketMessage
from rb.support_sla import priority_for_category
from rb.support_ticket_services import SupportTicketClosedError, create_support_ticket_message


def _customer_ticket_queryset(user):
    return (
        SupportTicket.objects.filter(user=user)
        .select_related('order', 'order__restaurant')
        .prefetch_related('messages__sender')
        .order_by('-created_at')
    )


class CustomerSupportTicketListCreateView(APIView):
    """GET/POST /api/customer/support/tickets/"""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        tickets = _customer_ticket_queryset(request.user)
        serializer = CustomerSupportTicketListSerializer(tickets, many=True)
        return Response({'results': serializer.data})

    def post(self, request):
        serializer = CustomerSupportTicketCreateSerializer(
            data=request.data,
            context={'request': request},
        )
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        order = serializer.context['order']
        category = serializer.validated_data['category']
        description = serializer.validated_data['description'].strip()
        category_label = dict(SupportTicket.Category.choices).get(category, category)
        priority = priority_for_category(category)

        ticket = SupportTicket.objects.create(
            user=request.user,
            order=order,
            category=category,
            subject=f'{category_label} — Order #{order.order_number}',
            priority=priority,
        )
        TicketMessage.objects.create(
            ticket=ticket,
            sender=request.user,
            message=description,
        )
        ticket = _customer_ticket_queryset(request.user).get(pk=ticket.pk)
        return Response(
            CustomerSupportTicketDetailSerializer(ticket).data,
            status=status.HTTP_201_CREATED,
        )


class CustomerSupportTicketDetailView(APIView):
    """GET /api/customer/support/tickets/<pk>/"""

    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        ticket = _customer_ticket_queryset(request.user).filter(pk=pk).first()
        if ticket is None:
            return Response({'detail': 'Ticket not found.'}, status=status.HTTP_404_NOT_FOUND)
        return Response(CustomerSupportTicketDetailSerializer(ticket).data)


class CustomerSupportTicketReplyView(APIView):
    """POST /api/customer/support/tickets/<pk>/reply/"""

    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        ticket = _customer_ticket_queryset(request.user).filter(pk=pk).first()
        if ticket is None:
            return Response({'detail': 'Ticket not found.'}, status=status.HTTP_404_NOT_FOUND)

        message_text = (request.data.get('message') or '').strip()
        if not message_text:
            return Response({'message': 'Message is required.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            msg = create_support_ticket_message(
                ticket=ticket,
                sender=request.user,
                message_text=message_text,
                from_customer=True,
            )
        except SupportTicketClosedError:
            return Response(
                {'detail': 'This ticket is closed. Open a new request if you still need help.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        return Response(
            CustomerTicketMessageSerializer(msg).data,
            status=status.HTTP_201_CREATED,
        )
