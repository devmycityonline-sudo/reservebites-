from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from rb.device_provisioning_models import SuperadminPricingConfig
from rb.device_provisioning_serializers import (
    SuperadminPricingConfigSerializer,
    serialize_branch_device_summary,
)
from rb.device_provisioning_services import compute_restaurant_monthly_device_cost
from rb.models import Restaurant
from rb.permissions import IsSuperAdmin
from rb.utils import success_list_response, success_response


class DevicePricingReadView(APIView):
    """GET /api/device-pricing/ — read-only SaaS device pricing (owners + admins)."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        config = SuperadminPricingConfig.get_solo()
        return success_response(SuperadminPricingConfigSerializer(config).data)


class AdminDevicePricingView(APIView):
    """GET/PUT /api/admin/device-pricing/ — singleton SuperadminPricingConfig (superadmin write)."""

    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def get(self, request):
        config = SuperadminPricingConfig.get_solo()
        return success_response(SuperadminPricingConfigSerializer(config).data)

    def put(self, request):
        config = SuperadminPricingConfig.get_solo()
        serializer = SuperadminPricingConfigSerializer(config, data=request.data, partial=True)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        serializer.save()
        return success_response(
            serializer.data,
            message='Device pricing updated',
        )


class AdminDeviceAllocationsListView(APIView):
    """GET /api/admin/device-allocations/ — live costs from current pricing × current qty."""

    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def get(self, request):
        # Fresh pricing on every request — costs are never read from BillingAdjustmentLog
        # or any cached cost column (only quantities are stored on BranchDeviceAllocation).
        pricing = SuperadminPricingConfig.get_solo()
        restaurants = (
            Restaurant.objects.all()
            .prefetch_related('branches__device_allocations')
            .order_by('name')
        )
        rows = []
        for restaurant in restaurants:
            branch_rows = []
            branches = list(restaurant.branches.order_by('-is_primary', 'name'))
            restaurant_monthly = compute_restaurant_monthly_device_cost(branches, pricing)
            for branch in branches:
                summary = serialize_branch_device_summary(branch, pricing)
                branch_rows.append(
                    {
                        'branch_id': branch.id,
                        'branch_name': branch.name,
                        'branch_code': branch.branch_code,
                        'is_primary': branch.is_primary,
                        'is_active': branch.is_active,
                        **summary,
                    }
                )
            rows.append(
                {
                    'restaurant_id': restaurant.id,
                    'restaurant_name': restaurant.name,
                    'number_of_outlets': restaurant.number_of_outlets,
                    'branch_count': len(branch_rows),
                    'monthly_cost_total': float(restaurant_monthly),
                    'branches': branch_rows,
                }
            )
        return success_list_response(rows)
