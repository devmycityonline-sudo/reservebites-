from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from rb.models import RestaurantStaff
from rb.restaurant_permissions import IsOwnerOfRestaurant, get_owner_restaurant_or_404
from rb.staff_serializers import StaffCreateSerializer, StaffDetailSerializer, StaffUpdateSerializer
from rb.utils import error_response, success_list_response, success_response, validation_error_response


class RestaurantStaffListCreateView(APIView):
    """GET/POST /api/restaurants/my/<restaurant_id>/staff/"""

    permission_classes = [IsAuthenticated, IsOwnerOfRestaurant]

    def get(self, request, restaurant_id):
        get_owner_restaurant_or_404(request.user, restaurant_id)
        staff_qs = (
            RestaurantStaff.objects.filter(restaurant_id=restaurant_id)
            .select_related('user', 'branch')
            .order_by('-joined_at')
        )
        return success_list_response(StaffDetailSerializer(staff_qs, many=True).data)

    def post(self, request, restaurant_id):
        restaurant = get_owner_restaurant_or_404(request.user, restaurant_id)
        serializer = StaffCreateSerializer(
            data=request.data,
            context={'restaurant': restaurant, 'request': request},
        )
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        staff = serializer.save()
        return success_response(
            StaffDetailSerializer(staff).data,
            message='Staff member created successfully',
            status=status.HTTP_201_CREATED,
        )


class RestaurantStaffDetailView(APIView):
    """GET/PATCH/DELETE /api/restaurants/my/<restaurant_id>/staff/<pk>/"""

    permission_classes = [IsAuthenticated, IsOwnerOfRestaurant]

    def _get_staff(self, request, restaurant_id, pk):
        get_owner_restaurant_or_404(request.user, restaurant_id)
        staff = (
            RestaurantStaff.objects.filter(pk=pk, restaurant_id=restaurant_id)
            .select_related('user', 'branch')
            .first()
        )
        if staff is None:
            return None
        return staff

    def get(self, request, restaurant_id, pk):
        staff = self._get_staff(request, restaurant_id, pk)
        if staff is None:
            return error_response('Staff member not found.', status=status.HTTP_404_NOT_FOUND)
        return success_response(StaffDetailSerializer(staff).data)

    def patch(self, request, restaurant_id, pk):
        staff = self._get_staff(request, restaurant_id, pk)
        if staff is None:
            return error_response('Staff member not found.', status=status.HTTP_404_NOT_FOUND)
        serializer = StaffUpdateSerializer(staff, data=request.data, partial=True)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        staff = serializer.save()
        staff.refresh_from_db()
        return success_response(
            StaffDetailSerializer(staff).data,
            message='Staff member updated',
        )

    def delete(self, request, restaurant_id, pk):
        staff = self._get_staff(request, restaurant_id, pk)
        if staff is None:
            return error_response('Staff member not found.', status=status.HTTP_404_NOT_FOUND)
        staff.is_active = False
        staff.user.is_active = False
        staff.save(update_fields=['is_active', 'updated_at'])
        staff.user.save(update_fields=['is_active'])
        return success_response(None, message='Staff member deactivated')


class RestaurantStaffResetPasswordView(APIView):
    """POST /api/restaurants/my/<restaurant_id>/staff/<pk>/reset-password/"""

    permission_classes = [IsAuthenticated, IsOwnerOfRestaurant]

    def post(self, request, restaurant_id, pk):
        get_owner_restaurant_or_404(request.user, restaurant_id)
        staff = (
            RestaurantStaff.objects.filter(pk=pk, restaurant_id=restaurant_id)
            .select_related('user')
            .first()
        )
        if staff is None:
            return error_response('Staff member not found.', status=status.HTTP_404_NOT_FOUND)

        new_password = request.data.get('new_password', '').strip()
        if len(new_password) < 8:
            return error_response('Password must be at least 8 characters.', 400)

        staff.user.set_password(new_password)
        staff.user.save(update_fields=['password'])
        return success_response(None, message='Password updated')
