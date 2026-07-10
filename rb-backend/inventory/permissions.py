from django.db.models import Q
from rest_framework.permissions import BasePermission

from rb.models import Restaurant, RestaurantStaff, User


def parse_restaurant_id(request):
    raw = request.query_params.get('restaurant_id') or request.data.get('restaurant_id')
    if raw is None or raw == '':
        return None
    try:
        return int(raw)
    except (TypeError, ValueError):
        return None


def parse_branch_id(request):
    raw = request.query_params.get('branch_id') or request.data.get('branch_id')
    if raw is None or raw == '':
        return None
    try:
        return int(raw)
    except (TypeError, ValueError):
        return None


def get_active_staff(user, restaurant_id):
    if restaurant_id is None:
        return None
    return (
        RestaurantStaff.objects.filter(
            user=user,
            restaurant_id=restaurant_id,
            is_active=True,
        )
        .select_related('restaurant')
        .first()
    )


def user_owns_restaurant(user, restaurant_id):
    if restaurant_id is None:
        return False
    return Restaurant.objects.filter(id=restaurant_id, owner=user).exists()


def staff_has_inventory_permission(staff):
    if staff is None:
        return False
    return bool(staff.get_permissions().get('inventory'))


def user_has_inventory_access(user, restaurant_id):
    if user_owns_restaurant(user, restaurant_id):
        return True
    staff = get_active_staff(user, restaurant_id)
    return staff_has_inventory_permission(staff)


def user_is_manager_for_restaurant(user, restaurant_id):
    staff = get_active_staff(user, restaurant_id)
    if staff is None or not staff_has_inventory_permission(staff):
        return False
    return staff.role == RestaurantStaff.StaffRole.MANAGER


def user_is_kitchen_for_restaurant(user, restaurant_id):
    staff = get_active_staff(user, restaurant_id)
    if staff is None or not staff_has_inventory_permission(staff):
        return False
    return (
        staff.role == RestaurantStaff.StaffRole.KITCHEN
        or user.role == User.Role.KITCHEN_STAFF
    )


class IsOwnerOfRestaurant(BasePermission):
    """Restaurant owner who owns the restaurant (restaurant_id query/body param)."""

    message = 'You do not have permission to access this restaurant.'

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            self.message = 'Authentication required.'
            return False
        if request.user.role != User.Role.RESTAURANT_OWNER:
            return False
        restaurant_id = parse_restaurant_id(request)
        if restaurant_id is None:
            self.message = 'restaurant_id is required.'
            return False
        return user_owns_restaurant(request.user, restaurant_id)


class IsManagerOfRestaurant(BasePermission):
    """Active staff with manager role and inventory permission."""

    message = 'Manager access required.'

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            self.message = 'Authentication required.'
            return False
        restaurant_id = parse_restaurant_id(request)
        if restaurant_id is None:
            self.message = 'restaurant_id is required.'
            return False
        return user_is_manager_for_restaurant(request.user, restaurant_id)


class IsKitchenOrManagerOrOwner(BasePermission):
    """Owner or any active staff with inventory permission."""

    message = 'You do not have permission to access inventory for this restaurant.'

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            self.message = 'Authentication required.'
            return False
        restaurant_id = parse_restaurant_id(request)
        if restaurant_id is None:
            self.message = 'restaurant_id is required.'
            return False
        return user_has_inventory_access(request.user, restaurant_id)


class IsOwnerOrManager(BasePermission):
    message = 'Owner or manager access required.'

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            self.message = 'Authentication required.'
            return False
        restaurant_id = parse_restaurant_id(request)
        if restaurant_id is None:
            self.message = 'restaurant_id is required.'
            return False
        if user_owns_restaurant(request.user, restaurant_id):
            return True
        return user_is_manager_for_restaurant(request.user, restaurant_id)
