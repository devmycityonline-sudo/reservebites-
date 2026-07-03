from rest_framework.permissions import BasePermission

from rb.area_admin_utils import (
    branch_queryset_for_area_admin,
    draft_queryset_for_area_admin,
    restaurant_queryset_for_area_admin,
)
from rb.models import AreaAdmin, Branch, Restaurant, RestaurantDraft, User


class IsStaffMember(BasePermission):
    """Authenticated restaurant or kitchen staff with an active staff profile."""

    message = 'Staff access required.'

    def has_permission(self, request, view):
        user = request.user
        if user is None or not user.is_authenticated:
            return False
        if user.role not in (User.Role.RESTAURANT_STAFF, User.Role.KITCHEN_STAFF):
            return False
        staff_profile = getattr(user, 'staff_profile', None)
        if staff_profile is not None:
            return bool(staff_profile.is_active)
        from rb.models import RestaurantStaff

        return RestaurantStaff.objects.filter(user=user, is_active=True).exists()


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


def get_draft_queryset_for_admin(user):
    if user.role == User.Role.SUPER_ADMIN:
        return RestaurantDraft.objects.all()
    if user.role == User.Role.AREA_ADMIN:
        try:
            area_admin = user.area_admin_profile
        except AreaAdmin.DoesNotExist:
            return RestaurantDraft.objects.none()
        return draft_queryset_for_area_admin(area_admin)
    return RestaurantDraft.objects.none()


def get_branch_queryset_for_admin(user):
    if user.role == User.Role.SUPER_ADMIN:
        return Branch.objects.all()
    if user.role == User.Role.AREA_ADMIN:
        try:
            area_admin = user.area_admin_profile
        except AreaAdmin.DoesNotExist:
            return Branch.objects.none()
        return branch_queryset_for_area_admin(area_admin)
    return Branch.objects.none()
