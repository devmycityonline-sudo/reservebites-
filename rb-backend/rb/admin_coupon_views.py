from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from rb.admin_permissions import HasAdminPermission
from rb.admin_scope import coupons_queryset_for_admin
from rb.platform_models import PlatformCoupon
from rb.platform_serializers import PlatformCouponSerializer


class AdminCouponListCreateView(APIView):
    permission_classes = [HasAdminPermission('marketing.manage')]

    def get(self, request):
        coupons = coupons_queryset_for_admin(request.user)
        restaurant_id = request.query_params.get('restaurant_id')
        if restaurant_id:
            coupons = coupons.filter(restaurant_id=restaurant_id)
        status_filter = request.query_params.get('status')
        if status_filter and status_filter != 'all':
            if status_filter == 'active':
                coupons = [row for row in coupons if row.display_status == 'active']
            elif status_filter == 'inactive':
                coupons = [row for row in coupons if row.display_status in ('inactive', 'expired', 'exhausted')]
            else:
                coupons = [row for row in coupons if row.display_status == status_filter]
        serializer = PlatformCouponSerializer(coupons, many=True)
        return Response({'results': serializer.data})

    def post(self, request):
        serializer = PlatformCouponSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        coupon = serializer.save()
        return Response(PlatformCouponSerializer(coupon).data, status=status.HTTP_201_CREATED)


class AdminCouponDetailView(APIView):
    permission_classes = [HasAdminPermission('marketing.manage')]

    def patch(self, request, pk):
        coupon = coupons_queryset_for_admin(request.user).filter(pk=pk).first()
        if not coupon:
            return Response({'detail': 'Coupon not found.'}, status=status.HTTP_404_NOT_FOUND)
        serializer = PlatformCouponSerializer(coupon, data=request.data, partial=True)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        coupon = serializer.save()
        return Response(PlatformCouponSerializer(coupon).data)

    def delete(self, request, pk):
        coupon = coupons_queryset_for_admin(request.user).filter(pk=pk).first()
        if not coupon:
            return Response({'detail': 'Coupon not found.'}, status=status.HTTP_404_NOT_FOUND)
        coupon.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
