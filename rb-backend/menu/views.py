import os

from django.conf import settings
from django.core.files.storage import default_storage

from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils.text import slugify
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from menu.banned_words import contains_banned_word
from menu.models import AddOnGroup, AddOnOption, MenuCategory, MenuItem, MenuItemVariant
from menu.sellability import reconcile_standard_item_sellability
from menu.platform_category_utils import (
    ensure_default_platform_categories_for_branch,
    get_or_create_platform_menu_category,
)
from menu.permissions import (
    IsRestaurantOwner,
    IsRestaurantOwnerOrStaffMenuManage,
    IsRestaurantOwnerOrStaffMenuRead,
    IsRestaurantOwnerOrStaffMenuToggle,
    IsSuperAdmin,
    staff_has_menu_branch_access,
)
from menu.serializers import (
    AddOnGroupSerializer,
    AddOnGroupWriteSerializer,
    AddOnOptionSerializer,
    AdminMenuCategoryModerationSerializer,
    MenuCategorySerializer,
    MenuCategoryWriteSerializer,
    MenuItemSerializer,
    MenuItemVariantSerializer,
    MenuItemWriteSerializer,
)
from rb.models import Branch
from rb.utils import error_response, success_list_response, success_response


def get_owner_branch(user, branch_id):
    return get_branch_for_menu_user(user, branch_id)


def get_branch_for_menu_user(user, branch_id):
    branch = get_object_or_404(Branch.objects.select_related('restaurant'), pk=branch_id)
    if staff_has_menu_branch_access(user, branch_id):
        return branch
    from rest_framework.exceptions import PermissionDenied

    raise PermissionDenied('You do not have permission to access this branch menu.')


def owner_category_queryset(branch):
    return MenuCategory.objects.filter(
        branch=branch,
        is_disabled_by_admin=False,
    ).filter(Q(food_category__isnull=True) | Q(food_category__is_disabled=False))


def get_owner_category(user, branch_id, category_id):
    branch = get_owner_branch(user, branch_id)
    return get_object_or_404(owner_category_queryset(branch), pk=category_id)


def get_category_by_id(category_id):
    return get_object_or_404(
        MenuCategory.objects.select_related('branch__restaurant'),
        pk=category_id,
    )


def validate_category_name(name):
    if name and contains_banned_word(name):
        return error_response('Category name contains inappropriate content', status.HTTP_400_BAD_REQUEST)
    return None


def validate_category_usable(category):
    if category.is_disabled_by_admin:
        return error_response('This category has been disabled by an administrator.', status.HTTP_400_BAD_REQUEST)
    if category.food_category_id and category.food_category.is_disabled:
        return error_response('This platform category has been disabled.', status.HTTP_400_BAD_REQUEST)
    return None


def is_platform_category(category):
    return category.food_category_id is not None


def platform_category_guard(category):
    if is_platform_category(category):
        return error_response(
            'Platform categories cannot be edited or deleted. Toggle active/inactive only.',
            status.HTTP_400_BAD_REQUEST,
        )
    return None


def get_owner_item(user, branch_id, item_id):
    branch = get_owner_branch(user, branch_id)
    return get_object_or_404(
        MenuItem.objects.prefetch_related(
            'variants',
            'addon_groups__options',
            'combo_components__component_item',
            'combo_components__variant',
        ),
        pk=item_id,
        branch=branch,
    )


def get_owner_item_by_id(user, item_id):
    item = get_object_or_404(
        MenuItem.objects.select_related('branch__restaurant'),
        pk=item_id,
    )
    get_branch_for_menu_user(user, item.branch_id)
    return get_object_or_404(
        MenuItem.objects.select_related('branch__restaurant'),
        pk=item_id,
        branch__restaurant_id=item.branch.restaurant_id,
    )


def get_owner_addon_group(user, item_id, group_id):
    item = get_owner_item_by_id(user, item_id)
    return get_object_or_404(AddOnGroup.objects.prefetch_related('options'), pk=group_id, item=item)


