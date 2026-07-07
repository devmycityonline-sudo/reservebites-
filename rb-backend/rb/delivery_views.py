from django.db import transaction
from django.utils import timezone
from rest_framework import generics, status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from rb.delivery_agent_utils import ensure_delivery_agent_profile
from rb.delivery_dispatch_services import agent_matches_order_zone, zone_filter_for_agent
from rb.admin_scope import delivery_agent_profiles_queryset_for_admin
from rb.delivery_serializers import (
    AgentProfileSerializer,
    DeliveryAgentRegisterSerializer,
    DeliveryOrderSerializer,
)
from rb.delivery_agent_portal_serializers import merge_multipart_request_data
from rb.models import Notification, User
from rb.order_models import DeliveryAgentProfile, Order
from rb.permissions import IsAdminOrAreaAdmin, IsSuperAdmin


class DeliveryAgentRegisterView(APIView):
    permission_classes = [AllowAny]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        serializer = DeliveryAgentRegisterSerializer(
            data=merge_multipart_request_data(request),
            context={'request': request},
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(
            {'detail': 'Registration submitted. You will be notified once approved.'},
            status=status.HTTP_201_CREATED,
        )


class AdminAgentListView(generics.ListAPIView):
    permission_classes = [IsAuthenticated, IsAdminOrAreaAdmin]
    serializer_class = AgentProfileSerializer

    def get_queryset(self):
        qs = delivery_agent_profiles_queryset_for_admin(self.request.user)
        status_filter = self.request.query_params.get('status')
        if status_filter:
            qs = qs.filter(approval_status=status_filter)
        return qs


class AdminAgentDetailView(generics.RetrieveAPIView):
    permission_classes = [IsAuthenticated, IsAdminOrAreaAdmin]
    serializer_class = AgentProfileSerializer

    def get_queryset(self):
        return delivery_agent_profiles_queryset_for_admin(self.request.user)


class AdminAgentApproveView(APIView):
    permission_classes = [IsAuthenticated, IsAdminOrAreaAdmin]

    def post(self, request, pk):
        profile = delivery_agent_profiles_queryset_for_admin(request.user).filter(pk=pk).first()
        if not profile:
            return Response({'detail': 'Agent not found.'}, status=404)

        profile.approval_status = DeliveryAgentProfile.ApprovalStatus.APPROVED
        profile.approved_at = timezone.now()
        profile.approved_by = request.user
        profile.rejection_reason = ''
        profile.save(update_fields=['approval_status', 'approved_at', 'approved_by', 'rejection_reason'])

        profile.user.is_active = True
        profile.user.save(update_fields=['is_active'])

        Notification.objects.create(
            user=profile.user,
            type='application_approved',
            title='Application Approved!',
            message='Your delivery agent application has been approved. You can now log in.',
            redirect_url='/delivery/login',
        )

        return Response(AgentProfileSerializer(profile).data)


class AdminAgentRejectView(APIView):
    permission_classes = [IsAuthenticated, IsAdminOrAreaAdmin]

    def post(self, request, pk):
        profile = delivery_agent_profiles_queryset_for_admin(request.user).filter(pk=pk).first()
        if not profile:
            return Response({'detail': 'Agent not found.'}, status=404)

        reason = request.data.get('reason', '')
        if not reason:
            return Response({'detail': 'Rejection reason is required.'}, status=400)

        profile.approval_status = DeliveryAgentProfile.ApprovalStatus.REJECTED
        profile.rejection_reason = reason
        profile.save(update_fields=['approval_status', 'rejection_reason'])

        profile.user.is_active = False
        profile.user.save(update_fields=['is_active'])

        Notification.objects.create(
            user=profile.user,
            type='application_rejected',
            title='Application Rejected',
            message=f'Your application was rejected. Reason: {reason}',
            redirect_url='/delivery/register',
        )

        return Response(AgentProfileSerializer(profile).data)


class AgentToggleOnlineView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        profile = ensure_delivery_agent_profile(request.user)
        if not profile:
            return Response({'detail': 'Agent profile not found.'}, status=404)

        if profile.approval_status != DeliveryAgentProfile.ApprovalStatus.APPROVED:
            return Response({'detail': 'Account not approved yet.'}, status=403)

        profile.is_online = not profile.is_online
        profile.save(update_fields=['is_online'])

        portal_agent = getattr(request.user, 'delivery_agent_account', None)
        if portal_agent:
            portal_agent.is_available = profile.is_online
            portal_agent.save(update_fields=['is_available'])

        return Response({'is_online': profile.is_online})


class AgentAvailableOrdersView(generics.ListAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = DeliveryOrderSerializer

    def get_queryset(self):
        profile = ensure_delivery_agent_profile(self.request.user)
        if not profile:
            return Order.objects.none()

        if profile.approval_status != DeliveryAgentProfile.ApprovalStatus.APPROVED:
            return Order.objects.none()

        if not profile.is_online:
            return Order.objects.none()

        return Order.objects.filter(
            service_type='delivery',
            status=Order.Status.READY,
            delivery_agent__isnull=True,
        ).filter(
            zone_filter_for_agent(profile),
        ).prefetch_related('items').select_related(
            'restaurant', 'branch', 'user', 'delivery_address'
        )


class AgentMyOrdersView(generics.ListAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = DeliveryOrderSerializer

    def get_queryset(self):
        return Order.objects.filter(
            delivery_agent=self.request.user,
        ).prefetch_related('items').select_related(
            'restaurant', 'branch', 'user', 'delivery_address'
        ).order_by('-assigned_at')


class AgentAcceptOrderView(APIView):
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request, order_number):
        profile = ensure_delivery_agent_profile(request.user)
        if not profile:
            return Response({'detail': 'Agent profile not found.'}, status=404)

        if profile.approval_status != DeliveryAgentProfile.ApprovalStatus.APPROVED:
            return Response({'detail': 'Account not approved.'}, status=403)

        if not profile.is_online:
            return Response({'detail': 'Go online to accept orders.'}, status=403)

        try:
            order = (
                Order.objects.select_for_update()
                .select_related('delivery_address', 'branch')
                .get(
                    order_number=order_number,
                    service_type='delivery',
                    status=Order.Status.READY,
                    delivery_agent__isnull=True,
                )
            )
        except Order.DoesNotExist:
            return Response({'detail': 'Order not available.'}, status=404)

        if not agent_matches_order_zone(profile, order):
            return Response({'detail': 'Order not in your delivery zone.'}, status=403)

        old_status = order.status
        order.delivery_agent = request.user
        order.status = Order.Status.PICKED_UP
        order.assigned_at = timezone.now()
        order.picked_up_at = timezone.now()
        order.save(update_fields=['delivery_agent', 'status', 'assigned_at', 'picked_up_at', 'updated_at'])

        from rb.takeaway_services import log_order_status_change

        log_order_status_change(order, old_status, order.status, changed_by=request.user)

        return Response(DeliveryOrderSerializer(order).data)


class AgentUpdateOrderStatusView(APIView):
    permission_classes = [IsAuthenticated]

    ALLOWED_TRANSITIONS = {
        'picked_up': ['out_for_delivery'],
        'out_for_delivery': ['delivered'],
    }

    def post(self, request, order_number):
        try:
            order = Order.objects.get(
                order_number=order_number,
                delivery_agent=request.user,
            )
        except Order.DoesNotExist:
            return Response({'detail': 'Order not found.'}, status=404)

        new_status = request.data.get('status')
        allowed = self.ALLOWED_TRANSITIONS.get(order.status, [])

        if new_status not in allowed:
            return Response(
                {'detail': f'Cannot move from {order.status} to {new_status}.'},
                status=400,
            )

        old_status = order.status
        order.status = new_status
        update_fields = ['status', 'updated_at']
        if new_status == 'delivered':
            order.delivered_at = timezone.now()
            update_fields.append('delivered_at')
            from rb.delivery_earnings_services import calculate_and_save_earning, is_cod_order

            if not is_cod_order(order):
                order.payment_status = Order.PaymentStatus.PAID
                update_fields.append('payment_status')
            try:
                profile = request.user.delivery_profile
                profile.total_deliveries += 1
                profile.save(update_fields=['total_deliveries'])
            except DeliveryAgentProfile.DoesNotExist:
                pass
            order.save(update_fields=update_fields)
            calculate_and_save_earning(order)
            from rb.takeaway_services import log_order_status_change

            log_order_status_change(order, old_status, new_status, changed_by=request.user)
            return Response(DeliveryOrderSerializer(order).data)

        order.save(update_fields=update_fields)

        from rb.takeaway_services import log_order_status_change

        log_order_status_change(order, old_status, new_status, changed_by=request.user)

        return Response(DeliveryOrderSerializer(order).data)


class AgentProfileView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        profile = ensure_delivery_agent_profile(request.user)
        if not profile:
            return Response({'detail': 'Profile not found.'}, status=404)
        return Response(AgentProfileSerializer(profile).data)
