from decimal import Decimal

from rest_framework import serializers

from menu.models import AddOnGroup, AddOnOption, MenuCategory, MenuItem, MenuItemVariant
from rb.media_url_utils import build_media_absolute_url, build_media_absolute_url_from_field
from rb.models import FoodCategory
from rb.customer_serializers import (
    PublicBranchSerializer,
    PublicRestaurantBranchCardSerializer,
    PublicRestaurantDetailSerializer,
)
from rb.ordering_availability import _is_branch_open
from rb.review_display import read_avg_rating, read_review_count
from public_api.restaurant_filters import MISSING_DISTANCE_KM


def _absolute_image_url(request, image_field):
    if image_field and hasattr(image_field, 'url'):
        return build_media_absolute_url_from_field(request, image_field)
    return build_media_absolute_url(request, image_field) or None


class PublicRestaurantListSerializer(PublicRestaurantBranchCardSerializer):
    """Branch listing card with public API field aliases."""

    cuisine_tags = serializers.JSONField(source='restaurant.cuisine_types', read_only=True)
    supported_order_modes = serializers.SerializerMethodField()
    is_open = serializers.SerializerMethodField()
    search_match = serializers.SerializerMethodField()
    distance_km = serializers.SerializerMethodField()

    class Meta(PublicRestaurantBranchCardSerializer.Meta):
        fields = PublicRestaurantBranchCardSerializer.Meta.fields + [
            'cuisine_tags',
            'supported_order_modes',
            'is_open',
            'search_match',
            'distance_km',
        ]

    def get_distance_km(self, obj):
        raw = getattr(obj, 'distance_km', None)
        if raw is None:
            return None
        value = float(raw)
        if value >= MISSING_DISTANCE_KM:
            return None
        return round(value, 1)

    def get_supported_order_modes(self, obj):
        modes = list(obj.restaurant.service_types or [])
        if obj.accepts_takeaway:
            if 'takeaway' not in modes:
                modes.append('takeaway')
        else:
            modes = [mode for mode in modes if mode != 'takeaway']

        drive_settings = getattr(obj, 'drive_through_settings', None)
        if drive_settings is not None and not drive_settings.is_enabled:
            modes = [mode for mode in modes if mode != 'drive_through']

        return modes

    def get_is_open(self, obj):
        return _is_branch_open(obj)

    def get_search_match(self, obj):
        matches = self.context.get('search_matches') or {}
        return matches.get(obj.id)


class PublicRestaurantDetailPublicSerializer(PublicRestaurantDetailSerializer):
    cuisine_tags = serializers.JSONField(source='cuisine_types', read_only=True)
    supported_order_modes = serializers.JSONField(source='service_types', read_only=True)
    branches = serializers.SerializerMethodField()

    class Meta(PublicRestaurantDetailSerializer.Meta):
        fields = PublicRestaurantDetailSerializer.Meta.fields + [
            'cuisine_tags',
            'supported_order_modes',
        ]

    def get_branches(self, obj):
        from rb.branch_querysets import is_order_eligible_branch

        active_branches = [branch for branch in obj.branches.all() if is_order_eligible_branch(branch)]
        return PublicBranchSerializer(
            active_branches,
            many=True,
            context=self.context,
        ).data


class PublicAddOnOptionSerializer(serializers.ModelSerializer):
    class Meta:
        model = AddOnOption
        fields = ['id', 'name', 'price']


class PublicAddOnGroupSerializer(serializers.ModelSerializer):
    # Nested + Prefetch('options') — avoid SerializerMethodField .filter() (bypasses prefetch).
    options = PublicAddOnOptionSerializer(many=True, read_only=True)

    class Meta:
        model = AddOnGroup
        fields = ['id', 'name', 'is_required', 'min_select', 'max_select', 'options']


class PublicMenuItemVariantSerializer(serializers.ModelSerializer):
    class Meta:
        model = MenuItemVariant
        fields = ['id', 'name', 'price', 'is_default']


class PublicMenuItemSerializer(serializers.ModelSerializer):
    # Nested relations use the Prefetch cache from get_public_branch_menu.
    variants = PublicMenuItemVariantSerializer(many=True, read_only=True)
    addon_groups = PublicAddOnGroupSerializer(many=True, read_only=True)
    combo_components = serializers.SerializerMethodField()
    base_price = serializers.SerializerMethodField()
    discounted_price = serializers.SerializerMethodField()
    image = serializers.SerializerMethodField()

    class Meta:
        model = MenuItem
        fields = [
            'id',
            'name',
            'slug',
            'description',
            'image',
            'food_type',
            'item_type',
            'base_price',
            'discount_percent',
            'discounted_price',
            'is_available',
            'is_featured',
            'prep_time_minutes',
            'calories',
            'tags',
            'variants',
            'addon_groups',
            'combo_components',
        ]

    def get_image(self, obj):
        return _absolute_image_url(self.context.get('request'), obj.image) or ''

    def get_base_price(self, obj):
        from menu.combo_services import compute_combo_base_price

        if obj.item_type == MenuItem.ItemType.COMBO:
            return str(compute_combo_base_price(obj).quantize(Decimal('0.01')))
        return str(obj.base_price)

    def get_discounted_price(self, obj):
        from menu.combo_services import get_combo_unit_price

        if obj.item_type == MenuItem.ItemType.COMBO:
            return str(get_combo_unit_price(obj).quantize(Decimal('0.01')))
        return str(obj.discounted_price)

    def get_combo_components(self, obj):
        from menu.serializers import public_combo_components_payload

        return public_combo_components_payload(obj)


