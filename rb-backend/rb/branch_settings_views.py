from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from django.contrib.auth.hashers import make_password

from rb.branch_settings_serializers import BranchSettingsSerializer, BranchSettingsUpdateSerializer
from rb.restaurant_permissions import IsRestaurantOwner, get_branch_for_user, get_owner_branch_or_404
from rb.utils import error_response, success_response, validation_error_response


class BranchSettingsView(APIView):
    """GET/PATCH /api/restaurants/my/<rid>/branches/<bid>/settings/"""

    def get_permissions(self):
        if self.request.method in ('PATCH', 'PUT'):
            return [IsAuthenticated(), IsRestaurantOwner()]
        return [IsAuthenticated()]

    def get(self, request, restaurant_id, branch_id):
        branch = get_branch_for_user(request.user, restaurant_id, branch_id)
        return success_response(BranchSettingsSerializer(branch).data)

    def patch(self, request, restaurant_id, branch_id):
        branch = get_owner_branch_or_404(request.user, restaurant_id, branch_id)
        serializer = BranchSettingsUpdateSerializer(data=request.data, partial=True)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        update_fields = []
        if 'delivery_fee' in serializer.validated_data:
            branch.delivery_fee = serializer.validated_data['delivery_fee']
            update_fields.append('delivery_fee')
        if 'delivery_fee_type' in serializer.validated_data:
            branch.delivery_fee_type = serializer.validated_data['delivery_fee_type']
            update_fields.append('delivery_fee_type')
        if 'pos_discount_auto_limit_percent' in serializer.validated_data:
            branch.pos_discount_auto_limit_percent = serializer.validated_data['pos_discount_auto_limit_percent']
            update_fields.append('pos_discount_auto_limit_percent')
        if 'pos_manager_pin' in serializer.validated_data:
            raw_pin = serializer.validated_data['pos_manager_pin']
            branch.pos_manager_pin = make_password(raw_pin) if raw_pin else ''
            update_fields.append('pos_manager_pin')

        if update_fields:
            branch.save(update_fields=update_fields)

        return success_response(
            BranchSettingsSerializer(branch).data,
            message='Branch settings updated',
        )
