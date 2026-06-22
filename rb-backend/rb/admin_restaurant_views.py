from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from rb.email_service import send_branded_email
from rb.models import Branch, Restaurant
from rb.owner_views import restaurant_cover_url
from rb.area_admin_utils import get_area_admin_for_restaurant
from rb.permissions import IsAdminOrAreaAdmin, get_restaurant_queryset_for_admin

User = get_user_model()


class IsSuperAdmin(IsAuthenticated):
    def has_permission(self, request, view):
        return (
            super().has_permission(request, view)
            and request.user.role == User.Role.SUPER_ADMIN
        )


def _resolve_area_admin(restaurant):
    if restaurant.assigned_area_admin_id:
        aa = restaurant.assigned_area_admin
        return {
            'id': aa.id,
            'email': aa.user.email,
            'full_name': aa.user.full_name,
        }
    match = get_area_admin_for_restaurant(restaurant)
    if match:
        return {
            'id': match.id,
            'email': match.user.email,
            'full_name': match.user.full_name,
        }
    return None

class AdminPendingRestaurantsView(APIView):
    permission_classes = [IsAdminOrAreaAdmin]

    def get(self, request):
        restaurants = (
            get_restaurant_queryset_for_admin(request.user)
            .filter(approval_status=Restaurant.ApprovalStatus.PENDING)
            .select_related('owner', 'assigned_area_admin', 'assigned_area_admin__user')
            .order_by('-submitted_at', '-created_at')
        )
        data = [
            {
                'id': restaurant.id,
                'name': restaurant.name,
                'owner_name': restaurant.owner.full_name,
                'owner_email': restaurant.owner.email,
                'submitted_at': restaurant.submitted_at,
                'fssai_number': restaurant.fssai_number,
                'phone': restaurant.owner.phone or '',
                'cover_image_url': restaurant_cover_url(request, restaurant),
                'city': restaurant.city,
                'state': restaurant.state,
                'assigned_area_admin': _resolve_area_admin(restaurant),
            }
            for restaurant in restaurants
        ]
        return Response(data)


class AdminApproveRestaurantView(APIView):
    permission_classes = [IsAdminOrAreaAdmin]

    def post(self, request, pk):
        restaurant = (
            get_restaurant_queryset_for_admin(request.user)
            .filter(pk=pk, approval_status=Restaurant.ApprovalStatus.PENDING)
            .select_related('owner')
            .first()
        )
        if not restaurant:
            return Response({'detail': 'Restaurant not found.'}, status=status.HTTP_404_NOT_FOUND)

        restaurant.approval_status = Restaurant.ApprovalStatus.APPROVED
        restaurant.is_active = True
        restaurant.approved_at = timezone.now()
        restaurant.approved_by = request.user
        restaurant.rejection_reason = None
        restaurant.save(
            update_fields=[
                'approval_status',
                'is_active',
                'approved_at',
                'approved_by',
                'rejection_reason',
            ]
        )
        restaurant.branches.update(is_active=True)

        from rb.models import Notification
        Notification.objects.create(
            user=restaurant.owner,
            type=Notification.NotificationType.APPLICATION_APPROVED,
            title='Your application was approved!',
            message=f'{restaurant.name} is now live on ReserveBites.',
            redirect_url='/restaurant/application',
        )

        owner_email = restaurant.owner.email
        if owner_email:
            try:
                from django.conf import settings

                login_url = f'{settings.FRONTEND_URL.rstrip("/")}/restaurant/login'
                send_branded_email(
                    subject=f'Your restaurant {restaurant.name} has been approved',
                    template_name='restaurant_approved',
                    context={
                        'recipient_name': restaurant.owner.full_name,
                        'restaurant_name': restaurant.name,
                        'login_url': login_url,
                    },
                    recipient_list=[owner_email],
                )
            except Exception:
                pass

        return Response({'status': 'approved'})


class AdminRejectRestaurantView(APIView):
    permission_classes = [IsAdminOrAreaAdmin]

    def post(self, request, pk):
        reason = (request.data.get('reason') or '').strip()
        if not reason:
            return Response({'reason': 'Rejection reason is required.'}, status=status.HTTP_400_BAD_REQUEST)

        restaurant = (
            get_restaurant_queryset_for_admin(request.user)
            .filter(pk=pk, approval_status=Restaurant.ApprovalStatus.PENDING)
            .select_related('owner')
            .first()
        )
        if not restaurant:
            return Response({'detail': 'Restaurant not found.'}, status=status.HTTP_404_NOT_FOUND)

        restaurant.approval_status = Restaurant.ApprovalStatus.REJECTED
        restaurant.is_active = False
        restaurant.rejection_reason = reason
        restaurant.save(update_fields=['approval_status', 'is_active', 'rejection_reason'])
        restaurant.branches.update(is_active=False)

        from rb.models import Notification
        Notification.objects.create(
            user=restaurant.owner,
            type=Notification.NotificationType.APPLICATION_REJECTED,
            title='Application not approved',
            message=f'Reason: {reason}',
            redirect_url='/restaurant/application',
        )

        owner_email = restaurant.owner.email
        if owner_email:
            try:
                from django.conf import settings

                send_branded_email(
                    subject=f'Update on your ReserveBites application — {restaurant.name}',
                    template_name='restaurant_rejected',
                    context={
                        'recipient_name': restaurant.owner.full_name,
                        'restaurant_name': restaurant.name,
                        'rejection_reason': reason,
                        'support_email': settings.DEFAULT_FROM_EMAIL,
                    },
                    recipient_list=[owner_email],
                )
            except Exception:
                pass

        return Response({'status': 'rejected'})


class AdminApplicationDetailView(APIView):
    permission_classes = [IsAdminOrAreaAdmin]

    def get(self, request, pk):
        restaurant = (
            get_restaurant_queryset_for_admin(request.user)
            .filter(pk=pk)
            .prefetch_related('branches')
            .first()
        )
        if not restaurant:
            return Response({'detail': 'Restaurant not found.'}, status=status.HTTP_404_NOT_FOUND)

        from rb.owner_views import build_owner_registration_detail
        return Response(build_owner_registration_detail(restaurant, request))
