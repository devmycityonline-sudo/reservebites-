import os

from django.conf import settings
from django.core.files.storage import default_storage
from django.db import transaction
from django.utils.text import slugify
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from menu.models import MenuItem
from rb.models import Branch, RestaurantStaff
from rb.restaurant_permissions import (
    IsOwnerOfRestaurant,
    IsRestaurantOwner,
    get_owner_branch_or_404,
    get_owner_restaurant_or_404,
)
from rb.saas_billing_guards import RequiresRestaurantSaasWrite
from rb.restaurant_serializers import (
    OwnerBranchSerializer,
    OwnerBranchWriteSerializer,
    OwnerRestaurantDetailSerializer,
    OwnerRestaurantListSerializer,
    OwnerRestaurantUpdateSerializer,
    RestaurantSettingsSerializer,
)
from rb.utils import error_response, success_list_response, success_response, validation_error_response


def generate_branch_code(name, restaurant_id):
    base = slugify(name) or 'branch'
    code = f'{base}-{restaurant_id}'
    counter = 1
    while Branch.objects.filter(branch_code=code).exists():
        code = f'{base}-{restaurant_id}-{counter}'
        counter += 1
    return code


class OwnerRestaurantListView(APIView):
    permission_classes = [IsAuthenticated, IsRestaurantOwner]

    def get(self, request):
        restaurants = (
            request.user.owned_restaurants.all()
            .prefetch_related('branches')
            .order_by('name')
        )
        serializer = OwnerRestaurantListSerializer(restaurants, many=True)
        return success_list_response(serializer.data)


class OwnerRestaurantDetailView(APIView):
    permission_classes = [IsAuthenticated, IsRestaurantOwner, RequiresRestaurantSaasWrite]

    def get(self, request, pk):
        restaurant = get_owner_restaurant_or_404(request.user, pk)
        serializer = OwnerRestaurantDetailSerializer(restaurant)
        return success_response(serializer.data)

    def patch(self, request, pk):
        restaurant = get_owner_restaurant_or_404(request.user, pk)
        serializer = OwnerRestaurantUpdateSerializer(
            restaurant,
            data=request.data,
            partial=True,
        )
        if not serializer.is_valid():
            return error_response(serializer.errors, status.HTTP_400_BAD_REQUEST)
        restaurant = serializer.save()
        return success_response(
            OwnerRestaurantDetailSerializer(restaurant).data,
            message='Restaurant updated successfully',
        )


class RestaurantSettingsView(APIView):
    permission_classes = [IsAuthenticated, IsOwnerOfRestaurant, RequiresRestaurantSaasWrite]

    def get(self, request, restaurant_id):
        restaurant = get_owner_restaurant_or_404(request.user, restaurant_id)
        serializer = RestaurantSettingsSerializer(restaurant)
        return success_response(serializer.data, message='Settings fetched successfully')

    def patch(self, request, restaurant_id):
        restaurant = get_owner_restaurant_or_404(request.user, restaurant_id)
        serializer = RestaurantSettingsSerializer(
            restaurant,
            data=request.data,
            partial=True,
        )
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        restaurant = serializer.save()
        return success_response(
            RestaurantSettingsSerializer(restaurant).data,
            message='Settings saved successfully',
        )


class RestaurantSettingsImageUploadView(APIView):
    permission_classes = [IsAuthenticated, IsOwnerOfRestaurant, RequiresRestaurantSaasWrite]

    def post(self, request, restaurant_id):
        restaurant = get_owner_restaurant_or_404(request.user, restaurant_id)
        image = request.FILES.get('image')
        if not image:
            return error_response('Image file is required.', status.HTTP_400_BAD_REQUEST)
        if not (image.content_type or '').startswith('image/'):
            return error_response('File must be an image.', status.HTTP_400_BAD_REQUEST)

        ext = os.path.splitext(image.name)[1].lower() or '.jpg'
        if ext not in {'.jpg', '.jpeg', '.png', '.webp', '.gif'}:
            ext = '.jpg'
        safe_name = slugify(os.path.splitext(image.name)[0]) or 'logo'
        slug = restaurant.slug or f'restaurant-{restaurant.id}'
        path = default_storage.save(
            f'restaurants/{restaurant.id}_{slug}/logo/{safe_name}{ext}',
            image,
        )
        from rb.media_url_utils import build_media_absolute_url, save_media_storage_path

        relative_url = save_media_storage_path(path)
        restaurant.logo = relative_url
        restaurant.save(update_fields=['logo'])
        url = build_media_absolute_url(request, relative_url)
        return success_response({'url': url}, message='Image uploaded successfully')