def get_owner_addon_group_by_id(user, group_id):
    group = get_object_or_404(
        AddOnGroup.objects.select_related('item__branch__restaurant'),
        pk=group_id,
    )
    get_branch_for_menu_user(user, group.item.branch_id)
    return group


class MenuCategoryListCreateView(APIView):
    def get_permissions(self):
        if self.request.method == 'GET':
            return [IsAuthenticated(), IsRestaurantOwnerOrStaffMenuRead()]
        return [IsAuthenticated(), IsRestaurantOwnerOrStaffMenuManage()]

    def get(self, request, branch_id):
        branch = get_branch_for_menu_user(request.user, branch_id)
        ensure_default_platform_categories_for_branch(branch)
        categories = (
            owner_category_queryset(branch)
            .prefetch_related('items__variants', 'items__addon_groups__options')
            .order_by('sort_order', 'name')
        )
        serializer = MenuCategorySerializer(categories, many=True)
        return success_list_response(serializer.data)

    def post(self, request, branch_id):
        branch = get_owner_branch(request.user, branch_id)
        if request.data.get('food_category_id'):
            return error_response(
                'Use the platform category toggle for admin-managed categories.',
                status.HTTP_400_BAD_REQUEST,
            )
        banned_error = validate_category_name(request.data.get('name', ''))
        if banned_error:
            return banned_error
        serializer = MenuCategoryWriteSerializer(data=request.data, context={'branch': branch})
        if not serializer.is_valid():
            return error_response(serializer.errors, status.HTTP_400_BAD_REQUEST)
        category = serializer.save(branch=branch, food_category=None)
        return success_response(
            MenuCategorySerializer(category).data,
            message='Created successfully',
            status=status.HTTP_201_CREATED,
        )


class MenuCategoryToggleView(APIView):
    permission_classes = [IsAuthenticated, IsRestaurantOwnerOrStaffMenuManage]

    def post(self, request, branch_id):
        from rb.models import FoodCategory

        branch = get_owner_branch(request.user, branch_id)
        food_category_id = request.data.get('food_category_id')
        if not food_category_id:
            return error_response('food_category_id is required.', status.HTTP_400_BAD_REQUEST)

        enabled = request.data.get('enabled', True)
        if isinstance(enabled, str):
            enabled = enabled.lower() in ('1', 'true', 'yes')

        food_category = get_object_or_404(FoodCategory, pk=food_category_id)

        if food_category.is_disabled:
            return error_response(
                'This platform category has been disabled.',
                status.HTTP_400_BAD_REQUEST,
            )
        menu_category, _created = get_or_create_platform_menu_category(
            branch=branch,
            food_category=food_category,
            is_active=bool(enabled),
        )

        return success_response(
            MenuCategorySerializer(menu_category).data,
            message='Category updated successfully',
        )


class MenuCategoryDetailView(APIView):
    permission_classes = [IsAuthenticated, IsRestaurantOwnerOrStaffMenuManage]

    def get(self, request, branch_id, pk):
        category = get_owner_category(request.user, branch_id, pk)
        serializer = MenuCategorySerializer(category)
        return success_response(serializer.data)

    def put(self, request, branch_id, pk):
        category = get_owner_category(request.user, branch_id, pk)
        blocked = platform_category_guard(category)
        if blocked:
            return blocked
        banned_error = validate_category_name(request.data.get('name', ''))
        if banned_error:
            return banned_error
        serializer = MenuCategoryWriteSerializer(
            category, data=request.data, context={'branch': category.branch}
        )
        if not serializer.is_valid():
            return error_response(serializer.errors, status.HTTP_400_BAD_REQUEST)
        category = serializer.save()
        return success_response(
            MenuCategorySerializer(category).data,
            message='Updated successfully',
        )

    def patch(self, request, branch_id, pk):
        category = get_owner_category(request.user, branch_id, pk)
        blocked = platform_category_guard(category)
        if blocked:
            return blocked
        name = request.data.get('name', '')
        if name:
            banned_error = validate_category_name(name)
            if banned_error:
                return banned_error
        serializer = MenuCategoryWriteSerializer(
            category, data=request.data, partial=True, context={'branch': category.branch}
        )
        if not serializer.is_valid():
            return error_response(serializer.errors, status.HTTP_400_BAD_REQUEST)
        category = serializer.save()
        return success_response(
            MenuCategorySerializer(category).data,
            message='Updated successfully',
        )

    def delete(self, request, branch_id, pk):
        category = get_owner_category(request.user, branch_id, pk)
        blocked = platform_category_guard(category)
        if blocked:
            return blocked
        category.delete()
        return success_response(None, message='Deleted successfully')


