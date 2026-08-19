from decimal import Decimal

from rest_framework import serializers

from menu.combo_services import (
    compute_combo_base_price,
    get_combo_unit_price,
    serialize_combo_components_for_read,
    sync_combo_components,
    validate_combo_component_rows,
)
from menu.models import AddOnGroup, AddOnOption, MenuCategory, MenuComboComponent, MenuItem, MenuItemVariant
from rb.media_url_utils import build_media_absolute_url, normalize_media_storage_path


class AddOnOptionSerializer(serializers.ModelSerializer):
    class Meta:
        model = AddOnOption
        fields = '__all__'
        read_only_fields = ('id', 'group')


class AddOnGroupWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = AddOnGroup
        fields = ('name', 'is_required', 'min_select', 'max_select', 'is_active', 'sort_order')


class AddOnGroupSerializer(serializers.ModelSerializer):
    options = AddOnOptionSerializer(many=True, read_only=True)

    class Meta:
        model = AddOnGroup
        fields = '__all__'
        read_only_fields = ('id', 'item')


class MenuItemVariantSerializer(serializers.ModelSerializer):
    class Meta:
        model = MenuItemVariant
        fields = '__all__'
        read_only_fields = ('id', 'item')

    def validate(self, attrs):
        attrs = super().validate(attrs)
        item = self.context.get('item') or getattr(self.instance, 'item', None)
        if 'tax_category' not in attrs:
            return attrs
        tax_category = attrs.get('tax_category')
        if item is not None and item.tax_category_locked and tax_category is not None:
            raise serializers.ValidationError(
                {
                    'tax_category': (
                        'Parent menu item tax category is locked; '
                        'variant must inherit (leave tax_category empty).'
                    )
                }
            )
        return attrs


class MenuComboComponentReadSerializer(serializers.ModelSerializer):
    component_name = serializers.CharField(source='component_item.name', read_only=True)
    variant_name = serializers.CharField(source='variant.name', read_only=True, allow_null=True)
    unit_price = serializers.SerializerMethodField()
    line_total = serializers.SerializerMethodField()

    class Meta:
        model = MenuComboComponent
        fields = (
            'id',
            'component_item',
            'component_name',
            'quantity',
            'variant',
            'variant_name',
            'unit_price',
            'line_total',
            'sort_order',
        )

    def get_unit_price(self, obj):
        from menu.combo_services import component_unit_price

        return str(
            component_unit_price(
                component_item=obj.component_item,
                variant=obj.variant,
            )
        )

    def get_line_total(self, obj):
        from menu.combo_services import component_line_total

        return str(component_line_total(obj))


class MenuComboComponentWriteSerializer(serializers.Serializer):
    component_item = serializers.IntegerField()
    quantity = serializers.IntegerField(min_value=1, default=1)
    variant = serializers.IntegerField(required=False, allow_null=True)
    sort_order = serializers.IntegerField(required=False, min_value=0, default=0)


