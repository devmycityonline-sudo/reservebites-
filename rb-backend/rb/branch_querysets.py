"""Branch queryset helpers — order-facing vs inventory/warehouse operations."""

from rest_framework import serializers

from rb.models import Branch


def exclude_warehouse_branches(queryset):
    """Exclude central warehouse branches from customer/order branch lists."""
    return queryset.filter(is_warehouse=False)


def is_order_eligible_branch(branch) -> bool:
    """True when a branch can accept customer orders, POS sales, kiosk orders, etc."""
    return bool(branch and branch.is_active and not branch.is_warehouse)


def order_eligible_branch_filter(**extra):
    """Keyword filter for Branch.objects.filter(...) on order-facing querysets."""
    return {'is_active': True, 'is_warehouse': False, **extra}


def validate_branch_allows_orders(branch, *, field='branch_id'):
    """Raise DRF ValidationError when branch is a warehouse."""
    if branch and branch.is_warehouse:
        raise serializers.ValidationError(
            {field: 'This branch is a central warehouse and cannot receive customer orders.'},
        )


def pick_order_eligible_branch(branches):
    """Pick primary or first branch suitable for customer-facing defaults."""
    branch_list = list(branches)
    primary = next(
        (branch for branch in branch_list if branch.is_primary and is_order_eligible_branch(branch)),
        None,
    )
    if primary:
        return primary
    return next((branch for branch in branch_list if is_order_eligible_branch(branch)), None)
