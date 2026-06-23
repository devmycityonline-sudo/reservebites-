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
        branch_id=branch_id,
        is_active=True,
    ).exists()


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