class MenuItemSerializer(serializers.ModelSerializer):
    variants = MenuItemVariantSerializer(many=True, read_only=True)
    addon_groups = AddOnGroupSerializer(many=True, read_only=True)
    combo_components = MenuComboComponentReadSerializer(many=True, read_only=True)
    base_price = serializers.SerializerMethodField()
    discounted_price = serializers.SerializerMethodField()
    image = serializers.SerializerMethodField()
    tax_display = serializers.SerializerMethodField()

    class Meta:
        model = MenuItem
        fields = '__all__'
        read_only_fields = (
            'id',
            'branch',
            'slug',
            'created_at',
            'updated_at',
            'tax_category',
            'tax_category_locked',
        )

    def get_tax_display(self, obj):
        from rb.tax_engine import get_active_tax_version

        if not obj.tax_category_id:
            return {
                'tax_category_id': None,
                'tax_category_name': None,
                'locked': obj.tax_category_locked,
                'warning': 'No tax category assigned — contact platform support before selling this item.',
                'rate_label': None,
            }
        version = get_active_tax_version(obj.tax_category_id)
        rate_label = None
        if version:
            rate_label = (
                f'CGST {version.cgst_percent}% + SGST {version.sgst_percent}% '
                f'(IGST {version.igst_percent}%)'
            )
        return {
            'tax_category_id': obj.tax_category_id,
            'tax_category_name': obj.tax_category.name if obj.tax_category_id else None,
            'hsn_sac_code': obj.tax_category.hsn_sac_code if obj.tax_category_id else '',
            'locked': obj.tax_category_locked,
            'warning': None
            if obj.tax_category_locked
            else 'Tax category is unlocked — contact support; do not sell until remapped.',
            'rate_label': rate_label,
        }

    def get_image(self, obj):
        return build_media_absolute_url(self.context.get('request'), obj.image) or ''

    def get_base_price(self, obj):
        if obj.item_type == MenuItem.ItemType.COMBO:
            return str(compute_combo_base_price(obj).quantize(Decimal('0.01')))
        return str(obj.base_price)

    def get_discounted_price(self, obj):
        if obj.item_type == MenuItem.ItemType.COMBO:
            return str(get_combo_unit_price(obj).quantize(Decimal('0.01')))
        return str(obj.discounted_price)


class MenuItemWriteSerializer(serializers.ModelSerializer):
    components = MenuComboComponentWriteSerializer(many=True, required=False)
    base_price = serializers.DecimalField(max_digits=8, decimal_places=2, required=False)
    # Accept /media/... storage paths from the read API, not only absolute http(s) URLs.
    image = serializers.CharField(required=False, allow_blank=True, max_length=500)

    class Meta:
        model = MenuItem
        fields = (
            'category',
            'name',
            'description',
            'image',
            'food_type',
            'item_type',
            'base_price',
            'discount_percent',
            'is_available',
            'is_featured',
            'is_active',
            'sort_order',
            'prep_time_minutes',
            'calories',
            'tags',
            'components',
        )

    def validate_image(self, value):
        if not value:
            return ''
        return normalize_media_storage_path(value)

    def validate(self, attrs):
        item_type = attrs.get('item_type', getattr(self.instance, 'item_type', MenuItem.ItemType.STANDARD))
        components = attrs.pop('components', None)
        branch = self.context.get('branch')

        if item_type == MenuItem.ItemType.COMBO:
            if attrs.get('base_price') is not None and self.instance is None:
                attrs.pop('base_price', None)
            if components is None and self.instance is None:
                raise serializers.ValidationError({'components': 'Combo items require at least one component.'})
            if components is not None:
                if not branch:
                    raise serializers.ValidationError({'components': 'Branch context is required for combo validation.'})
                try:
                    attrs['validated_components'] = validate_combo_component_rows(
                        branch_id=branch.id,
                        components_data=components,
                        combo_item=self.instance,
                    )
                except ValueError as exc:
                    raise serializers.ValidationError({'components': str(exc)}) from exc
        else:
            if components:
                raise serializers.ValidationError({'components': 'Only combo items can include components.'})
            if 'base_price' not in attrs:
                if self.instance is None:
                    attrs['base_price'] = Decimal('0')

        attrs['item_type'] = item_type
        return attrs

    def create(self, validated_data):
        validated_components = validated_data.pop('validated_components', None)
        validated_data.pop('branch', None)
        branch = self.context['branch']
        item_type = validated_data.get('item_type', MenuItem.ItemType.STANDARD)

        if item_type == MenuItem.ItemType.COMBO:
            validated_data['base_price'] = Decimal('0')

        # Platform-managed tax: inherit from FoodCategory.default_tax_category
        from menu.tax_assignment import resolve_default_tax_category_id

        category = validated_data.get('category')
        tax_category_id = resolve_default_tax_category_id(category)

        item = MenuItem.objects.create(
            branch=branch,
            tax_category_id=tax_category_id,
            tax_category_locked=True,
            **validated_data,
        )

        if item_type == MenuItem.ItemType.COMBO and validated_components is not None:
            sync_combo_components(combo_item=item, components_data=validated_components)
            item.base_price = compute_combo_base_price(item)
            item.save(update_fields=['base_price', 'updated_at'])

        return item

    def update(self, instance, validated_data):
        validated_components = validated_data.pop('validated_components', None)
        item_type = validated_data.get('item_type', instance.item_type)
        previous_category_id = instance.category_id
        new_category = validated_data.get('category')

        if item_type == MenuItem.ItemType.STANDARD and instance.item_type == MenuItem.ItemType.COMBO:
            instance.combo_components.all().delete()

        for attr, value in validated_data.items():
            setattr(instance, attr, value)

        # Locked (platform-managed) items follow the new MenuCategory's default tax.
        # Unlocked / customized tax_category is left alone.
        if (
            new_category is not None
            and new_category.id != previous_category_id
            and instance.tax_category_locked
        ):
            from menu.tax_assignment import resolve_default_tax_category_id

            instance.tax_category_id = resolve_default_tax_category_id(new_category)

        instance.save()

        if item_type == MenuItem.ItemType.COMBO and validated_components is not None:
            sync_combo_components(combo_item=instance, components_data=validated_components)
            instance.base_price = compute_combo_base_price(instance)
            instance.save(update_fields=['base_price', 'updated_at'])

        return instance