class MenuCategoryDisableView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def post(self, request, branch_id, pk):
        category = get_category_by_id(pk)
        if category.branch_id != branch_id:
            return error_response('Category not found for this branch.', status.HTTP_404_NOT_FOUND)
        reason = (request.data.get('reason') or '').strip()
        category.is_disabled_by_admin = True
        category.disabled_reason = reason
        category.save(update_fields=['is_disabled_by_admin', 'disabled_reason', 'updated_at'])
        return success_response(None, message=f"Category '{category.name}' disabled")


class MenuCategoryEnableView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def post(self, request, branch_id, pk):
        category = get_category_by_id(pk)
        if category.branch_id != branch_id:
            return error_response('Category not found for this branch.', status.HTTP_404_NOT_FOUND)
        category.is_disabled_by_admin = False
        category.disabled_reason = ''
        category.save(update_fields=['is_disabled_by_admin', 'disabled_reason', 'updated_at'])
        return success_response(None, message=f"Category '{category.name}' enabled")


class MenuCategoryAdminUnlinkView(APIView):
    """Super-admin: remove a branch MenuCategory row (unblocks platform FoodCategory delete)."""

    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def delete(self, request, branch_id, pk):
        category = get_category_by_id(pk)
        if category.branch_id != branch_id:
            return error_response('Category not found for this branch.', status.HTTP_404_NOT_FOUND)

        active_item_count = MenuItem.objects.filter(category=category, is_active=True).count()
        if active_item_count > 0:
            return error_response(
                (
                    f'This branch category still has {active_item_count} active menu item'
                    f'{"s" if active_item_count != 1 else ""}. '
                    'Move or delete those items in the owner menu before unlinking.'
                ),
                status.HTTP_400_BAD_REQUEST,
            )

        category_name = category.name
        category.delete()
        return success_response(
            None,
            message=f"Unlinked '{category_name}' from branch menu.",
        )


class MenuCategoryAllListView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def get(self, request):
        categories = (
            MenuCategory.objects.select_related('branch__restaurant')
            .prefetch_related('items')
            .order_by('-is_disabled_by_admin', '-created_at')
        )
        if request.query_params.get('flagged') == 'true':
            categories = categories.filter(is_disabled_by_admin=True)
        if branch_id := request.query_params.get('branch_id'):
            categories = categories.filter(branch_id=branch_id)
        if restaurant_id := request.query_params.get('restaurant_id'):
            categories = categories.filter(branch__restaurant_id=restaurant_id)
        if search := request.query_params.get('search', '').strip():
            categories = categories.filter(
                Q(name__icontains=search)
                | Q(branch__name__icontains=search)
                | Q(branch__restaurant__name__icontains=search)
            )
        serializer = AdminMenuCategoryModerationSerializer(categories, many=True)
        return success_list_response(serializer.data)


class MenuCategoryReorderView(APIView):
    permission_classes = [IsAuthenticated, IsRestaurantOwnerOrStaffMenuManage]

    def post(self, request, branch_id):
        branch = get_owner_branch(request.user, branch_id)
        payload = request.data
        if not isinstance(payload, list):
            return error_response('Expected a list of {id, sort_order} objects.', status.HTTP_400_BAD_REQUEST)

        category_ids = [entry.get('id') for entry in payload if isinstance(entry, dict)]
        categories = {
            c.id: c
            for c in owner_category_queryset(branch).filter(id__in=category_ids)
        }

        updated = []
        for entry in payload:
            if not isinstance(entry, dict):
                continue
            category = categories.get(entry.get('id'))
            if not category:
                continue
            sort_order = entry.get('sort_order')
            if sort_order is None:
                continue
            category.sort_order = sort_order
            category.save(update_fields=['sort_order', 'updated_at'])
            updated.append(category.id)

        return success_response(
            {'updated_ids': updated},
            message='Reordered successfully',
        )


