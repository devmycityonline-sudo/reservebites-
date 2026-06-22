from rest_framework.permissions import BasePermission

from rb.area_admin_utils import restaurant_queryset_for_area_admin
from rb.models import AreaAdmin, Restaurant, User


class IsSuperAdmin(BasePermission):
    def has_permission(self, request, view):
        return (
            request.user.is_authenticated
            and request.user.role == User.Role.SUPER_ADMIN
        )


class IsAdminOrAreaAdmin(BasePermission):
    def has_permission(self, request, view):
        return (
            request.user.is_authenticated
            and request.user.role in (User.Role.SUPER_ADMIN, User.Role.AREA_ADMIN)
        )


def get_restaurant_queryset_for_admin(user):
    if user.role == User.Role.SUPER_ADMIN:
        return Restaurant.objects.all()
    if user.role == User.Role.AREA_ADMIN:
        try:
            area_admin = user.area_admin_profile
        except AreaAdmin.DoesNotExist:
            return Restaurant.objects.none()
        return restaurant_queryset_for_area_admin(area_admin)
    return Restaurant.objects.none()