class MenuCategorySerializer(serializers.ModelSerializer):
    items = MenuItemSerializer(many=True, read_only=True)
    item_count = serializers.SerializerMethodField()
    food_category_id = serializers.IntegerField(read_only=True, allow_null=True)
    is_platform = serializers.SerializerMethodField()
    image = serializers.SerializerMethodField()

    class Meta:
        model = MenuCategory
        fields = '__all__'
        read_only_fields = (
            'id',
            'branch',
            'slug',
            'is_disabled_by_admin',
            'disabled_reason',
            'created_at',
            'updated_at',
        )

    def get_item_count(self, obj):
        return obj.items.count()

    def get_image(self, obj):
        return build_media_absolute_url(self.context.get('request'), obj.image) or ''

    def get_is_platform(self, obj):
        return obj.food_category_id is not None


class AdminMenuCategoryModerationSerializer(serializers.ModelSerializer):
    item_count = serializers.SerializerMethodField()
    active_item_count = serializers.SerializerMethodField()
    branch_name = serializers.CharField(source='branch.name', read_only=True)
    restaurant_name = serializers.CharField(source='branch.restaurant.name', read_only=True)
    is_platform = serializers.SerializerMethodField()

    class Meta:
        model = MenuCategory
        fields = (
            'id',
            'branch',
            'branch_name',
            'restaurant_name',
            'name',
            'is_active',
            'is_disabled_by_admin',
            'disabled_reason',
            'food_category_id',
            'is_platform',
            'item_count',
            'active_item_count',
            'created_at',
        )

    def get_item_count(self, obj):
        return obj.items.count()

    def get_active_item_count(self, obj):
        return obj.items.filter(is_active=True).count()

    def get_is_platform(self, obj):
        return obj.food_category_id is not None


class MenuCategoryWriteSerializer(serializers.ModelSerializer):
    """Owner updates for custom branch categories (not platform-linked)."""
    image = serializers.CharField(required=False, allow_blank=True, max_length=500)

    class Meta:
        model = MenuCategory
        fields = ('name', 'description', 'image', 'sort_order', 'is_active')

    def validate_image(self, value):
        if not value:
            return ''
        return normalize_media_storage_path(value)

    def validate_name(self, value):
        from menu.category_validation import validate_owner_category_name

        branch = self.context.get('branch')
        error = validate_owner_category_name(value, branch, instance=self.instance)
        if error:
            raise serializers.ValidationError(error)
        return (value or '').strip()


def public_combo_components_payload(menu_item: MenuItem) -> list[dict]:
    if menu_item.item_type != MenuItem.ItemType.COMBO:
        return []
    return serialize_combo_components_for_read(menu_item)