class MenuBranchImportView(APIView):
    permission_classes = [IsAuthenticated, IsRestaurantOwnerOrStaffMenuManage]

    @staticmethod
    def _to_bool(value, default=False):
        if value is None:
            return default
        if isinstance(value, bool):
            return value
        return str(value).strip().lower() in ('1', 'true', 'yes', 'on')

    def post(self, request, branch_id):
        from menu.models import MenuCategory, MenuItem

        target_branch = get_owner_branch(request.user, branch_id)
        source_branch_id = request.data.get('source_branch_id')
        if not source_branch_id:
            return error_response('source_branch_id is required.', status.HTTP_400_BAD_REQUEST)

        try:
            source_branch_id = int(source_branch_id)
        except (TypeError, ValueError):
            return error_response('source_branch_id must be an integer.', status.HTTP_400_BAD_REQUEST)

        if source_branch_id == target_branch.id:
            return error_response('Source and target branch cannot be the same.', status.HTTP_400_BAD_REQUEST)

        source_branch = get_owner_branch(request.user, source_branch_id)
        if source_branch.restaurant_id != target_branch.restaurant_id:
            return error_response('Source branch must belong to the same restaurant.', status.HTTP_400_BAD_REQUEST)

        overwrite = self._to_bool(request.data.get('overwrite'), default=False)

        source_categories = (
            MenuCategory.objects.filter(branch_id=source_branch.id)
            .prefetch_related('items__variants', 'items__addon_groups__options')
            .order_by('sort_order', 'id')
        )

        created_items = 0
        updated_items = 0
        with transaction.atomic():
            if overwrite:
                MenuCategory.objects.filter(branch_id=target_branch.id).delete()

            category_map: dict[int, MenuCategory] = {}
            for source_category in source_categories:
                if source_category.food_category_id:
                    target_category, _ = get_or_create_platform_menu_category(
                        branch=target_branch,
                        food_category=source_category.food_category,
                        is_active=source_category.is_active,
                    )
                    target_category.description = source_category.description
                    target_category.image = source_category.image
                    target_category.sort_order = source_category.sort_order
                    target_category.is_active = source_category.is_active
                    target_category.save(
                        update_fields=['description', 'image', 'sort_order', 'is_active', 'updated_at']
                    )
                else:
                    target_category = MenuCategory.objects.filter(
                        branch_id=target_branch.id,
                        food_category__isnull=True,
                        name__iexact=source_category.name,
                    ).first()
                    if not target_category:
                        target_category = MenuCategory.objects.create(
                            branch=target_branch,
                            name=source_category.name,
                            description=source_category.description,
                            image=source_category.image,
                            sort_order=source_category.sort_order,
                            is_active=source_category.is_active,
                        )
                    else:
                        target_category.name = source_category.name
                        target_category.description = source_category.description
                        target_category.image = source_category.image
                        target_category.sort_order = source_category.sort_order
                        target_category.is_active = source_category.is_active
                        target_category.save()

                category_map[source_category.id] = target_category

            for source_category in source_categories:
                target_category = category_map[source_category.id]
                for source_item in source_category.items.all().order_by('sort_order', 'id'):
                    target_item = MenuItem.objects.filter(
                        branch_id=target_branch.id,
                        category_id=target_category.id,
                        name__iexact=source_item.name,
                    ).first()
                    if not target_item:
                        target_item = MenuItem(branch=target_branch, category=target_category)
                        created_items += 1
                    else:
                        updated_items += 1

                    target_item.name = source_item.name
                    target_item.description = source_item.description
                    target_item.image = source_item.image
                    target_item.food_type = source_item.food_type
                    target_item.base_price = source_item.base_price
                    target_item.discount_percent = source_item.discount_percent
                    target_item.is_available = source_item.is_available
                    target_item.is_featured = source_item.is_featured
                    target_item.is_active = source_item.is_active
                    target_item.sort_order = source_item.sort_order
                    target_item.prep_time_minutes = source_item.prep_time_minutes
                    target_item.calories = source_item.calories
                    target_item.tags = source_item.tags

                    # Same tax assignment contract as MenuItemWriteSerializer / CSV import.
                    from menu.tax_assignment import resolve_default_tax_category_id

                    if source_item.tax_category_id:
                        target_item.tax_category_id = source_item.tax_category_id
                        target_item.tax_category_locked = bool(source_item.tax_category_locked)
                    else:
                        tax_category_id = resolve_default_tax_category_id(target_category)
                        if tax_category_id is None:
                            return error_response(
                                (
                                    f'Cannot import "{source_item.name}": no tax category on the '
                                    'source item and no platform food tax default exists.'
                                ),
                                status.HTTP_400_BAD_REQUEST,
                            )
                        target_item.tax_category_id = tax_category_id
                        target_item.tax_category_locked = True

                    target_item.save()

                    target_item.variants.all().delete()
                    target_item.addon_groups.all().delete()

                    for source_variant in source_item.variants.all().order_by('sort_order', 'id'):
                        source_variant.pk = None
                        source_variant.item = target_item
                        source_variant.save()

                    for source_group in source_item.addon_groups.all().order_by('sort_order', 'id'):
                        source_options = list(source_group.options.all().order_by('sort_order', 'id'))
                        source_group.pk = None
                        source_group.item = target_item
                        source_group.save()
                        for source_option in source_options:
                            source_option.pk = None
                            source_option.group = source_group
                            source_option.save()

        return success_response(
            {
                'source_branch_id': source_branch.id,
                'target_branch_id': target_branch.id,
                'created_items': created_items,
                'updated_items': updated_items,
                'overwrite': overwrite,
            },
            message='Menu imported successfully',
        )


