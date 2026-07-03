from rest_framework import serializers

from menu.models import AddOnGroup, AddOnOption, MenuCategory, MenuItem, MenuItemVariant
from rb.customer_serializers import (
    PublicBranchSerializer,
    PublicRestaurantBranchCardSerializer,
    PublicRestaurantDetailSerializer,
    _is_branch_open,
)


class PublicRestaurantListSerializer(PublicRestaurantBranchCardSerializer):
    """Branch listing card with public API field aliases."""

    cuisine_tags = serializers.JSONField(source='restaurant.cuisine_types', read_only=True)
    supported_order_modes = serializers.SerializerMethodField()
    is_open = serializers.SerializerMethodField()
    search_match = serializers.SerializerMethodField()

    class Meta(PublicRestaurantBranchCardSerializer.Meta):
        fields = PublicRestaurantBranchCardSerializer.Meta.fields + [
            'cuisine_tags',
            'supported_order_modes',
            'is_open',
            'search_match',
        ]

    def get_supported_order_modes(self, obj):
        modes = list(obj.restaurant.service_types or [])
        if obj.accepts_takeaway and 'takeaway' not in modes:
            modes.append('takeaway')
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
        active_branches = [branch for branch in obj.branches.all() if branch.is_active]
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
    options = serializers.SerializerMethodField()

    class Meta:
        model = AddOnGroup
        fields = ['id', 'name', 'is_required', 'min_select', 'max_select', 'options']

    def get_options(self, obj):
        options = obj.options.filter(is_active=True).order_by('sort_order', 'id')
        return PublicAddOnOptionSerializer(options, many=True).data


class PublicMenuItemVariantSerializer(serializers.ModelSerializer):
    class Meta:
        model = MenuItemVariant
        fields = ['id', 'name', 'price', 'is_default']


class PublicMenuItemSerializer(serializers.ModelSerializer):
    variants = serializers.SerializerMethodField()
    addon_groups = serializers.SerializerMethodField()
    discounted_price = serializers.ReadOnlyField()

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
            'is_available',
            'is_featured',
            'prep_time_minutes',
            'calories',
            'tags',
            'variants',
            'addon_groups',
        ]

    def get_variants(self, obj):
        variants = obj.variants.filter(is_active=True).order_by('sort_order', 'id')
        return PublicMenuItemVariantSerializer(variants, many=True).data

    def get_addon_groups(self, obj):
        groups = obj.addon_groups.filter(is_active=True).order_by('sort_order', 'id')
        return PublicAddOnGroupSerializer(groups, many=True, context=self.context).data


class PublicMenuCategorySerializer(serializers.ModelSerializer):
    items = serializers.SerializerMethodField()

    class Meta:
        model = MenuCategory
        fields = ['id', 'name', 'slug', 'description', 'image', 'sort_order', 'items']

    def get_items(self, obj):
        items = obj.items.filter(is_active=True, is_available=True).order_by('sort_order', 'id')
        return PublicMenuItemSerializer(items, many=True, context=self.context).data
