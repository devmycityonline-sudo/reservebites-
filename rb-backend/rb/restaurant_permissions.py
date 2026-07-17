from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework.exceptions import NotFound, PermissionDenied
from rest_framework.permissions import BasePermission

from rb.models import Branch, Restaurant, RestaurantStaff, Table, User


class IsRestaurantOwner(BasePermission):
    message = 'Restaurant owner access required.'

    def has_permission(self, request, view):
        return (
            request.user
            and request.user.is_authenticated
            and request.user.role == User.Role.RESTAURANT_OWNER
        )


def user_owns_branch(user, restaurant_id, branch_id):
    return Branch.objects.filter(
        id=branch_id,
        restaurant_id=restaurant_id,
        restaurant__owner=user,
    ).exists()


def user_has_branch_access(user, restaurant_id, branch_id):
    if not user or not user.is_authenticated:
        return False
    if user_owns_branch(user, restaurant_id, branch_id):
        return True
    return RestaurantStaff.objects.filter(
        user=user,
        restaurant_id=restaurant_id,
        is_active=True,
    ).filter(
        Q(branch_id=branch_id) | Q(branch__isnull=True)
    ).exists()


def staff_has_module_for_branch(user, restaurant_id, branch_id, module):
    if user_owns_branch(user, restaurant_id, branch_id):
        return True
    staff = (
        RestaurantStaff.objects.filter(
            user=user,
            restaurant_id=restaurant_id,
            is_active=True,
        )
        .filter(Q(branch_id=branch_id) | Q(branch__isnull=True))
        .first()
    )
    if staff is None:
        return False
    return bool(staff.get_permissions().get(module))


class IsBranchStaffOrOwner(BasePermission):
    message = 'You do not have permission to access this branch.'

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            self.message = 'Authentication required.'
            return False

        restaurant_id = view.kwargs.get('restaurant_id')
        branch_id = view.kwargs.get('branch_id')
        if restaurant_id is None or branch_id is None:
            self.message = 'Branch context is required.'
            return False

        if not user_has_branch_access(request.user, restaurant_id, branch_id):
            self.message = 'You do not have permission to access this branch.'
            return False

        return True


class IsBranchStaffOrOwnerWithModule(BasePermission):
    """Owners always pass; staff must have branch access and the module permission."""

    module = None
    message = 'You do not have permission to access this module.'

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            self.message = 'Authentication required.'
            return False

        restaurant_id = view.kwargs.get('restaurant_id')
        branch_id = view.kwargs.get('branch_id')
        if restaurant_id is None or branch_id is None:
            self.message = 'Branch context is required.'
            return False

        if not user_has_branch_access(request.user, restaurant_id, branch_id):
            self.message = 'You do not have permission to access this branch.'
            return False

        if user_owns_branch(request.user, restaurant_id, branch_id):
            return True

        if request.user.role not in (User.Role.RESTAURANT_STAFF, User.Role.KITCHEN_STAFF):
            return False

        if self.module is None:
            return True

        return staff_has_module_for_branch(
            request.user, restaurant_id, branch_id, self.module
        )


class IsBranchStaffOrOwnerForTables(IsBranchStaffOrOwnerWithModule):
    module = 'tables'


class IsBranchStaffOrOwnerForTakeaway(IsBranchStaffOrOwnerWithModule):
    module = 'takeaway'


def _live_ops_allowed_for_restaurant_id(restaurant_id) -> bool:
    from rb.models import Restaurant
    from rb.saas_billing_services import restaurant_saas_live_ops_allowed

    restaurant = Restaurant.objects.filter(pk=restaurant_id).first()
    return restaurant is not None and restaurant_saas_live_ops_allowed(restaurant)


