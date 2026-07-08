from rest_framework import serializers

from menu.models import AddOnGroup, AddOnOption, MenuCategory, MenuItem, MenuItemVariant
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


class MenuItemSerializer(serializers.ModelSerializer):
    variants = MenuItemVariantSerializer(many=True, read_only=True)
    addon_groups = AddOnGroupSerializer(many=True, read_only=True)
    discounted_price = serializers.ReadOnlyField()
    image = serializers.SerializerMethodField()

    class Meta:
        model = MenuItem
        fields = '__all__'
        read_only_fields = ('id', 'branch', 'slug', 'created_at', 'updated_at')

    def get_image(self, obj):
        return build_media_absolute_url(self.context.get('request'), obj.image) or ''


class MenuItemWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = MenuItem
        fields = (
            'category',
            'name',
            'description',
            'image',
            'food_type',
            'base_price',
            'discount_percent',
            'is_available',
            'is_featured',
            'is_active',
            'sort_order',
            'prep_time_minutes',
            'calories',
            'tags',
        )

    def validate_image(self, value):
        if not value:
            return ''
        return normalize_media_storage_path(value)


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
            'created_at',
        )

    def get_item_count(self, obj):
        return obj.items.count()

    def get_is_platform(self, obj):
        return obj.food_category_id is not None


class MenuCategoryWriteSerializer(serializers.ModelSerializer):
    """Owner updates for custom branch categories (not platform-linked)."""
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
