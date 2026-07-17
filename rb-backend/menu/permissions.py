from django.db.models import Q
from rest_framework.permissions import SAFE_METHODS, BasePermission

from menu.models import AddOnGroup, MenuItem
from rb.models import Branch, RestaurantStaff, User
from rb.saas_billing_services import restaurant_saas_write_allowed


def staff_has_menu_branch_access(user, branch_id):
    branch = Branch.objects.filter(pk=branch_id).select_related('restaurant').first()
    if branch is None:
        return False
    if user.role == User.Role.RESTAURANT_OWNER and branch.restaurant.owner_id == user.id:
        return True
    if user.role not in (User.Role.RESTAURANT_STAFF, User.Role.KITCHEN_STAFF):
        return False
    staff = (
        RestaurantStaff.objects.filter(
            user=user,
            restaurant_id=branch.restaurant_id,
            is_active=True,
        )
        .filter(Q(branch_id=branch_id) | Q(branch__isnull=True))
        .first()
    )
    return staff is not None and bool(staff.get_permissions().get('menu'))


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


class IsRestaurantOwnerOrStaffMenuRead(BasePermission):
    """Owners or staff with menu permission may read branch menu data."""

    message = 'You do not have permission to view this branch menu.'

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        branch_id = view.kwargs.get('branch_id')
        if branch_id is None:
            return False
        return staff_has_menu_branch_access(request.user, branch_id)


class IsRestaurantOwnerOrStaffMenuManage(BasePermission):
    """Owners or staff with menu permission may create and edit branch menu data."""

    message = 'You do not have permission to manage this branch menu.'

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False

        branch_id = view.kwargs.get('branch_id')
        item_id = view.kwargs.get('item_id')
        group_id = view.kwargs.get('group_id')
        allowed = False

        if branch_id is not None:
            allowed = staff_has_menu_branch_access(request.user, branch_id)
        elif item_id is not None:
            item = MenuItem.objects.filter(pk=item_id).select_related('branch').first()
            if item is None:
                return False
            allowed = staff_has_menu_branch_access(request.user, item.branch_id)
        elif group_id is not None:
            group = AddOnGroup.objects.filter(pk=group_id).select_related('item__branch').first()
            if group is None:
                return False
            allowed = staff_has_menu_branch_access(request.user, group.item.branch_id)
        else:
            allowed = request.user.role == User.Role.RESTAURANT_OWNER

        if not allowed:
            return False
        if request.method in SAFE_METHODS:
            return True

        restaurant = None
        if branch_id is not None:
            branch = Branch.objects.filter(pk=branch_id).select_related('restaurant').first()
            restaurant = branch.restaurant if branch else None
        elif item_id is not None:
            item = MenuItem.objects.filter(pk=item_id).select_related('branch__restaurant').first()
            restaurant = item.branch.restaurant if item else None
        elif group_id is not None:
            group = AddOnGroup.objects.filter(pk=group_id).select_related('item__branch__restaurant').first()
            restaurant = group.item.branch.restaurant if group else None

        if restaurant is None:
            return True
        return restaurant_saas_write_allowed(restaurant)


class IsRestaurantOwnerOrStaffMenuToggle(BasePermission):
    """Owners or staff with menu permission may toggle item availability."""

    message = 'You do not have permission to update menu availability.'

    def has_permission(self, request, view):
        if not IsRestaurantOwnerOrStaffMenuRead().has_permission(request, view):
            return False
        if request.method in SAFE_METHODS:
            return True
        branch_id = view.kwargs.get('branch_id')
        if branch_id is None:
            return True
        branch = Branch.objects.filter(pk=branch_id).select_related('restaurant').first()
        if branch is None:
            return True
        return restaurant_saas_write_allowed(branch.restaurant)