class IsBranchStaffOrOwnerForKds(IsBranchStaffOrOwnerWithModule):
    module = 'kds'

    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False
        restaurant_id = view.kwargs.get('restaurant_id')
        if not _live_ops_allowed_for_restaurant_id(restaurant_id):
            self.message = (
                'Live Orders, POS, and KDS require an active subscription. '
                'Choose and activate a plan under Plans & Billing.'
            )
            return False
        return True


class IsBranchStaffOrOwnerForReservations(IsBranchStaffOrOwnerWithModule):
    module = 'reservations'


class IsBranchStaffOrOwnerForOrders(IsBranchStaffOrOwnerWithModule):
    module = 'orders'

    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False
        restaurant_id = view.kwargs.get('restaurant_id')
        if not _live_ops_allowed_for_restaurant_id(restaurant_id):
            self.message = (
                'Live Orders, POS, and KDS require an active subscription. '
                'Choose and activate a plan under Plans & Billing.'
            )
            return False
        return True


class IsOwnerOfRestaurant(BasePermission):
    """Owner must own the restaurant_id in URL kwargs (no branch required)."""

    message = 'You do not have permission to access this restaurant.'

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            self.message = 'Authentication required.'
            return False
        if request.user.role != User.Role.RESTAURANT_OWNER:
            return False
        restaurant_id = view.kwargs.get('restaurant_id')
        if restaurant_id is None:
            self.message = 'Restaurant context is required.'
            return False
        return Restaurant.objects.filter(id=restaurant_id, owner=request.user, is_active=True).exists()


class IsBranchOwner(BasePermission):
    """Authenticated user must own the branch identified by URL kwargs."""

    message = 'You do not have permission to access this branch.'

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            self.message = 'Authentication required.'
            return False

        restaurant_id = view.kwargs.get('restaurant_id')
        branch_id = view.kwargs.get('branch_id')
        if restaurant_id is None or branch_id is None:
            self.message = 'Branch context is required.'
            return False

        if not user_owns_branch(request.user, restaurant_id, branch_id):
            self.message = 'You do not have permission to access this branch.'
            return False

        return True


class IsBranchOwnerTableStructure(BasePermission):
    message = 'Only the restaurant owner can manage table structure.'

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            self.message = 'Authentication required.'
            return False

        restaurant_id = view.kwargs.get('restaurant_id')
        branch_id = view.kwargs.get('branch_id')
        if restaurant_id is None or branch_id is None:
            self.message = 'Branch context is required.'
            return False

        if not user_owns_branch(request.user, restaurant_id, branch_id):
            return False

        return True


class IsBranchOwnerFloors(BasePermission):
    message = 'Only the restaurant owner can manage floors.'

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            self.message = 'Authentication required.'
            return False

        restaurant_id = view.kwargs.get('restaurant_id')
        branch_id = view.kwargs.get('branch_id')
        if restaurant_id is None or branch_id is None:
            self.message = 'Branch context is required.'
            return False

        if not user_owns_branch(request.user, restaurant_id, branch_id):
            return False

        return True


def get_owner_restaurant_or_404(user, restaurant_id):
    return get_object_or_404(Restaurant, id=restaurant_id, owner=user)


def get_owner_branch_or_404(user, restaurant_id, branch_id):
    return get_object_or_404(
        Branch.objects.select_related('restaurant'),
        id=branch_id,
        restaurant_id=restaurant_id,
        restaurant__owner=user,
    )


def get_branch_for_user(user, restaurant_id, branch_id):
    branch = (
        Branch.objects.select_related('restaurant')
        .filter(id=branch_id, restaurant_id=restaurant_id)
        .first()
    )
    if branch is None:
        raise NotFound('Branch not found.')
    if not user_has_branch_access(user, restaurant_id, branch_id):
        raise PermissionDenied('You do not have permission to access this branch.')
    return branch


def get_branch_table_or_404(user, restaurant_id, branch_id, table_id):
    branch = get_branch_for_user(user, restaurant_id, branch_id)
    return get_object_or_404(Table, id=table_id, branch=branch, is_active=True)
