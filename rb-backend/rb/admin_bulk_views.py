"""Admin bulk operations (ADM-03, ADM-04)."""

from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from rb.admin_permissions import HasAdminPermission
from rb.admin_platform_views import _users_queryset_for_admin
from rb.models import Restaurant, User
from rb.permissions import IsAdminOrAreaAdmin, get_restaurant_queryset_for_admin

# Safe targets for bulk role change — never super_admin or area_admin.
BULK_ASSIGNABLE_ROLES = {
    User.Role.CUSTOMER,
    User.Role.RESTAURANT_OWNER,
    User.Role.RESTAURANT_STAFF,
    User.Role.KITCHEN_STAFF,
    User.Role.DELIVERY_AGENT,
}


class AdminUserBulkUpdateView(APIView):
    """POST /api/admin/users/bulk-update/"""

    permission_classes = [HasAdminPermission('users.manage')]

    def post(self, request):
        user_ids = request.data.get('user_ids') or []
        action = (request.data.get('action') or '').strip().lower()
        role = (request.data.get('role') or '').strip().lower()

        if not isinstance(user_ids, list) or not user_ids:
            return Response({'user_ids': 'Provide a non-empty list of user IDs.'}, status=400)
        if action not in {'activate', 'deactivate', 'set_role'}:
            return Response({'action': 'Use activate, deactivate, or set_role.'}, status=400)
        if action == 'set_role' and role not in BULK_ASSIGNABLE_ROLES:
            return Response(
                {
                    'role': (
                        'Bulk role change supports customer, restaurant_owner, '
                        'restaurant_staff, kitchen_staff, delivery_agent only.'
                    ),
                },
                status=400,
            )

        updated = 0
        skipped = 0
        qs = _users_queryset_for_admin(request.user).filter(pk__in=user_ids)
        for user in qs:
            if user.role in (User.Role.SUPER_ADMIN, User.Role.AREA_ADMIN):
                skipped += 1
                continue
            if user.pk == request.user.pk and action == 'deactivate':
                skipped += 1
                continue

            if action == 'activate':
                if not user.is_active:
                    user.is_active = True
                    user.save(update_fields=['is_active'])
                    updated += 1
            elif action == 'deactivate':
                if user.is_active:
                    user.is_active = False
                    user.save(update_fields=['is_active'])
                    updated += 1
            elif action == 'set_role' and user.role != role:
                user.role = role
                user.save(update_fields=['role'])
                updated += 1

        return Response({'updated': updated, 'skipped': skipped, 'action': action})


class AdminRestaurantBulkStatusView(APIView):
    """POST /api/admin/restaurants/bulk-status/"""

    permission_classes = [IsAdminOrAreaAdmin]

    def post(self, request):
        restaurant_ids = request.data.get('restaurant_ids') or []
        action = (request.data.get('action') or '').strip().lower()

        if not isinstance(restaurant_ids, list) or not restaurant_ids:
            return Response({'restaurant_ids': 'Provide a non-empty list of restaurant IDs.'}, status=400)
        if action not in {'suspend', 'activate'}:
            return Response({'action': 'Use suspend or activate.'}, status=400)

        updated = 0
        qs = get_restaurant_queryset_for_admin(request.user).filter(
            pk__in=restaurant_ids,
            approval_status=Restaurant.ApprovalStatus.APPROVED,
        )
        for restaurant in qs:
            if action == 'suspend':
                if restaurant.is_active:
                    restaurant.is_active = False
                    restaurant.save(update_fields=['is_active'])
                    restaurant.branches.update(is_active=False)
                    updated += 1
            else:
                if not restaurant.is_active:
                    restaurant.is_active = True
                    restaurant.save(update_fields=['is_active'])
                    restaurant.branches.update(is_active=True)
                    updated += 1

        return Response({'updated': updated, 'action': action})
