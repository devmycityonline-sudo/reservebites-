"""Server-side SaaS billing access guards for live-ops endpoints."""

from rest_framework import status
from rest_framework.permissions import SAFE_METHODS, BasePermission

from rb.saas_billing_services import restaurant_saas_live_ops_allowed, restaurant_saas_write_allowed
from rb.utils import error_response

LIVE_OPS_DENIED_MESSAGE = (
    'Live Orders, POS, and KDS require an active subscription. '
    'Choose and activate a plan under Plans & Billing.'
)

WRITE_DENIED_MESSAGE = (
    'Your subscription is read-only. Renew or activate a plan to make changes.'
)


def live_ops_denied_response():
    return error_response(LIVE_OPS_DENIED_MESSAGE, status.HTTP_403_FORBIDDEN)


def write_denied_response():
    return error_response(WRITE_DENIED_MESSAGE, status.HTTP_403_FORBIDDEN)


def ensure_live_ops_for_restaurant(restaurant):
    if not restaurant_saas_live_ops_allowed(restaurant):
        return live_ops_denied_response()
    return None


def ensure_live_ops_for_branch(branch):
    return ensure_live_ops_for_restaurant(branch.restaurant)


def ensure_write_for_restaurant(restaurant):
    if not restaurant_saas_write_allowed(restaurant):
        return write_denied_response()
    return None


def validate_branch_live_ops_for_customer_order(branch) -> None:
    """Raise DRF ValidationError when the restaurant cannot accept live customer orders."""
    from rest_framework import serializers

    if branch is None:
        raise serializers.ValidationError('Branch is required.')
    if not restaurant_saas_live_ops_allowed(branch.restaurant):
        raise serializers.ValidationError(
            'This restaurant is not currently accepting orders. Please try again later.'
        )


def validate_restaurant_live_ops_for_customer_order(restaurant) -> None:
    from rest_framework import serializers

    if restaurant is None:
        raise serializers.ValidationError('Restaurant is required.')
    if not restaurant_saas_live_ops_allowed(restaurant):
        raise serializers.ValidationError(
            'This restaurant is not currently accepting orders. Please try again later.'
        )


def _restaurant_from_view_kwargs(kwargs):
    from rb.models import Branch, Restaurant

    restaurant_id = kwargs.get('restaurant_id')
    if restaurant_id is not None:
        return Restaurant.objects.filter(pk=restaurant_id).first()

    pk = kwargs.get('pk')
    branch_id = kwargs.get('branch_id')
    if branch_id is not None:
        branch = Branch.objects.filter(pk=branch_id).select_related('restaurant').first()
        return branch.restaurant if branch else None

    if pk is not None and 'branch_id' not in kwargs:
        return Restaurant.objects.filter(pk=pk).first()

    item_id = kwargs.get('item_id')
    if item_id is not None:
        from menu.models import MenuItem

        item = MenuItem.objects.filter(pk=item_id).select_related('branch__restaurant').first()
        return item.branch.restaurant if item else None

    group_id = kwargs.get('group_id')
    if group_id is not None:
        from menu.models import AddOnGroup

        group = AddOnGroup.objects.filter(pk=group_id).select_related('item__branch__restaurant').first()
        return group.item.branch.restaurant if group else None

    return None


class RequiresRestaurantSaasWrite(BasePermission):
    """Block owner-panel mutations when subscription is cancelled or past grace."""

    message = WRITE_DENIED_MESSAGE

    def has_permission(self, request, view):
        if request.method in SAFE_METHODS:
            return True
        restaurant = _restaurant_from_view_kwargs(view.kwargs)
        if restaurant is None:
            return True
        return restaurant_saas_write_allowed(restaurant)