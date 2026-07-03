from django.utils import timezone
from rest_framework import generics, status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from rb.utils import error_response

from rb.delivery_agent_utils import ensure_delivery_agent_profile, sync_delivery_agent_profile
from rb.delivery_agent_portal_serializers import (
    DeliveryAgentAdminDetailSerializer,
    DeliveryAgentAvailabilitySerializer,
    DeliveryAgentRegisterEmailOTPSerializer,
    DeliveryAgentRegisterSerializer,
    DeliveryAgentRegisterVerifyEmailSerializer,
    DeliveryAgentResubmitSerializer,
    DeliveryAgentSelfSerializer,
    DeliveryAgentSendOTPSerializer,
    DeliveryAgentSerializer,
    DeliveryAgentVerifyOTPSerializer,
    _link_delivery_agent_user,
    merge_multipart_request_data,
)
from rb.serializers import build_login_response
from rb.delivery_serializers import DeliveryOrderSerializer
from rb.models import Notification, User
from rb.order_models import DeliveryAgent, DeliveryAgentProfile, Order
from rb.permissions import IsSuperAdmin


def _get_agent_for_user(user):
    if user.role != User.Role.DELIVERY_AGENT:
        return None
    return DeliveryAgent.objects.filter(user=user).first()


class DeliveryAgentRegisterSendEmailOTPView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = DeliveryAgentRegisterEmailOTPSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response(serializer.save(), status=status.HTTP_200_OK)


class DeliveryAgentRegisterVerifyEmailView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = DeliveryAgentRegisterVerifyEmailSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response(serializer.save())


class DeliveryAgentRegisterView(APIView):
    permission_classes = [AllowAny]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        serializer = DeliveryAgentRegisterSerializer(
            data=merge_multipart_request_data(request),
            context={'request': request},
        )
        serializer.is_valid(raise_exception=True)
        agent = serializer.save()
        user = agent.user or _link_delivery_agent_user(agent)
        response = build_login_response(user)
        response['agent'] = DeliveryAgentSerializer(agent, context={'request': request}).data
        response['detail'] = 'Registration submitted! Your application is under admin review.'
        return Response(response, status=status.HTTP_201_CREATED)


class DeliveryAgentSendOTPView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = DeliveryAgentSendOTPSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response(serializer.save())


class DeliveryAgentVerifyOTPView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = DeliveryAgentVerifyOTPSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            return Response(serializer.save())
        except PermissionDenied as exc:
            return error_response(exc.detail, status.HTTP_403_FORBIDDEN)


class DeliveryAgentMeView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        agent = _get_agent_for_user(request.user)
        if not agent:
            return Response({'detail': 'Delivery agent profile not found.'}, status=404)
        return Response(DeliveryAgentSelfSerializer(agent, context={'request': request}).data)


class DeliveryAgentApplicationResubmitView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]

    def patch(self, request):
        agent = _get_agent_for_user(request.user)
        if not agent:
            return Response({'detail': 'Delivery agent profile not found.'}, status=404)
        if agent.status != DeliveryAgent.Status.REJECTED:
            return Response(
                {'detail': 'Only rejected applications can be edited and resubmitted.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        serializer = DeliveryAgentResubmitSerializer(
            agent,
            data=merge_multipart_request_data(request),
            partial=True,
            context={'request': request},
        )
        serializer.is_valid(raise_exception=True)
        agent = serializer.save()
        return Response({
            'agent': DeliveryAgentSelfSerializer(agent, context={'request': request}).data,
            'detail': 'Application updated and sent for admin review.',
        })


class DeliveryAgentAvailabilityView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request):
        agent = _get_agent_for_user(request.user)
        if not agent:
            return Response({'detail': 'Delivery agent profile not found.'}, status=404)
        if agent.status != DeliveryAgent.Status.APPROVED:
            return Response({'detail': 'Account not approved.'}, status=403)

        serializer = DeliveryAgentAvailabilitySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        if 'is_available' in serializer.validated_data:
            agent.is_available = serializer.validated_data['is_available']
        else:
            agent.is_available = not agent.is_available
        agent.save(update_fields=['is_available'])

        profile = ensure_delivery_agent_profile(request.user)
        if profile:
            profile.is_online = agent.is_available
            profile.save(update_fields=['is_online'])

        return Response(DeliveryAgentSerializer(agent).data)


class DeliveryAgentMyOrdersView(generics.ListAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = DeliveryOrderSerializer

    def get_queryset(self):
        agent = _get_agent_for_user(self.request.user)
        if not agent or agent.status != DeliveryAgent.Status.APPROVED:
            return Order.objects.none()
        return Order.objects.filter(
            delivery_agent=self.request.user,
        ).prefetch_related('items').select_related(
            'restaurant', 'branch', 'user', 'delivery_address'
        ).order_by('-assigned_at')


class AdminDeliveryAgentListView(generics.ListAPIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]
    serializer_class = DeliveryAgentSerializer

    def get_queryset(self):
        qs = DeliveryAgent.objects.all().order_by('-updated_at', '-created_at')
        status_filter = self.request.query_params.get('status')
        if status_filter:
            qs = qs.filter(status=status_filter)
        return qs


class AdminDeliveryAgentDetailView(generics.RetrieveAPIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]
    serializer_class = DeliveryAgentAdminDetailSerializer
    queryset = DeliveryAgent.objects.all()


class AdminDeliveryAgentApproveView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def patch(self, request, pk):
        try:
            agent = DeliveryAgent.objects.get(pk=pk)
        except DeliveryAgent.DoesNotExist:
            return Response({'detail': 'Agent not found.'}, status=404)

        agent.status = DeliveryAgent.Status.APPROVED
        agent.rejection_reason = ''
        agent.save(update_fields=['status', 'rejection_reason'])

        user = _link_delivery_agent_user(agent)
        user.is_active = True
        user.save(update_fields=['is_active'])

        sync_delivery_agent_profile(agent)

        if user:
            Notification.objects.create(
                user=user,
                type=Notification.NotificationType.APPLICATION_APPROVED,
                title='Application approved',
                message='Your delivery partner application has been approved. You can now go online and accept orders.',
                redirect_url='/delivery-agent/home',
            )

        return Response(DeliveryAgentSerializer(agent).data)


class AdminDeliveryAgentRejectView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def patch(self, request, pk):
        try:
            agent = DeliveryAgent.objects.get(pk=pk)
        except DeliveryAgent.DoesNotExist:
            return Response({'detail': 'Agent not found.'}, status=404)

        reason = (request.data.get('reason') or '').strip()
        if not reason:
            return Response({'detail': 'Rejection reason is required.'}, status=status.HTTP_400_BAD_REQUEST)

        agent.status = DeliveryAgent.Status.REJECTED
        agent.rejection_reason = reason
        agent.is_available = False
        agent.save(update_fields=['status', 'rejection_reason', 'is_available'])

        if agent.user_id:
            sync_delivery_agent_profile(agent)
            Notification.objects.create(
                user=agent.user,
                type=Notification.NotificationType.APPLICATION_REJECTED,
                title='Application not approved',
                message=f'Your delivery partner application was not approved. Reason: {reason}',
                redirect_url='/delivery-agent/application/edit',
            )

        return Response(DeliveryAgentSerializer(agent).data)