class MenuItemImageUploadView(APIView):
    permission_classes = [IsAuthenticated, IsRestaurantOwnerOrStaffMenuManage]

    def post(self, request, branch_id):
        branch = get_owner_branch(request.user, branch_id)
        image = request.FILES.get('image')
        if not image:
            return error_response('Image file is required.', status.HTTP_400_BAD_REQUEST)
        if not (image.content_type or '').startswith('image/'):
            return error_response('File must be an image.', status.HTTP_400_BAD_REQUEST)

        ext = os.path.splitext(image.name)[1].lower() or '.jpg'
        if ext not in {'.jpg', '.jpeg', '.png', '.webp', '.gif'}:
            ext = '.jpg'
        safe_name = slugify(os.path.splitext(image.name)[0]) or 'item'
        path = default_storage.save(
            f'menu/branches/{branch.id}/items/{safe_name}{ext}',
            image,
        )
        from rb.media_url_utils import build_media_absolute_url, save_media_storage_path

        relative_url = save_media_storage_path(path)
        url = build_media_absolute_url(request, relative_url)
        return success_response({'url': url, 'path': relative_url}, message='Image uploaded successfully')


class MenuItemImportView(APIView):
    permission_classes = [IsAuthenticated, IsRestaurantOwnerOrStaffMenuManage]

    def post(self, request, branch_id):
        from menu.import_services import (
            MAX_FILE_BYTES,
            MenuImportFileError,
            import_menu_items_from_csv,
        )

        branch = get_owner_branch(request.user, branch_id)
        upload = request.FILES.get('file')
        if not upload:
            return error_response('CSV file is required.', status.HTTP_400_BAD_REQUEST)
        if not upload.name.lower().endswith('.csv'):
            return error_response('File must be a .csv file.', status.HTTP_400_BAD_REQUEST)
        if upload.size > MAX_FILE_BYTES:
            return error_response('CSV file is too large (max 1 MB).', status.HTTP_400_BAD_REQUEST)

        try:
            result = import_menu_items_from_csv(branch, upload)
        except MenuImportFileError as exc:
            return error_response(str(exc), status.HTTP_400_BAD_REQUEST)

        message = f'Imported {result["imported"]} item(s).'
        if result['failed']:
            message += f' {result["failed"]} row(s) failed.'
        return success_response(result, message=message)


