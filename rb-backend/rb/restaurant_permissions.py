from django.shortcuts import get_object_or_404
from rest_framework.permissions import BasePermission

from rb.models import Branch, Restaurant, User


class IsRestaurantOwner(BasePermission):
    message = 'Restaurant owner access required.'

    def has_permission(self, request, view):
        return (
            request.user
            and request.user.is_authenticated
            and request.user.role == User.Role.RESTAURANT_OWNER
        )


def get_owner_restaurant_or_404(user, restaurant_id):
    return get_object_or_404(Restaurant, id=restaurant_id, owner=user)


def get_owner_branch_or_404(user, restaurant_id, branch_id):
    return get_object_or_404(
        Branch.objects.select_related('restaurant'),
        id=branch_id,
        restaurant_id=restaurant_id,
        restaurant__owner=user,
    )
