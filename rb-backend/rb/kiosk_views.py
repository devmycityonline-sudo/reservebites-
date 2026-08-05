from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.views import APIView

from rb.kiosk_auth import IsKioskDevice, KioskJWTAuthentication
from rb.media_url_utils import build_media_absolute_url
from rb.kiosk_payments import get_branch_upi_vpa
from rb.kiosk_serializers import (
    KioskActivateSerializer,
    KioskOrderCreateSerializer,
    KioskOrderResponseSerializer,
    KioskVerifyPinSerializer,
    OwnerKioskCreateSerializer,
    OwnerKioskSerializer,
    OwnerKioskUpdateSerializer,
)
from rb.models import Kiosk
from rb.restaurant_permissions import IsRestaurantOwner, get_owner_branch_or_404
from rb.utils import error_response, success_list_response, success_response, validation_error_response


class OwnerKioskListCreateView(APIView):
    permission_classes = [IsRestaurantOwner]

    def get(self, request, restaurant_id, branch_id):
        get_owner_branch_or_404(request.user, restaurant_id, branch_id)
        kiosks = (
            Kiosk.objects.filter(branch_id=branch_id)
            .select_related('branch', 'branch__restaurant')
            .order_by('name')
        )
        return success_list_response(OwnerKioskSerializer(kiosks, many=True).data)

    def post(self, request, restaurant_id, branch_id):
        branch = get_owner_branch_or_404(request.user, restaurant_id, branch_id)
        from django.db import transaction

        from rb.branch_querysets import validate_branch_allows_orders
        from rb.models import Branch
        from rb.saas_device_entitlements import check_can_add_active_kiosk

        try:
            validate_branch_allows_orders(branch, field='branch_id')
        except serializers.ValidationError as exc:
            return validation_error_response(exc.detail)
        serializer = OwnerKioskCreateSerializer(
            data=request.data,
            context={'branch': branch, 'request': request},
        )
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        with transaction.atomic():
            # Serialize capacity check + create so two concurrent creates cannot both
            # pass when only one kiosk seat remains.
            Branch.objects.select_for_update().get(pk=branch.pk)
            ok, message = check_can_add_active_kiosk(branch)
            if not ok:
                return error_response(message, status.HTTP_403_FORBIDDEN)
            kiosk = serializer.save()
        return success_response(
            OwnerKioskSerializer(kiosk).data,
            message='Kiosk created successfully',
            status=status.HTTP_201_CREATED,
        )


class OwnerKioskDetailView(APIView):
    permission_classes = [IsRestaurantOwner]

    def get_object(self, request, restaurant_id, branch_id, pk):
        get_owner_branch_or_404(request.user, restaurant_id, branch_id)
        return Kiosk.objects.select_related('branch', 'branch__restaurant').get(
            id=pk,
            branch_id=branch_id,
        )

    def get(self, request, restaurant_id, branch_id, pk):
        try:
            kiosk = self.get_object(request, restaurant_id, branch_id, pk)
        except Kiosk.DoesNotExist:
            return error_response('Kiosk not found.', status.HTTP_404_NOT_FOUND)
        return success_response(OwnerKioskSerializer(kiosk).data)

    def patch(self, request, restaurant_id, branch_id, pk):
        try:
            kiosk = self.get_object(request, restaurant_id, branch_id, pk)
        except Kiosk.DoesNotExist:
            return error_response('Kiosk not found.', status.HTTP_404_NOT_FOUND)
        serializer = OwnerKioskUpdateSerializer(kiosk, data=request.data, partial=True)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        kiosk = serializer.save()
        return success_response(
            OwnerKioskSerializer(kiosk).data,
            message='Kiosk updated successfully',
        )


class KioskActivateView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        serializer = KioskActivateSerializer(data=request.data, context={'request': request})
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        try:
            data = serializer.save()
        except ValidationError as exc:
            return validation_error_response(exc.detail)
        return success_response(data, message='Kiosk activated successfully')


class KioskVerifyPinView(APIView):
    """
    Confirm the device PIN before manual logout.
    Uses the same credential lookup as activate; requires an active kiosk JWT.
    """

    authentication_classes = [KioskJWTAuthentication]
    permission_classes = [IsKioskDevice]

    def post(self, request):
        serializer = KioskVerifyPinSerializer(
            data=request.data,
            context={'kiosk': request.auth},
        )
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        try:
            data = serializer.save()
        except ValidationError as exc:
            return validation_error_response(exc.detail)
        return success_response(data, message='PIN verified')


class KioskHeartbeatView(APIView):
    authentication_classes = [KioskJWTAuthentication]
    permission_classes = [IsKioskDevice]

    def post(self, request):
        kiosk = request.auth
        kiosk.last_sync = timezone.now()
        kiosk.save(update_fields=['last_sync'])
        return success_response({'last_sync': kiosk.last_sync.isoformat()})


class KioskContextView(APIView):
    authentication_classes = [KioskJWTAuthentication]
    permission_classes = [IsKioskDevice]

    def get(self, request):
        kiosk = request.auth
        branch = kiosk.branch
        restaurant = branch.restaurant
        return success_response(
            {
                'kiosk': {
                    'id': str(kiosk.id),
                    'name': kiosk.name,
                    'status': kiosk.status,
                },
                'branch': {
                    'id': branch.id,
                    'name': branch.name,
                    'branch_code': branch.branch_code,
                    'city': branch.city,
                    'kiosk_upi_vpa': branch.kiosk_upi_vpa or '',
                },
                'restaurant': {
                    'id': restaurant.id,
                    'name': restaurant.name,
                    'slug': restaurant.slug,
                    'logo': build_media_absolute_url(request, restaurant.logo) if restaurant.logo else '',
                    'banner': build_media_absolute_url(request, restaurant.banner) if restaurant.banner else '',
                },
                'payment': {
                    'upi_vpa': get_branch_upi_vpa(kiosk),
                    'merchant_name': restaurant.name,
                    'digital_payments_enabled': True,
                },
            }
        )


class KioskMenuView(APIView):
    authentication_classes = [KioskJWTAuthentication]
    permission_classes = [IsKioskDevice]

    def get(self, request):
        from rb.customer_serializers import (
            PublicMenuCategorySerializer,
            get_public_menu_categories_for_branch,
        )

        kiosk = request.auth
        branch = kiosk.branch
        categories = get_public_menu_categories_for_branch(branch)
        serializer = PublicMenuCategorySerializer(categories, many=True)
        return success_list_response(serializer.data)


class KioskOrderCreateView(APIView):
    authentication_classes = [KioskJWTAuthentication]
    permission_classes = [IsKioskDevice]

    def post(self, request):
        serializer = KioskOrderCreateSerializer(
            data=request.data,
            context={'kiosk': request.auth},
        )
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        order = serializer.save()
        return success_response(
            KioskOrderResponseSerializer(order).data,
            message='Order placed successfully',
            status=status.HTTP_201_CREATED,
        )