class MenuItemListCreateView(APIView):
    def get_permissions(self):
        if self.request.method == 'GET':
            return [IsAuthenticated(), IsRestaurantOwnerOrStaffMenuRead()]
        return [IsAuthenticated(), IsRestaurantOwnerOrStaffMenuManage()]

    def get(self, request, branch_id):
        branch = get_branch_for_menu_user(request.user, branch_id)
        items = MenuItem.objects.filter(branch=branch).prefetch_related(
            'variants',
            'addon_groups__options',
            'combo_components__component_item',
            'combo_components__variant',
        ).order_by('sort_order', 'name')

        category_id = request.query_params.get('category')
        if category_id:
            items = items.filter(category_id=category_id)

        food_type = request.query_params.get('food_type')
        if food_type:
            items = items.filter(food_type=food_type)

        is_available = request.query_params.get('is_available')
        if is_available is not None:
            items = items.filter(is_available=is_available.lower() in ('true', '1', 'yes'))

        is_featured = request.query_params.get('is_featured')
        if is_featured is not None:
            items = items.filter(is_featured=is_featured.lower() in ('true', '1', 'yes'))

        serializer = MenuItemSerializer(items, many=True)
        return success_list_response(serializer.data)

    def post(self, request, branch_id):
        branch = get_owner_branch(request.user, branch_id)
        serializer = MenuItemWriteSerializer(
            data=request.data,
            context={'request': request, 'branch': branch},
        )
        if not serializer.is_valid():
            return error_response(serializer.errors, status.HTTP_400_BAD_REQUEST)

        category = serializer.validated_data['category']
        if category.branch_id != branch.id:
            return error_response('Category does not belong to this branch.', status.HTTP_400_BAD_REQUEST)
        disabled_error = validate_category_usable(category)
        if disabled_error:
            return disabled_error

        item = serializer.save(branch=branch)
        item = MenuItem.objects.prefetch_related(
            'variants',
            'addon_groups__options',
            'combo_components__component_item',
            'combo_components__variant',
        ).get(pk=item.pk)
        return success_response(
            MenuItemSerializer(item).data,
            message='Created successfully',
            status=status.HTTP_201_CREATED,
        )


class MenuItemDetailView(APIView):
    permission_classes = [IsAuthenticated, IsRestaurantOwnerOrStaffMenuManage]

    def get(self, request, branch_id, pk):
        item = get_owner_item(request.user, branch_id, pk)
        return success_response(MenuItemSerializer(item).data)

    def put(self, request, branch_id, pk):
        item = get_owner_item(request.user, branch_id, pk)
        branch = item.branch
        serializer = MenuItemWriteSerializer(
            item,
            data=request.data,
            context={'request': request, 'branch': branch},
        )
        if not serializer.is_valid():
            return error_response(serializer.errors, status.HTTP_400_BAD_REQUEST)

        category = serializer.validated_data.get('category', item.category)
        if category.branch_id != item.branch_id:
            return error_response('Category does not belong to this branch.', status.HTTP_400_BAD_REQUEST)
        disabled_error = validate_category_usable(category)
        if disabled_error:
            return disabled_error

        previous_base_price = item.base_price
        item = serializer.save()
        if 'base_price' in serializer.validated_data and item.base_price != previous_base_price:
            reconcile_standard_item_sellability(item)
            item.refresh_from_db()
        return success_response(MenuItemSerializer(item).data, message='Updated successfully')

    def patch(self, request, branch_id, pk):
        item = get_owner_item(request.user, branch_id, pk)
        branch = item.branch
        serializer = MenuItemWriteSerializer(
            item,
            data=request.data,
            partial=True,
            context={'request': request, 'branch': branch},
        )
        if not serializer.is_valid():
            return error_response(serializer.errors, status.HTTP_400_BAD_REQUEST)

        category = serializer.validated_data.get('category', item.category)
        if category.branch_id != item.branch_id:
            return error_response('Category does not belong to this branch.', status.HTTP_400_BAD_REQUEST)
        disabled_error = validate_category_usable(category)
        if disabled_error:
            return disabled_error

        previous_base_price = item.base_price
        item = serializer.save()
        if 'base_price' in serializer.validated_data and item.base_price != previous_base_price:
            reconcile_standard_item_sellability(item)
            item.refresh_from_db()
        return success_response(MenuItemSerializer(item).data, message='Updated successfully')

    def delete(self, request, branch_id, pk):
        item = get_owner_item(request.user, branch_id, pk)
        item.delete()
        return success_response(None, message='Deleted successfully')


