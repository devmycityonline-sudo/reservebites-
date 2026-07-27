from rest_framework.exceptions import NotFound, PermissionDenied

from inventory.permissions import get_active_staff, parse_branch_id, user_owns_restaurant
from rb.models import Branch
from rb.restaurant_permissions import get_branch_for_user


def resolve_branch(request, restaurant):
    """
    Resolve the active branch for an inventory request.

    Owners may omit branch_id when the restaurant has a single active branch;
    otherwise branch_id is required. Staff use their assigned branch unless they
    have all-branches access and pass an explicit branch_id.

    Warehouse branches (is_warehouse=True) are valid inventory sources/destinations
    (central stock) even though they are excluded from customer/POS order placement.
    """
    branch_id = parse_branch_id(request)
    active_branches = Branch.objects.filter(restaurant=restaurant, is_active=True)

    if branch_id is not None:
        return get_branch_for_user(request.user, restaurant.id, branch_id)

    if user_owns_restaurant(request.user, restaurant.id):
        branches = list(active_branches.order_by('-is_primary', 'id'))
        if len(branches) == 1:
            return branches[0]
        raise PermissionDenied('branch_id is required when the restaurant has multiple branches.')

    staff = get_active_staff(request.user, restaurant.id)
    if staff is None:
        raise PermissionDenied('You do not have permission to access inventory for this restaurant.')

    if staff.branch_id:
        return staff.branch

    branches = list(active_branches.order_by('-is_primary', 'id'))
    if len(branches) == 1:
        return branches[0]
    raise PermissionDenied('branch_id is required for all-branches staff.')


def staff_branch_ids_for_user(user, restaurant_id):
    """Branch IDs a staff user may access for inventory (for transfer list filters)."""
    staff = get_active_staff(user, restaurant_id)
    if staff is None:
        return []
    if staff.branch_id:
        return [staff.branch_id]
    return list(
        Branch.objects.filter(restaurant_id=restaurant_id, is_active=True).values_list('id', flat=True)
    )


def assert_user_can_access_branch(user, restaurant_id, branch_id):
    """Raise PermissionDenied when a branch-scoped staff user cannot access branch_id."""
    if user_owns_restaurant(user, restaurant_id):
        return
    allowed = staff_branch_ids_for_user(user, restaurant_id)
    if not allowed or branch_id not in allowed:
        raise PermissionDenied('You do not have access to this branch.')


def assert_user_can_access_transfer(user, restaurant_id, transfer):
    """Staff may view/act on a transfer if they can access source or destination."""
    if user_owns_restaurant(user, restaurant_id):
        return
    allowed = staff_branch_ids_for_user(user, restaurant_id)
    if transfer.source_branch_id in allowed or transfer.destination_branch_id in allowed:
        return
    raise PermissionDenied('You do not have access to this transfer.')