class PublicMenuCategorySerializer(serializers.ModelSerializer):
    # Prefetch('items', …) supplies only active/available items — do not .filter() here.
    items = PublicMenuItemSerializer(many=True, read_only=True)
    image = serializers.SerializerMethodField()

    class Meta:
        model = MenuCategory
        fields = ['id', 'name', 'slug', 'description', 'image', 'sort_order', 'items']

    def get_image(self, obj):
        return _absolute_image_url(self.context.get('request'), obj.image) or ''


class PublicMenuItemSearchResultSerializer(serializers.ModelSerializer):
    """Dish card for global menu search results."""

    discounted_price = serializers.ReadOnlyField()
    price = serializers.SerializerMethodField()
    price_from = serializers.SerializerMethodField()
    needs_customization = serializers.SerializerMethodField()
    restaurant_id = serializers.IntegerField(source='branch.restaurant_id', read_only=True)
    restaurant_name = serializers.CharField(source='branch.restaurant.name', read_only=True)
    restaurant_slug = serializers.CharField(source='branch.restaurant.slug', read_only=True)
    restaurant_logo = serializers.SerializerMethodField()
    restaurant_avg_rating = serializers.SerializerMethodField()
    restaurant_review_count = serializers.SerializerMethodField()
    branch_id = serializers.IntegerField(source='branch.id', read_only=True)
    branch_name = serializers.CharField(source='branch.name', read_only=True)
    category_name = serializers.CharField(source='category.name', read_only=True)
    image = serializers.SerializerMethodField()

    class Meta:
        model = MenuItem
        fields = [
            'id',
            'name',
            'slug',
            'description',
            'image',
            'food_type',
            'base_price',
            'discount_percent',
            'discounted_price',
            'price',
            'price_from',
            'prep_time_minutes',
            'needs_customization',
            'restaurant_id',
            'restaurant_name',
            'restaurant_slug',
            'restaurant_logo',
            'restaurant_avg_rating',
            'restaurant_review_count',
            'branch_id',
            'branch_name',
            'category_name',
            'is_available',
        ]

    def get_price(self, obj):
        from menu.sellability import get_menu_item_customer_display_price

        amount, _ = get_menu_item_customer_display_price(obj)
        return str(amount.quantize(Decimal('0.01')))

    def get_price_from(self, obj):
        from menu.sellability import get_menu_item_customer_display_price

        _, is_from_price = get_menu_item_customer_display_price(obj)
        return is_from_price

    def get_is_available(self, obj):
        return bool(obj.is_available)

    def get_image(self, obj):
        return _absolute_image_url(self.context.get('request'), obj.image) or ''

    def get_restaurant_logo(self, obj):
        return _absolute_image_url(self.context.get('request'), obj.branch.restaurant.logo)

    def get_needs_customization(self, obj):
        if obj.item_type == MenuItem.ItemType.COMBO:
            return False
        active_variants = [variant for variant in obj.variants.all() if variant.is_active]
        if active_variants:
            return True
        for group in obj.addon_groups.all():
            if not group.is_active:
                continue
            if any(option.is_active for option in group.options.all()):
                return True
        return False

    def get_restaurant_avg_rating(self, obj):
        count = self.get_restaurant_review_count(obj)
        if count <= 0:
            return None
        if hasattr(obj, 'restaurant_avg_rating') and obj.restaurant_avg_rating is not None:
            return round(float(obj.restaurant_avg_rating), 1)
        return read_avg_rating(obj.branch)

    def get_restaurant_review_count(self, obj):
        if hasattr(obj, 'restaurant_review_count'):
            return int(obj.restaurant_review_count or 0)
        return read_review_count(obj.branch)


class PublicMarqueeCategorySerializer(serializers.ModelSerializer):
    image = serializers.SerializerMethodField()
    restaurant_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = FoodCategory
        fields = ['id', 'name', 'image', 'restaurant_count']

    def get_image(self, obj):
        request = self.context.get('request')
        primary = _absolute_image_url(request, obj.image)
        if primary:
            return primary
        fallback = (getattr(obj, 'fallback_image', None) or '').strip()
        if not fallback:
            return None
        return build_media_absolute_url(request, fallback) or fallback
