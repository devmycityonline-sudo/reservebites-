from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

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

        if update_fields:
            branch.save(update_fields=update_fields)

        return success_response(
            BranchSettingsSerializer(branch).data,
            message='Branch settings updated',
        )