class MenuItemToggleAvailabilityView(APIView):
    permission_classes = [IsAuthenticated, IsRestaurantOwnerOrStaffMenuToggle]

    def post(self, request, branch_id, pk):
        branch = get_branch_for_menu_user(request.user, branch_id)
        item = get_object_or_404(
            MenuItem.objects.prefetch_related('variants', 'addon_groups__options'),
            pk=pk,
            branch=branch,
        )
        item.is_available = not item.is_available
        item.save(update_fields=['is_available', 'updated_at'])
        return success_response(
            MenuItemSerializer(item).data,
            message=f'Availability set to {item.is_available}',
        )


class MenuItemVariantListCreateView(APIView):
    permission_classes = [IsAuthenticated, IsRestaurantOwnerOrStaffMenuManage]

    def get(self, request, item_id):
        item = get_owner_item_by_id(request.user, item_id)
        variants = item.variants.order_by('sort_order', 'name')
        return success_list_response(MenuItemVariantSerializer(variants, many=True).data)

    def post(self, request, item_id):
        item = get_owner_item_by_id(request.user, item_id)
        serializer = MenuItemVariantSerializer(data=request.data, context={'item': item})
        if not serializer.is_valid():
            return error_response(serializer.errors, status.HTTP_400_BAD_REQUEST)
        variant = serializer.save(item=item)
        reconcile_standard_item_sellability(item)
        return success_response(
            MenuItemVariantSerializer(variant).data,
            message='Created successfully',
            status=status.HTTP_201_CREATED,
        )


class MenuItemVariantDetailView(APIView):
    permission_classes = [IsAuthenticated, IsRestaurantOwnerOrStaffMenuManage]

    def get(self, request, item_id, pk):
        item = get_owner_item_by_id(request.user, item_id)
        variant = get_object_or_404(MenuItemVariant, pk=pk, item=item)
        return success_response(MenuItemVariantSerializer(variant).data)

    def put(self, request, item_id, pk):
        item = get_owner_item_by_id(request.user, item_id)
        variant = get_object_or_404(MenuItemVariant, pk=pk, item=item)
        serializer = MenuItemVariantSerializer(
            variant, data=request.data, context={'item': item}
        )
        if not serializer.is_valid():
            return error_response(serializer.errors, status.HTTP_400_BAD_REQUEST)
        variant = serializer.save()
        return success_response(MenuItemVariantSerializer(variant).data, message='Updated successfully')

    def patch(self, request, item_id, pk):
        item = get_owner_item_by_id(request.user, item_id)
        variant = get_object_or_404(MenuItemVariant, pk=pk, item=item)
        serializer = MenuItemVariantSerializer(
            variant, data=request.data, partial=True, context={'item': item}
        )
        if not serializer.is_valid():
            return error_response(serializer.errors, status.HTTP_400_BAD_REQUEST)
        variant = serializer.save()
        return success_response(MenuItemVariantSerializer(variant).data, message='Updated successfully')

    def delete(self, request, item_id, pk):
        item = get_owner_item_by_id(request.user, item_id)
        variant = get_object_or_404(MenuItemVariant, pk=pk, item=item)
        variant.delete()
        reconcile_standard_item_sellability(item)
        return success_response(None, message='Deleted successfully')


class AddOnGroupListCreateView(APIView):
    permission_classes = [IsAuthenticated, IsRestaurantOwnerOrStaffMenuManage]

    def get(self, request, item_id):
        item = get_owner_item_by_id(request.user, item_id)
        groups = item.addon_groups.prefetch_related('options').order_by('sort_order', 'name')
        return success_list_response(AddOnGroupSerializer(groups, many=True).data)

    def post(self, request, item_id):
        item = get_owner_item_by_id(request.user, item_id)
        serializer = AddOnGroupWriteSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(serializer.errors, status.HTTP_400_BAD_REQUEST)
        group = serializer.save(item=item)
        group = AddOnGroup.objects.prefetch_related('options').get(pk=group.pk)
        return success_response(
            AddOnGroupSerializer(group).data,
            message='Created successfully',
            status=status.HTTP_201_CREATED,
        )