class OwnerRestaurantImageUploadView(APIView):
    """POST /api/restaurants/my/<pk>/upload-image/ — kind=logo|banner"""

    permission_classes = [IsAuthenticated, IsRestaurantOwner, RequiresRestaurantSaasWrite]

    def post(self, request, pk):
        restaurant = get_owner_restaurant_or_404(request.user, pk)
        image = request.FILES.get('image')
        if not image:
            return error_response('Image file is required.', status.HTTP_400_BAD_REQUEST)
        if not (image.content_type or '').startswith('image/'):
            return error_response('File must be an image.', status.HTTP_400_BAD_REQUEST)

        kind = (request.data.get('kind') or request.query_params.get('kind') or 'logo').strip().lower()
        if kind not in ('logo', 'banner'):
            return error_response('kind must be logo or banner.', status.HTTP_400_BAD_REQUEST)

        ext = os.path.splitext(image.name)[1].lower() or '.jpg'
        if ext not in {'.jpg', '.jpeg', '.png', '.webp', '.gif'}:
            ext = '.jpg'
        safe_name = slugify(os.path.splitext(image.name)[0]) or kind
        slug = restaurant.slug or f'restaurant-{restaurant.id}'
        path = default_storage.save(
            f'restaurants/{restaurant.id}_{slug}/{kind}/{safe_name}{ext}',
            image,
        )
        from rb.media_url_utils import build_media_absolute_url, save_media_storage_path

        relative_url = save_media_storage_path(path)
        if kind == 'banner':
            restaurant.banner = relative_url
            restaurant.save(update_fields=['banner'])
        else:
            restaurant.logo = relative_url
            restaurant.save(update_fields=['logo'])
        url = build_media_absolute_url(request, relative_url)
        return success_response({'url': url, 'kind': kind}, message='Image uploaded successfully')


class OwnerRestaurantStatsView(APIView):
    permission_classes = [IsAuthenticated, IsRestaurantOwner]

    def get(self, request, pk):
        restaurant = get_owner_restaurant_or_404(request.user, pk)
        branch_count = restaurant.branches.count()
        staff_count = RestaurantStaff.objects.filter(
            restaurant=restaurant,
            is_active=True,
        ).count()
        menu_item_count = MenuItem.objects.filter(branch__restaurant=restaurant).count()
        return success_response(
            {
                'branch_count': branch_count,
                'staff_count': staff_count,
                'menu_item_count': menu_item_count,
            }
        )


class OwnerBranchListCreateView(APIView):
    permission_classes = [IsAuthenticated, IsRestaurantOwner, RequiresRestaurantSaasWrite]

    def get(self, request, restaurant_id):
        restaurant = get_owner_restaurant_or_404(request.user, restaurant_id)
        branches = restaurant.branches.order_by('-is_primary', 'name')
        serializer = OwnerBranchSerializer(branches, many=True)
        return success_list_response(serializer.data)

    @transaction.atomic
    def post(self, request, restaurant_id):
        restaurant = get_owner_restaurant_or_404(request.user, restaurant_id)
        serializer = OwnerBranchWriteSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(serializer.errors, status.HTTP_400_BAD_REQUEST)

        device_qty = {
            'kiosk_qty': serializer.validated_data.pop('kiosk_qty', 1),
            'pos_qty': serializer.validated_data.pop('pos_qty', 1),
            'kds_qty': serializer.validated_data.pop('kds_qty', 1),
        }

        is_first = not restaurant.branches.exists()
        is_warehouse = serializer.validated_data.get('is_warehouse', False)
        branch_code = generate_branch_code(serializer.validated_data['name'], restaurant.id)
        branch = serializer.save(
            restaurant=restaurant,
            branch_code=branch_code,
            is_primary=is_first and not is_warehouse,
        )
        from rb.device_provisioning_services import provision_new_branch

        provision_new_branch(branch, log_adjustments=True, **device_qty)
        return success_response(
            OwnerBranchSerializer(branch).data,
            message='Branch created successfully',
            status=status.HTTP_201_CREATED,
        )


