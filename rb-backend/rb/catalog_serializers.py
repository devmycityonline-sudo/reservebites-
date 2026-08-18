import json
from decimal import Decimal

from django.db.models import Q
from rest_framework import serializers

from menu.banned_words import contains_banned_word
from menu.models import MenuItem
from rb.media_url_utils import build_media_absolute_url_from_field
from rb.models import CatalogRestaurant, FoodCategory, FoodItem
from rb.tax_models import TaxCategory, is_menu_assignable_tax_category


class NullablePrimaryKeyRelatedField(serializers.PrimaryKeyRelatedField):
    """Treat empty multipart values as null for optional FK overrides."""

    def to_internal_value(self, data):
        if data in ('', None, 'null', 'None'):
            return None
        return super().to_internal_value(data)


def _absolute_image_url(request, image_field):
    return build_media_absolute_url_from_field(request, image_field)


class FoodCategorySerializer(serializers.ModelSerializer):
    image = serializers.SerializerMethodField()

    class Meta:
        model = FoodCategory
        fields = ['id', 'name', 'image', 'is_disabled', 'default_tax_category_id']

    def get_image(self, obj):
        return _absolute_image_url(self.context.get('request'), obj.image)


class FoodCategoryWriteSerializer(serializers.ModelSerializer):
    default_tax_category = NullablePrimaryKeyRelatedField(
        queryset=TaxCategory.objects.filter(is_active=True),
        allow_null=True,
        required=False,
    )

    class Meta:
        model = FoodCategory
        fields = ['id', 'name', 'image', 'is_disabled', 'default_tax_category']
        read_only_fields = ['id']
        extra_kwargs = {
            'name': {'validators': []},
        }

    def validate_name(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError('Category name is required.')
        if contains_banned_word(cleaned):
            raise serializers.ValidationError('Category name contains inappropriate content.')
        qs = FoodCategory.objects.filter(name__iexact=cleaned)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError('A category with this name already exists.')
        return cleaned

    def validate_default_tax_category(self, value):
        if value is not None and not is_menu_assignable_tax_category(value):
            raise serializers.ValidationError(
                'Only food or beverage tax categories can be assigned here.'
            )
        return value


class CatalogRestaurantSerializer(serializers.ModelSerializer):
    image = serializers.SerializerMethodField()

    class Meta:
        model = CatalogRestaurant
        fields = ['id', 'name', 'location', 'rating', 'image', 'categories']

    def get_image(self, obj):
        return _absolute_image_url(self.context.get('request'), obj.image)


class CatalogRestaurantWriteSerializer(serializers.ModelSerializer):
    categories = serializers.JSONField(required=False, default=list)

    class Meta:
        model = CatalogRestaurant
        fields = ['id', 'name', 'location', 'rating', 'image', 'categories', 'is_active']
        read_only_fields = ['id']

    def validate_name(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError('Restaurant name is required.')
        return cleaned

    def validate_location(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError('Location is required.')
        return cleaned

    def validate_categories(self, value):
        if value is None:
            return []
        if isinstance(value, str):
            try:
                value = json.loads(value)
            except json.JSONDecodeError:
                value = [part.strip() for part in value.split(',') if part.strip()]
        if not isinstance(value, list):
            raise serializers.ValidationError('Categories must be a list of names.')
        cleaned = []
        for item in value:
            if not isinstance(item, str):
                raise serializers.ValidationError('Each category must be a name string.')
            name = item.strip()
            if name and name not in cleaned:
                cleaned.append(name)
        return cleaned

    def validate_rating(self, value):
        if value is None:
            return 4.0
        if value < 0 or value > 5:
            raise serializers.ValidationError('Rating must be between 0 and 5.')
        return value


class FoodItemSerializer(serializers.ModelSerializer):
    image = serializers.SerializerMethodField()
    restaurantId = serializers.IntegerField(source='restaurant_id', read_only=True)
    restaurantName = serializers.CharField(source='restaurant.name', read_only=True)

    class Meta:
        model = FoodItem
        fields = [
            'id',
            'name',
            'price',
            'image',
            'restaurantId',
            'restaurantName',
            'category',
            'tax_category_id',
        ]

    def get_image(self, obj):
        return _absolute_image_url(self.context.get('request'), obj.image)


class FoodItemWriteSerializer(serializers.ModelSerializer):
    restaurantId = serializers.PrimaryKeyRelatedField(
        source='restaurant',
        queryset=CatalogRestaurant.objects.all(),
    )
    tax_category = NullablePrimaryKeyRelatedField(
        queryset=TaxCategory.objects.filter(is_active=True),
        allow_null=True,
        required=False,
    )

    class Meta:
        model = FoodItem
        fields = ['id', 'name', 'price', 'image', 'restaurantId', 'category', 'tax_category', 'is_active']
        read_only_fields = ['id']

    def validate_name(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError('Name is required.')
        return cleaned

    def validate_category(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError('Category is required.')
        return cleaned

    def validate_price(self, value):
        if value is None or value < 0:
            raise serializers.ValidationError('Price must be zero or greater.')
        return value

    def validate_tax_category(self, value):
        if value is not None and not is_menu_assignable_tax_category(value):
            raise serializers.ValidationError(
                'Only food or beverage tax categories can be assigned here.'
            )
        return value


def list_public_food_items(category=None, request=None):
    """Merge superadmin catalog dishes with live menu items from approved restaurants."""
    from rb.media_url_utils import build_media_absolute_url

    results = []

    catalog_qs = FoodItem.objects.filter(is_active=True).select_related('restaurant')
    if category:
        catalog_qs = catalog_qs.filter(category__iexact=category.strip())
    for item in catalog_qs:
        results.append({
            'id': item.id,
            'source': 'catalog',
            'name': item.name,
            'price': str(item.price),
            'image': _absolute_image_url(request, item.image),
            'restaurantId': item.restaurant_id,
            'restaurantName': item.restaurant.name,
            'category': item.category,
        })

    menu_qs = MenuItem.objects.filter(
        is_active=True,
        is_available=True,
        category__is_active=True,
        category__is_disabled_by_admin=False,
        branch__is_active=True,
        branch__restaurant__is_active=True,
        branch__restaurant__approval_status='approved',
    ).filter(
        Q(category__food_category__isnull=True) | Q(category__food_category__is_disabled=False),
    ).select_related('category', 'branch', 'branch__restaurant')

    if category:
        cat = category.strip()
        menu_qs = menu_qs.filter(
            Q(category__name__iexact=cat) | Q(name__icontains=cat),
        )

    for item in menu_qs:
        restaurant = item.branch.restaurant
        price = item.discounted_price
        if isinstance(price, Decimal):
            price = format(price.quantize(Decimal('0.01')), 'f')
        else:
            price = str(price)
        results.append({
            'id': item.id,
            'source': 'menu',
            'name': item.name,
            'price': price,
            'image': build_media_absolute_url(request, item.image) if item.image else None,
            'restaurantId': restaurant.id,
            'restaurantName': restaurant.name,
            'category': item.category.name,
            'branchId': item.branch_id,
            'restaurantSlug': restaurant.slug,
            'menuItemId': item.id,
        })

    results.sort(key=lambda row: row['name'].lower())
    return results