class AddOnGroupDetailView(APIView):
    permission_classes = [IsAuthenticated, IsRestaurantOwnerOrStaffMenuManage]

    def get(self, request, item_id, pk):
        group = get_owner_addon_group(request.user, item_id, pk)
        return success_response(AddOnGroupSerializer(group).data)

    def put(self, request, item_id, pk):
        group = get_owner_addon_group(request.user, item_id, pk)
        serializer = AddOnGroupWriteSerializer(group, data=request.data)
        if not serializer.is_valid():
            return error_response(serializer.errors, status.HTTP_400_BAD_REQUEST)
        group = serializer.save()
        group = AddOnGroup.objects.prefetch_related('options').get(pk=group.pk)
        return success_response(AddOnGroupSerializer(group).data, message='Updated successfully')

    def patch(self, request, item_id, pk):
        group = get_owner_addon_group(request.user, item_id, pk)
        serializer = AddOnGroupWriteSerializer(group, data=request.data, partial=True)
        if not serializer.is_valid():
            return error_response(serializer.errors, status.HTTP_400_BAD_REQUEST)
        group = serializer.save()
        return success_response(AddOnGroupSerializer(group).data, message='Updated successfully')

    def delete(self, request, item_id, pk):
        group = get_owner_addon_group(request.user, item_id, pk)
        group.delete()
        return success_response(None, message='Deleted successfully')


class AddOnOptionListCreateView(APIView):
    permission_classes = [IsAuthenticated, IsRestaurantOwnerOrStaffMenuManage]

    def get(self, request, group_id):
        group = get_owner_addon_group_by_id(request.user, group_id)
        options = group.options.order_by('sort_order', 'name')
        return success_list_response(AddOnOptionSerializer(options, many=True).data)

    def post(self, request, group_id):
        group = get_owner_addon_group_by_id(request.user, group_id)
        serializer = AddOnOptionSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(serializer.errors, status.HTTP_400_BAD_REQUEST)
        option = serializer.save(group=group)
        return success_response(
            AddOnOptionSerializer(option).data,
            message='Created successfully',
            status=status.HTTP_201_CREATED,
        )


class AddOnOptionDetailView(APIView):
    permission_classes = [IsAuthenticated, IsRestaurantOwnerOrStaffMenuManage]

    def get(self, request, group_id, pk):
        group = get_owner_addon_group_by_id(request.user, group_id)
        option = get_object_or_404(AddOnOption, pk=pk, group=group)
        return success_response(AddOnOptionSerializer(option).data)

    def put(self, request, group_id, pk):
        group = get_owner_addon_group_by_id(request.user, group_id)
        option = get_object_or_404(AddOnOption, pk=pk, group=group)
        serializer = AddOnOptionSerializer(option, data=request.data)
        if not serializer.is_valid():
            return error_response(serializer.errors, status.HTTP_400_BAD_REQUEST)
        option = serializer.save()
        return success_response(AddOnOptionSerializer(option).data, message='Updated successfully')

    def patch(self, request, group_id, pk):
        group = get_owner_addon_group_by_id(request.user, group_id)
        option = get_object_or_404(AddOnOption, pk=pk, group=group)
        serializer = AddOnOptionSerializer(option, data=request.data, partial=True)
        if not serializer.is_valid():
            return error_response(serializer.errors, status.HTTP_400_BAD_REQUEST)
        option = serializer.save()
        return success_response(AddOnOptionSerializer(option).data, message='Updated successfully')

    def delete(self, request, group_id, pk):
        group = get_owner_addon_group_by_id(request.user, group_id)
        option = get_object_or_404(AddOnOption, pk=pk, group=group)
        option.delete()
        return success_response(None, message='Deleted successfully')