class OwnerBranchDetailView(APIView):
    permission_classes = [IsAuthenticated, IsRestaurantOwner, RequiresRestaurantSaasWrite]

    def get(self, request, restaurant_id, pk):
        branch = get_owner_branch_or_404(request.user, restaurant_id, pk)
        return success_response(OwnerBranchSerializer(branch).data)

    def patch(self, request, restaurant_id, pk):
        branch = get_owner_branch_or_404(request.user, restaurant_id, pk)
        serializer = OwnerBranchWriteSerializer(branch, data=request.data, partial=True)
        if not serializer.is_valid():
            return error_response(serializer.errors, status.HTTP_400_BAD_REQUEST)

        device_qty = {}
        for key in ('kiosk_qty', 'pos_qty', 'kds_qty'):
            if key in serializer.validated_data:
                device_qty[key] = serializer.validated_data.pop(key)

        branch = serializer.save()
        if device_qty:
            from rb.device_provisioning_services import get_branch_device_quantities, sync_branch_device_allocations
            from rb.saas_device_entitlements import DeviceQuantityTooLowError, sync_branch_device_addon_quantities

            current = get_branch_device_quantities(branch)
            kiosk_qty = device_qty.get('kiosk_qty', current['kiosk'])
            pos_qty = device_qty.get('pos_qty', current['pos'])
            kds_qty = device_qty.get('kds_qty', current['kds'])
            # Reject below in-use floors before mutating legacy allocations.
            try:
                sync_branch_device_addon_quantities(
                    branch,
                    kiosk_qty=kiosk_qty,
                    pos_qty=pos_qty,
                    kds_qty=kds_qty,
                )
            except DeviceQuantityTooLowError as exc:
                return error_response(exc.message, status.HTTP_400_BAD_REQUEST)
            sync_branch_device_allocations(
                branch,
                kiosk_qty=kiosk_qty,
                pos_qty=pos_qty,
                kds_qty=kds_qty,
                log_adjustments=True,
            )
        return success_response(
            OwnerBranchSerializer(branch).data,
            message='Branch updated successfully',
        )

    def delete(self, request, restaurant_id, pk):
        branch = get_owner_branch_or_404(request.user, restaurant_id, pk)
        if branch.is_primary:
            return error_response('Cannot delete primary branch', status.HTTP_400_BAD_REQUEST)
        branch.delete()
        return success_response(None, message='Branch deleted successfully')


class OwnerBranchSetPrimaryView(APIView):
    permission_classes = [IsAuthenticated, IsRestaurantOwner, RequiresRestaurantSaasWrite]

    @transaction.atomic
    def post(self, request, restaurant_id, pk):
        restaurant = get_owner_restaurant_or_404(request.user, restaurant_id)
        branch = get_owner_branch_or_404(request.user, restaurant_id, pk)
        if branch.is_warehouse:
            return error_response('A warehouse branch cannot be set as primary.', status.HTTP_400_BAD_REQUEST)
        restaurant.branches.update(is_primary=False)
        branch.is_primary = True
        branch.save(update_fields=['is_primary'])
        return success_response(
            OwnerBranchSerializer(branch).data,
            message='Primary branch updated',
        )


class OwnerBranchToggleActiveView(APIView):
    permission_classes = [IsAuthenticated, IsRestaurantOwner, RequiresRestaurantSaasWrite]

    def post(self, request, restaurant_id, pk):
        branch = get_owner_branch_or_404(request.user, restaurant_id, pk)
        branch.is_active = not branch.is_active
        branch.save(update_fields=['is_active'])
        return success_response(
            OwnerBranchSerializer(branch).data,
            message='Branch status updated',
        )
