from rest_framework.permissions import BasePermission

from menu.models import AddOnGroup, MenuItem
from rb.models import Branch, User


class IsSuperAdmin(BasePermission):
    def has_permission(self, request, view):
        return (
            request.user
            and request.user.is_authenticated
            and request.user.role == User.Role.SUPER_ADMIN
        )


class IsRestaurantOwner(BasePermission):
    """Allow only restaurant owners who own the branch (or related item/group)."""

    message = 'You do not have permission to manage this branch menu.'

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        if request.user.role != User.Role.RESTAURANT_OWNER:
            return False

        branch_id = view.kwargs.get('branch_id')
        item_id = view.kwargs.get('item_id')
        group_id = view.kwargs.get('group_id')

        if branch_id is not None:
            return Branch.objects.filter(
                pk=branch_id,
                restaurant__owner_id=request.user.id,
            ).exists()
        if item_id is not None:
            return MenuItem.objects.filter(
                pk=item_id,
                branch__restaurant__owner_id=request.user.id,
            ).exists()
        if group_id is not None:
            return AddOnGroup.objects.filter(
                pk=group_id,
                item__branch__restaurant__owner_id=request.user.id,
            ).exists()
        return True
