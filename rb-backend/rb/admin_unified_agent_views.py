"""ADM-10: unified delivery agent admin list (portal + legacy profile)."""

from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from rb.admin_scope import delivery_agent_profiles_queryset_for_admin
from rb.delivery_agent_utils import sync_delivery_agent_profile
from rb.models import Notification, User
from rb.order_models import DeliveryAgent, DeliveryAgentProfile
from rb.permissions import IsAdminOrAreaAdmin


def _portal_agents_queryset_for_admin(user):
    qs = DeliveryAgent.objects.all().order_by('-updated_at', '-created_at')
    if user.role == User.Role.SUPER_ADMIN:
        return qs
    try:
        area_admin = user.area_admin_profile
    except Exception:
        return DeliveryAgent.objects.none()
    from django.db.models import Q

    city_q = Q()
    for city in area_admin.cities or []:
        normalized = (city or '').strip()
        if normalized:
            city_q |= Q(city__iexact=normalized)
    return qs.filter(city_q) if city_q else DeliveryAgent.objects.none()


def _serialize_portal_agent(agent: DeliveryAgent) -> dict:
    return {
        'unified_id': f'portal-{agent.pk}',
        'source': 'portal',
        'id': agent.pk,
        'legacy_profile_id': None,
        'name': agent.name,
        'email': agent.email,
        'phone': agent.phone,
        'city': agent.city,
        'vehicle_type': agent.vehicle_type or 'bike',
        'vehicle_number': agent.vehicle_number or '',
        'status': agent.status,
        'rejection_reason': agent.rejection_reason or '',
        'is_available': agent.is_available,
        'created_at': agent.created_at,
        'updated_at': agent.updated_at,
    }


def _serialize_legacy_profile(profile: DeliveryAgentProfile) -> dict:
    user = profile.user
    return {
        'unified_id': f'legacy-{profile.pk}',
        'source': 'legacy',
        'id': profile.pk,
        'legacy_profile_id': profile.pk,
        'name': user.full_name or user.username,
        'email': user.email or '',
        'phone': user.phone or '',
        'city': profile.city or '',
        'vehicle_type': profile.vehicle_type or 'bike',
        'vehicle_number': profile.vehicle_number or '',
        'status': profile.approval_status,
        'rejection_reason': profile.rejection_reason or '',
        'is_available': profile.is_online,
        'created_at': profile.created_at,
        'updated_at': profile.updated_at,
    }


class AdminUnifiedDeliveryAgentListView(APIView):
    """GET /api/admin/delivery-agents/unified/"""

    permission_classes = [IsAuthenticated, IsAdminOrAreaAdmin]

    def get(self, request):
        status_filter = (request.query_params.get('status') or '').strip().lower()

        portal_qs = _portal_agents_queryset_for_admin(request.user)
        if status_filter:
            portal_qs = portal_qs.filter(status=status_filter)

        portal_user_ids = set(
            portal_qs.exclude(user_id__isnull=True).values_list('user_id', flat=True)
        )
        legacy_qs = delivery_agent_profiles_queryset_for_admin(request.user).exclude(
            user_id__in=portal_user_ids
        )
        if status_filter:
            legacy_qs = legacy_qs.filter(approval_status=status_filter)

        rows = [_serialize_portal_agent(agent) for agent in portal_qs]
        rows.extend(_serialize_legacy_profile(profile) for profile in legacy_qs)
        rows.sort(key=lambda row: row['created_at'], reverse=True)
        return Response({'results': rows})


class AdminUnifiedDeliveryAgentApproveView(APIView):
    permission_classes = [IsAuthenticated, IsAdminOrAreaAdmin]

    def post(self, request, unified_id: str):
        if unified_id.startswith('portal-'):
            return _approve_portal(request, int(unified_id.split('-', 1)[1]))
        if unified_id.startswith('legacy-'):
            return _approve_legacy(request, int(unified_id.split('-', 1)[1]))
        return Response({'detail': 'Invalid agent id.'}, status=status.HTTP_404_NOT_FOUND)


class AdminUnifiedDeliveryAgentRejectView(APIView):
    permission_classes = [IsAuthenticated, IsAdminOrAreaAdmin]

    def post(self, request, unified_id: str):
        reason = (request.data.get('reason') or '').strip()
        if not reason:
            return Response({'reason': 'Rejection reason is required.'}, status=400)
        if unified_id.startswith('portal-'):
            return _reject_portal(request, int(unified_id.split('-', 1)[1]), reason)
        if unified_id.startswith('legacy-'):
            return _reject_legacy(request, int(unified_id.split('-', 1)[1]), reason)
        return Response({'detail': 'Invalid agent id.'}, status=status.HTTP_404_NOT_FOUND)


def _approve_portal(request, pk: int):
    agent = _portal_agents_queryset_for_admin(request.user).filter(pk=pk).first()
    if not agent:
        return Response({'detail': 'Agent not found.'}, status=404)
    agent.status = DeliveryAgent.Status.APPROVED
    agent.rejection_reason = ''
    agent.save(update_fields=['status', 'rejection_reason', 'updated_at'])
    if agent.user_id:
        agent.user.is_active = True
        agent.user.save(update_fields=['is_active'])
        sync_delivery_agent_profile(agent)
        Notification.objects.create(
            user=agent.user,
            type=Notification.NotificationType.APPLICATION_APPROVED,
            title='Application approved',
            message='Your delivery partner application has been approved.',
            redirect_url='/delivery-agent/home',
        )
    return Response(_serialize_portal_agent(agent))


def _reject_portal(request, pk: int, reason: str):
    agent = _portal_agents_queryset_for_admin(request.user).filter(pk=pk).first()
    if not agent:
        return Response({'detail': 'Agent not found.'}, status=404)
    agent.status = DeliveryAgent.Status.REJECTED
    agent.rejection_reason = reason
    agent.is_available = False
    agent.save(update_fields=['status', 'rejection_reason', 'is_available', 'updated_at'])
    if agent.user_id:
        sync_delivery_agent_profile(agent)
        Notification.objects.create(
            user=agent.user,
            type=Notification.NotificationType.APPLICATION_REJECTED,
            title='Application not approved',
            message=f'Your delivery partner application was not approved. Reason: {reason}',
            redirect_url='/delivery-agent/register',
        )
    return Response(_serialize_portal_agent(agent))


def _approve_legacy(request, pk: int):
    profile = delivery_agent_profiles_queryset_for_admin(request.user).filter(pk=pk).first()
    if not profile:
        return Response({'detail': 'Agent not found.'}, status=404)
    from django.utils import timezone

    profile.approval_status = DeliveryAgentProfile.ApprovalStatus.APPROVED
    profile.rejection_reason = ''
    profile.approved_at = timezone.now()
    profile.approved_by = request.user
    profile.save(
        update_fields=['approval_status', 'rejection_reason', 'approved_at', 'approved_by', 'updated_at']
    )
    profile.user.is_active = True
    profile.user.save(update_fields=['is_active'])
    Notification.objects.create(
        user=profile.user,
        type='application_approved',
        title='Application Approved!',
        message='Your delivery agent application has been approved. You can now log in.',
        redirect_url='/delivery/login',
    )
    return Response(_serialize_legacy_profile(profile))


def _reject_legacy(request, pk: int, reason: str):
    profile = delivery_agent_profiles_queryset_for_admin(request.user).filter(pk=pk).first()
    if not profile:
        return Response({'detail': 'Agent not found.'}, status=404)
    profile.approval_status = DeliveryAgentProfile.ApprovalStatus.REJECTED
    profile.rejection_reason = reason
    profile.save(update_fields=['approval_status', 'rejection_reason', 'updated_at'])
    profile.user.is_active = False
    profile.user.save(update_fields=['is_active'])
    Notification.objects.create(
        user=profile.user,
        type='application_rejected',
        title='Application Rejected',
        message=f'Your application was rejected. Reason: {reason}',
        redirect_url='/delivery/register',
    )
    return Response(_serialize_legacy_profile(profile))
