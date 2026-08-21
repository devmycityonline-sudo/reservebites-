import datetime
import re
from decimal import Decimal
from zoneinfo import ZoneInfo

from django.conf import settings
from django.db.models import Q
from django.utils import timezone
from rest_framework import serializers

from menu.models import AddOnGroup, AddOnOption, MenuCategory, MenuItem, MenuItemVariant
from rb.models import Branch, CustomerAddress, Restaurant, Table
from rb.branch_querysets import (
    is_order_eligible_branch,
    pick_order_eligible_branch,
    validate_branch_allows_orders,
)
from rb.order_models import Cart, CartItem, Order, OrderItem, OrderStatusLog
from rb.review_display import read_avg_rating, read_review_count

from rb.branch_settings_services import get_branch_delivery_fee

IST = ZoneInfo('Asia/Kolkata')

COD_PAYMENT_METHODS = {'cod', 'cash'}
ONLINE_PAYMENT_METHODS = {'upi', 'card', 'online'}
CART_MAX_ITEM_QUANTITY = getattr(settings, 'CART_MAX_ITEM_QUANTITY', 20)

SERVICE_TYPE_ALIASES = {
    'dine-in': 'dine_in',
    'dine_in': 'dine_in',
    'drive-through': 'drive_through',
    'drive_through': 'drive_through',
    'delivery': 'delivery',
    'takeaway': 'takeaway',
}


def normalize_service_type(value: str) -> str:
    cleaned = (value or '').strip().lower().replace('-', '_')
    return SERVICE_TYPE_ALIASES.get(cleaned, cleaned)


def filter_branches_by_service_type(qs, service_type: str):
    """Keep branches that offer the requested service."""
    normalized = normalize_service_type(service_type)
    if not normalized:
        return qs

    if normalized == 'takeaway':
        return qs.filter(
            accepts_takeaway=True,
            restaurant__service_types__contains=['takeaway'],
        )

    qs = qs.exclude(
        Q(restaurant__service_types=[]) | Q(restaurant__service_types__isnull=True)
    )
    qs = qs.filter(restaurant__service_types__contains=[normalized])

    if normalized == 'drive_through':
        return qs.filter(drive_through_settings__is_enabled=True)

    return qs


def filter_branches_by_menu_category(qs, category: str):
    """Branches with an enabled menu category matching the name and at least one sellable item."""
    from menu.public_category_filters import filter_branches_by_menu_category as _filter

    return _filter(qs, category)


def get_public_menu_categories_for_branch(branch):
    """Active categories with at least one available menu item (customer/kiosk menus)."""
    from django.db.models import Count

    from menu.public_category_filters import sellable_menu_item_q

    return (
        MenuCategory.objects.filter(
            branch=branch,
            is_active=True,
            is_disabled_by_admin=False,
        )
        .filter(Q(food_category__isnull=True) | Q(food_category__is_disabled=False))
        .annotate(
            available_item_count=Count(
                'items',
                filter=sellable_menu_item_q(prefix='items') & Q(items__branch=branch),
                distinct=True,
            ),
        )
        .filter(available_item_count__gt=0)
        .prefetch_related('items__variants', 'items__addon_groups__options')
        .order_by('sort_order', 'id')
    ).distinct()


def _absolute_media_url(request, path_or_url):
    if not path_or_url:
        return None
    value = str(path_or_url).strip()
    if not value:
        return None
    from rb.media_url_utils import build_media_absolute_url

    return build_media_absolute_url(request, value) or None


def _absolute_media_url_list(request, paths):
    if not paths:
        return []
    return [
        url
        for path in paths
        if path and (url := _absolute_media_url(request, path))
    ]


def _restaurant_cover_image(restaurant, request=None):
    for candidate in (restaurant.banner, restaurant.logo):
        url = _absolute_media_url(request, candidate)
        if url:
            return url
    for gallery in (restaurant.restaurant_gallery, restaurant.food_gallery):
        if gallery:
            url = _absolute_media_url(request, gallery[0])
            if url:
                return url
    return None


def _is_branch_open(branch):
    """Check if branch is open now using India local time and operating_hours JSON."""
    from rb.operating_hours_utils import is_open_now
    from rb.restaurant_closure_utils import is_restaurant_temporarily_closed

    if not branch or not branch.is_active:
        return False

    if is_restaurant_temporarily_closed(branch.restaurant):
        return False

    hours_map = branch.operating_hours or {}
    if not hours_map:
        hours_map = branch.restaurant.operating_hours or {}
    if not hours_map:
        return True

    now = timezone.now().astimezone(IST)
    return is_open_now(hours_map, now)


class PublicBranchSerializer(serializers.ModelSerializer):
    is_open_now = serializers.SerializerMethodField()

    class Meta:
        model = Branch
        fields = [
            'id', 'name', 'city', 'address', 'address_line1',
            'phone', 'google_maps_link', 'operating_hours',
            'is_active', 'is_primary', 'is_open_now',
            'walkin_qr_token',
        ]

    def get_is_open_now(self, obj):
        return _is_branch_open(obj)


class PublicRestaurantCardSerializer(serializers.ModelSerializer):
    """Lightweight serializer for homepage restaurant cards."""
    primary_branch = serializers.SerializerMethodField()
    is_open_now = serializers.SerializerMethodField()
    avg_rating = serializers.SerializerMethodField()
    review_count = serializers.SerializerMethodField()
    cover_image = serializers.SerializerMethodField()
    branch_count = serializers.SerializerMethodField()
    logo = serializers.SerializerMethodField()
    banner = serializers.SerializerMethodField()

    class Meta:
        model = Restaurant
        fields = [
            'id', 'name', 'slug', 'logo', 'banner', 'cover_image',
            'cuisine_types', 'service_types', 'price_range',
            'avg_cost_for_two', 'city', 'locality',
            'primary_branch', 'branch_count', 'is_open_now', 'avg_rating', 'review_count',
        ]

    def get_cover_image(self, obj):
        return _restaurant_cover_image(obj, self.context.get('request'))

    def get_logo(self, obj):
        return _absolute_media_url(self.context.get('request'), obj.logo)

    def get_banner(self, obj):
        return _absolute_media_url(self.context.get('request'), obj.banner)

    def get_primary_branch(self, obj):
        branch = self._get_primary_branch(obj)
        if branch:
            return {'id': branch.id, 'name': branch.name, 'city': branch.city, 'address': branch.address}
        return None

    def get_branch_count(self, obj):
        return sum(1 for branch in obj.branches.all() if is_order_eligible_branch(branch))

    def get_is_open_now(self, obj):
        branch = self._get_primary_branch(obj)
        return _is_branch_open(branch) if branch else False

    def get_avg_rating(self, obj):
        return read_avg_rating(obj)

    def get_review_count(self, obj):
        return read_review_count(obj)

    def _get_primary_branch(self, obj):
        return pick_order_eligible_branch(obj.branches.all())


class PublicRestaurantBranchCardSerializer(serializers.ModelSerializer):
    """One listing card per active branch — same restaurant name, branch-specific location."""
    id = serializers.IntegerField(source='restaurant.id', read_only=True)
    name = serializers.CharField(source='restaurant.name', read_only=True)
    slug = serializers.CharField(source='restaurant.slug', read_only=True)
    logo = serializers.SerializerMethodField()
    banner = serializers.SerializerMethodField()
    cover_image = serializers.SerializerMethodField()
    cuisine_types = serializers.JSONField(source='restaurant.cuisine_types', read_only=True)
    service_types = serializers.JSONField(source='restaurant.service_types', read_only=True)
    price_range = serializers.CharField(source='restaurant.price_range', read_only=True)
    avg_cost_for_two = serializers.IntegerField(source='restaurant.avg_cost_for_two', read_only=True, allow_null=True)
    city = serializers.CharField(source='restaurant.city', read_only=True)
    locality = serializers.SerializerMethodField()
    branch_id = serializers.IntegerField(source='id', read_only=True)
    branch_name = serializers.CharField(source='name', read_only=True)
    branch_city = serializers.CharField(source='city', read_only=True)
    branch_address = serializers.SerializerMethodField()
    accepts_takeaway = serializers.BooleanField(read_only=True)
    is_temporarily_closed = serializers.SerializerMethodField()
    temporarily_closed_until = serializers.SerializerMethodField()
    primary_branch = serializers.SerializerMethodField()
    branch_count = serializers.SerializerMethodField()
    is_open_now = serializers.SerializerMethodField()
    avg_rating = serializers.SerializerMethodField()
    review_count = serializers.SerializerMethodField()
    offer_badge = serializers.SerializerMethodField()
    outlet_type = serializers.CharField(source='restaurant.outlet_type', read_only=True, allow_blank=True)
    pure_veg = serializers.SerializerMethodField()
    branch_latitude = serializers.DecimalField(
        source='latitude', max_digits=10, decimal_places=7, read_only=True, allow_null=True,
    )
    branch_longitude = serializers.DecimalField(
        source='longitude', max_digits=10, decimal_places=7, read_only=True, allow_null=True,
    )
    created_at = serializers.DateTimeField(source='restaurant.created_at', read_only=True)

    class Meta:
        model = Branch
        fields = [
            'id', 'name', 'slug', 'logo', 'banner', 'cover_image',
            'cuisine_types', 'service_types', 'price_range',
            'avg_cost_for_two', 'city', 'locality',
            'branch_id', 'branch_name', 'branch_city', 'branch_address',
            'accepts_takeaway',
            'is_temporarily_closed', 'temporarily_closed_until',
            'primary_branch', 'branch_count', 'is_open_now', 'avg_rating', 'review_count',
            'offer_badge', 'outlet_type', 'pure_veg',
            'branch_latitude', 'branch_longitude', 'created_at',
        ]

    def get_pure_veg(self, obj):
        outlet = (getattr(obj.restaurant, 'outlet_type', None) or '').strip().lower()
        if outlet == 'pure_veg':
            return True
        if outlet in ('non_veg', 'both'):
            return False
        return None

    def get_offer_badge(self, obj):
        badges = self.context.get('branch_offer_badges')
        if badges is not None:
            return badges.get(obj.id)

        from rb.offer_services import get_branch_offer_badge

        service_type = self.context.get('offer_badge_service_type', 'delivery')
        return get_branch_offer_badge(obj, service_type=service_type)

    def get_cover_image(self, obj):
        return _restaurant_cover_image(obj.restaurant, self.context.get('request'))

    def get_logo(self, obj):
        return _absolute_media_url(self.context.get('request'), obj.restaurant.logo)

    def get_banner(self, obj):
        return _absolute_media_url(self.context.get('request'), obj.restaurant.banner)

    def get_locality(self, obj):
        return obj.city or obj.address_line1 or obj.restaurant.locality or obj.restaurant.city

    def get_branch_address(self, obj):
        return obj.address_line1 or obj.address or ''

    def get_is_temporarily_closed(self, obj):
        from rb.restaurant_closure_utils import is_restaurant_temporarily_closed

        return is_restaurant_temporarily_closed(obj.restaurant)

    def get_temporarily_closed_until(self, obj):
        restaurant = obj.restaurant
        if not restaurant.is_temporarily_closed:
            return None
        return restaurant.temporarily_closed_until

    def get_primary_branch(self, obj):
        return {'id': obj.id, 'name': obj.name, 'city': obj.city, 'address': obj.address}

    def get_branch_count(self, obj):
        return sum(1 for branch in obj.restaurant.branches.all() if branch.is_active)

    def get_is_open_now(self, obj):
        return _is_branch_open(obj)

    def get_avg_rating(self, obj):
        return read_avg_rating(obj)

    def get_review_count(self, obj):
        return read_review_count(obj)


def get_primary_branch_for_restaurant(restaurant):
    return pick_order_eligible_branch(restaurant.branches.all())


class RestaurantFavoriteAddSerializer(serializers.Serializer):
    restaurant_id = serializers.IntegerField()

    def validate_restaurant_id(self, value):
        try:
            return Restaurant.objects.get(
                id=value,
                is_active=True,
                approval_status='approved',
            )
        except Restaurant.DoesNotExist:
            raise serializers.ValidationError('Restaurant not found.')


class PublicRestaurantDetailSerializer(serializers.ModelSerializer):
    """Full detail for restaurant page."""
    branches = serializers.SerializerMethodField()
    is_open_now = serializers.SerializerMethodField()
    is_temporarily_closed = serializers.SerializerMethodField()
    temporarily_closed_until = serializers.SerializerMethodField()
    avg_rating = serializers.SerializerMethodField()
    review_count = serializers.SerializerMethodField()
    cover_image = serializers.SerializerMethodField()
    logo = serializers.SerializerMethodField()
    banner = serializers.SerializerMethodField()
    restaurant_gallery = serializers.SerializerMethodField()
    food_gallery = serializers.SerializerMethodField()
    menu_gallery = serializers.SerializerMethodField()

    class Meta:
        model = Restaurant
        fields = [
            'id', 'name', 'slug', 'description', 'logo', 'banner', 'cover_image',
            'cuisine_types', 'service_types', 'price_range',
            'avg_cost_for_two', 'city', 'locality', 'address_line1',
            'operating_hours', 'seating_capacity', 'seating_type',
            'delivery_radius_km', 'delivery_type',
            'restaurant_gallery', 'food_gallery', 'menu_gallery',
            'branches', 'is_open_now', 'is_temporarily_closed', 'temporarily_closed_until',
            'avg_rating', 'review_count',
        ]

    def get_branches(self, obj):
        eligible = [branch for branch in obj.branches.all() if is_order_eligible_branch(branch)]
        return PublicBranchSerializer(eligible, many=True, context=self.context).data

    def get_is_open_now(self, obj):
        branches = [branch for branch in obj.branches.all() if is_order_eligible_branch(branch)]
        primary = next((branch for branch in branches if branch.is_primary), None)
        branch = primary or (branches[0] if branches else None)
        return _is_branch_open(branch) if branch else False

    def get_is_temporarily_closed(self, obj):
        from rb.restaurant_closure_utils import is_restaurant_temporarily_closed

        return is_restaurant_temporarily_closed(obj)

    def get_temporarily_closed_until(self, obj):
        if not obj.is_temporarily_closed:
            return None
        return obj.temporarily_closed_until

    def get_cover_image(self, obj):
        return _restaurant_cover_image(obj, self.context.get('request'))

    def get_logo(self, obj):
        return _absolute_media_url(self.context.get('request'), obj.logo)

    def get_banner(self, obj):
        return _absolute_media_url(self.context.get('request'), obj.banner)

    def get_restaurant_gallery(self, obj):
        return _absolute_media_url_list(self.context.get('request'), obj.restaurant_gallery)

    def get_food_gallery(self, obj):
        return _absolute_media_url_list(self.context.get('request'), obj.food_gallery)

    def get_menu_gallery(self, obj):
        return _absolute_media_url_list(self.context.get('request'), obj.menu_gallery)

    def get_avg_rating(self, obj):
        return read_avg_rating(obj)

    def get_review_count(self, obj):
        return read_review_count(obj)


class PublicAddOnOptionSerializer(serializers.ModelSerializer):
    class Meta:
        model = AddOnOption
        fields = ['id', 'name', 'price']


class PublicAddOnGroupSerializer(serializers.ModelSerializer):
    options = PublicAddOnOptionSerializer(many=True)

    class Meta:
        model = AddOnGroup
        fields = ['id', 'name', 'is_required', 'min_select', 'max_select', 'options']


class PublicMenuItemVariantSerializer(serializers.ModelSerializer):
    class Meta:
        model = MenuItemVariant
        fields = ['id', 'name', 'price', 'is_default']


class PublicMenuItemSerializer(serializers.ModelSerializer):
    variants = PublicMenuItemVariantSerializer(many=True)
    addon_groups = PublicAddOnGroupSerializer(many=True)
    combo_components = serializers.SerializerMethodField()
    base_price = serializers.SerializerMethodField()
    discounted_price = serializers.SerializerMethodField()
    image = serializers.SerializerMethodField()

    class Meta:
        model = MenuItem
        fields = [
            'id', 'name', 'slug', 'description', 'image',
            'food_type', 'item_type', 'base_price', 'discount_percent', 'discounted_price',
            'is_available', 'is_featured', 'prep_time_minutes', 'calories',
            'tags', 'variants', 'addon_groups', 'combo_components',
        ]

    def get_image(self, obj):
        return _absolute_media_url(self.context.get('request'), obj.image) or ''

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
    items = serializers.SerializerMethodField()
    image = serializers.SerializerMethodField()

    class Meta:
        model = MenuCategory
        fields = ['id', 'name', 'slug', 'description', 'image', 'sort_order', 'items']

    def get_image(self, obj):
        return _absolute_media_url(self.context.get('request'), obj.image) or ''

    def get_items(self, obj):
        from menu.public_category_filters import sellable_menu_item_q

        items = obj.items.filter(
            sellable_menu_item_q(),
            branch_id=obj.branch_id,
        ).prefetch_related(
            'variants', 'addon_groups__options',
            'combo_components__component_item', 'combo_components__variant',
        )
        return PublicMenuItemSerializer(items, many=True).data


class CartItemReadSerializer(serializers.ModelSerializer):
    menu_item_name = serializers.CharField(source='menu_item.name', read_only=True)
    menu_item_image = serializers.SerializerMethodField()
    menu_category = serializers.IntegerField(source='menu_item.category_id', read_only=True)
    item_type = serializers.CharField(source='menu_item.item_type', read_only=True)
    combo_components = serializers.SerializerMethodField()
    variant_name = serializers.CharField(source='variant.name', read_only=True, allow_null=True)
    addon_labels = serializers.SerializerMethodField()
    unit_price = serializers.SerializerMethodField()
    item_total = serializers.SerializerMethodField()

    class Meta:
        model = CartItem
        fields = [
            'id', 'menu_item', 'menu_item_name', 'menu_item_image', 'menu_category',
            'item_type', 'combo_components',
            'variant', 'variant_name', 'quantity',
            'selected_addons', 'addon_labels', 'special_instructions',
            'unit_price', 'item_total',
        ]

    def get_menu_item_image(self, obj):
        if not obj.menu_item_id:
            return ''
        return _absolute_media_url(self.context.get('request'), obj.menu_item.image) or ''

    def get_addon_labels(self, obj):
        if not obj.selected_addons:
            return []
        options = AddOnOption.objects.filter(id__in=obj.selected_addons)
        by_id = {opt.id: opt for opt in options}
        labels = []
        for addon_id in obj.selected_addons:
            opt = by_id.get(addon_id)
            if opt:
                labels.append(f'{opt.name} (+₹{opt.price})')
        return labels

    def get_combo_components(self, obj):
        from menu.serializers import public_combo_components_payload

        if not obj.menu_item_id:
            return []
        return public_combo_components_payload(obj.menu_item)

    def get_unit_price(self, obj):
        from menu.combo_services import get_menu_item_unit_price, money

        if obj.variant_id:
            return str(money(obj.variant.price))
        return str(get_menu_item_unit_price(obj.menu_item))

    def get_item_total(self, obj):
        from menu.combo_services import get_menu_item_unit_price, money

        if obj.variant_id:
            price = money(obj.variant.price)
        else:
            price = get_menu_item_unit_price(obj.menu_item)
        addons_total = Decimal('0')
        if obj.selected_addons:
            addons_total = sum(
                (opt.price for opt in AddOnOption.objects.filter(id__in=obj.selected_addons)),
                Decimal('0'),
            )
        return str(money((price + money(addons_total)) * obj.quantity))


class CartReadSerializer(serializers.ModelSerializer):
    items = CartItemReadSerializer(many=True, read_only=True)
    subtotal = serializers.SerializerMethodField()
    delivery_fee = serializers.SerializerMethodField()
    packaging_fee = serializers.SerializerMethodField()
    platform_fee = serializers.SerializerMethodField()
    tax_amount = serializers.SerializerMethodField()
    total_amount = serializers.SerializerMethodField()
    tax_unavailable = serializers.SerializerMethodField()
    tax_error = serializers.SerializerMethodField()
    item_count = serializers.SerializerMethodField()
    restaurant = serializers.SerializerMethodField()

    class Meta:
        model = Cart
        fields = [
            'id', 'branch', 'service_type', 'restaurant',
            'items', 'item_count',
            'subtotal', 'delivery_fee', 'packaging_fee', 'platform_fee',
            'tax_amount', 'total_amount',
            'tax_unavailable', 'tax_error',
            'updated_at',
        ]

    def _subtotal(self, obj):
        from menu.combo_services import get_menu_item_unit_price

        total = Decimal('0')
        for item in obj.items.all():
            price = item.variant.price if item.variant else get_menu_item_unit_price(item.menu_item)
            addons = Decimal('0')
            if item.selected_addons:
                addons = sum(opt.price for opt in AddOnOption.objects.filter(id__in=item.selected_addons))
            total += (price + addons) * item.quantity
        return total

    def get_subtotal(self, obj):
        from menu.combo_services import money

        return str(money(self._subtotal(obj)))

    def get_delivery_fee(self, obj):
        if obj.service_type != 'delivery':
            return '0.00'
        return str(get_branch_delivery_fee(obj.branch))

    def _engine_tax(self, obj):
        """Cache engine preview on the serializer instance for this cart."""
        cache_key = f'cart_tax_{obj.pk}_{obj.updated_at}'
        if getattr(self, '_tax_preview_key', None) == cache_key:
            return self._tax_preview_result

        from rb.tax_engine import MissingTaxCategoryError, compute_order_tax
        from rb.tax_services import build_tax_lines_from_order_item_dicts

        result = {
            'ok': True,
            'tax_amount': Decimal('0'),
            'total_amount': Decimal('0'),
            'packaging_fee': Decimal('0'),
            'platform_fee': Decimal('0'),
            'error': None,
        }
        # Empty / new cart has no branch yet (FK null) — skip tax engine.
        if obj.branch is None:
            result['total_amount'] = self._subtotal(obj)
            self._tax_preview_key = cache_key
            self._tax_preview_result = result
            return result

        try:
            lines = []
            for item in obj.items.select_related('menu_item', 'variant').all():
                from rb.takeaway_services import compute_takeaway_line_item

                lines.append(
                    compute_takeaway_line_item(
                        item.menu_item,
                        item.variant,
                        list(item.selected_addons or []),
                        item.quantity,
                    )
                )
            delivery_fee = (
                get_branch_delivery_fee(obj.branch) if obj.service_type == 'delivery' else Decimal('0')
            )
            restaurant = getattr(obj.branch, 'restaurant', None)
            branch_state = getattr(obj.branch, 'state', None) or getattr(
                restaurant, 'state', None
            )
            tax = compute_order_tax(
                lines=build_tax_lines_from_order_item_dicts(lines),
                delivery_fee=delivery_fee,
                branch_state=branch_state,
                restaurant_gstin=getattr(restaurant, 'gst_number', '') or '',
            )
            result = {
                'ok': True,
                'tax_amount': tax.tax_amount,
                'total_amount': tax.total_amount,
                'packaging_fee': tax.packaging_fee,
                'platform_fee': tax.platform_fee,
                'error': None,
            }
        except MissingTaxCategoryError as exc:
            result = {
                'ok': False,
                'tax_amount': Decimal('0'),
                'total_amount': self._subtotal(obj) + (
                    get_branch_delivery_fee(obj.branch) if obj.service_type == 'delivery' else Decimal('0')
                ),
                'packaging_fee': Decimal('0'),
                'platform_fee': Decimal('0'),
                'error': str(exc),
            }

        self._tax_preview_key = cache_key
        self._tax_preview_result = result
        return result

    def get_packaging_fee(self, obj):
        preview = self._engine_tax(obj)
        return str(preview['packaging_fee'].quantize(Decimal('0.01')))

    def get_platform_fee(self, obj):
        preview = self._engine_tax(obj)
        return str(preview['platform_fee'].quantize(Decimal('0.01')))

    def get_tax_amount(self, obj):
        preview = self._engine_tax(obj)
        return str(preview['tax_amount'].quantize(Decimal('0.01')))

    def get_total_amount(self, obj):
        preview = self._engine_tax(obj)
        if preview['ok']:
            return str(preview['total_amount'].quantize(Decimal('0.01')))
        # Tax unavailable: show subtotal + delivery only (never invent GST)
        sub = self._subtotal(obj)
        fee = get_branch_delivery_fee(obj.branch) if obj.service_type == 'delivery' else Decimal('0')
        return str((sub + fee).quantize(Decimal('0.01')))

    def get_tax_unavailable(self, obj):
        return not self._engine_tax(obj)['ok']

    def get_tax_error(self, obj):
        return self._engine_tax(obj)['error']

    def get_item_count(self, obj):
        return obj.items.count()

    def get_restaurant(self, obj):
        if obj.branch:
            r = obj.branch.restaurant
            request = self.context.get('request')
            return {
                'id': r.id,
                'name': r.name,
                'slug': r.slug,
                'logo': _absolute_media_url(request, r.logo),
                'city': r.city or '',
                'branch_city': obj.branch.city or '',
                'branch_latitude': (
                    float(obj.branch.latitude) if obj.branch.latitude is not None else None
                ),
                'branch_longitude': (
                    float(obj.branch.longitude) if obj.branch.longitude is not None else None
                ),
                'branch_delivery_radius_km': obj.branch.delivery_radius_km,
                'delivery_radius_km': r.delivery_radius_km,
            }
        return None


class AddToCartSerializer(serializers.Serializer):
    branch_id = serializers.IntegerField()
    menu_item_id = serializers.IntegerField()
    variant_id = serializers.IntegerField(required=False, allow_null=True)
    quantity = serializers.IntegerField(
        min_value=1,
        max_value=CART_MAX_ITEM_QUANTITY,
        default=1,
    )
    selected_addons = serializers.ListField(child=serializers.IntegerField(), required=False, default=list)
    special_instructions = serializers.CharField(required=False, allow_blank=True, default='')
    service_type = serializers.ChoiceField(
        choices=['delivery', 'dine_in', 'takeaway', 'drive_through'],
        default='delivery',
    )

    def validate(self, attrs):
        from menu.combo_services import get_unavailable_combo_component_names, is_combo_item

        try:
            branch = Branch.objects.get(id=attrs['branch_id'], is_active=True)
        except Branch.DoesNotExist:
            raise serializers.ValidationError({'branch_id': 'Branch not found or inactive.'})

        validate_branch_allows_orders(branch)

        from rb.restaurant_closure_utils import is_restaurant_temporarily_closed

        if is_restaurant_temporarily_closed(branch.restaurant):
            raise serializers.ValidationError(
                {'branch_id': 'This restaurant is temporarily closed. You can browse the menu, but ordering is unavailable right now.'}
            )

        try:
            item = MenuItem.objects.prefetch_related(
                'combo_components__component_item',
                'variants',
            ).get(
                id=attrs['menu_item_id'], branch=branch, is_active=True, is_available=True
            )
        except MenuItem.DoesNotExist:
            raise serializers.ValidationError({'menu_item_id': 'Item not available at this branch.'})

        from menu.sellability import UNPRICED_STANDARD_ITEM_MESSAGE, standard_item_is_orderable

        if not is_combo_item(item) and not standard_item_is_orderable(item):
            raise serializers.ValidationError({'menu_item_id': UNPRICED_STANDARD_ITEM_MESSAGE})

        variant = None
        if is_combo_item(item):
            if attrs.get('variant_id'):
                raise serializers.ValidationError({'variant_id': 'Combo items do not support variants.'})
            if attrs.get('selected_addons'):
                raise serializers.ValidationError({'selected_addons': 'Combo items do not support add-ons.'})
            unavailable = get_unavailable_combo_component_names(item)
            if unavailable:
                raise serializers.ValidationError({
                    'menu_item_id': (
                        f'"{item.name}" is unavailable: {", ".join(unavailable)} is out of stock.'
                    ),
                })
        elif attrs.get('variant_id'):
            try:
                variant = MenuItemVariant.objects.get(id=attrs['variant_id'], item=item, is_active=True)
            except MenuItemVariant.DoesNotExist:
                raise serializers.ValidationError({'variant_id': 'Variant not found.'})

        attrs['branch'] = branch
        attrs['menu_item'] = item
        attrs['variant'] = variant
        return attrs

    def save(self, user):
        cart, _ = Cart.objects.get_or_create(user=user)

        if cart.branch_id and cart.branch_id != self.validated_data['branch'].id:
            cart.items.all().delete()

        cart.branch = self.validated_data['branch']
        cart.service_type = self.validated_data['service_type']
        cart.save(update_fields=['branch', 'service_type', 'updated_at'])

        existing = None
        desired_addons = sorted(self.validated_data.get('selected_addons', []))
        for cart_item in cart.items.filter(
            menu_item=self.validated_data['menu_item'],
            variant=self.validated_data['variant'],
        ):
            if sorted(cart_item.selected_addons or []) == desired_addons:
                existing = cart_item
                break

        if existing:
            next_qty = existing.quantity + self.validated_data['quantity']
            if next_qty > CART_MAX_ITEM_QUANTITY:
                raise serializers.ValidationError(
                    {
                        'quantity': (
                            f'Maximum {CART_MAX_ITEM_QUANTITY} of this item per order.'
                        )
                    }
                )
            existing.quantity = next_qty
            if self.validated_data.get('special_instructions'):
                existing.special_instructions = self.validated_data['special_instructions']
            existing.save(update_fields=['quantity', 'special_instructions'])
        else:
            CartItem.objects.create(
                cart=cart,
                menu_item=self.validated_data['menu_item'],
                variant=self.validated_data['variant'],
                quantity=self.validated_data['quantity'],
                selected_addons=self.validated_data.get('selected_addons', []),
                special_instructions=self.validated_data.get('special_instructions', ''),
            )
        return cart


class OrderItemSerializer(serializers.ModelSerializer):
    tax_category_name = serializers.SerializerMethodField()

    class Meta:
        model = OrderItem
        fields = [
            'id', 'menu_item', 'menu_item_name', 'variant_name',
            'quantity', 'unit_price', 'addons_snapshot', 'components_snapshot',
            'addons_total', 'item_total', 'special_instructions',
            'hsn_sac_code', 'tax_category_name', 'taxable_value',
            'undiscounted_taxable_value', 'line_discount_amount',
            'tax_reducing_discount', 'discount_funded_by',
            'cgst_percent', 'sgst_percent', 'igst_percent', 'cess_percent',
            'cgst_amount', 'sgst_amount', 'igst_amount', 'cess_amount', 'tax_amount',
            'tax_liable_entity',
        ]

    def get_tax_category_name(self, obj):
        cat = getattr(obj, 'tax_category', None)
        return cat.name if cat else ''


class OrderStatusLogSerializer(serializers.ModelSerializer):
    class Meta:
        model = OrderStatusLog
        fields = ['old_status', 'new_status', 'changed_at']


class OrderSerializer(serializers.ModelSerializer):
    items = OrderItemSerializer(many=True, read_only=True)
    status_logs = OrderStatusLogSerializer(many=True, read_only=True)
    estimated_loyalty_points = serializers.SerializerMethodField()
    restaurant_name = serializers.CharField(source='restaurant.name', read_only=True)
    restaurant_logo = serializers.SerializerMethodField()
    branch_name = serializers.CharField(source='branch.name', read_only=True)
    branch_address = serializers.SerializerMethodField()
    delivery_agent_assigned = serializers.SerializerMethodField()
    delivery_address_label = serializers.SerializerMethodField()
    delivery_address_text = serializers.SerializerMethodField()
    delivery_agent_name = serializers.SerializerMethodField()
    delivery_agent_phone = serializers.SerializerMethodField()
    delivery_agent_vehicle = serializers.SerializerMethodField()

    def get_restaurant_logo(self, obj):
        return _absolute_media_url(self.context.get('request'), obj.restaurant.logo)

    class Meta:
        model = Order
        fields = [
            'id', 'order_number',
            'restaurant', 'restaurant_name', 'restaurant_logo',
            'branch', 'branch_name', 'branch_address',
            'service_type', 'status', 'payment_status', 'payment_method',
            'subtotal', 'discount_amount', 'loyalty_points_redeemed', 'loyalty_discount_amount',
            'delivery_fee', 'packaging_fee', 'platform_fee', 'tax_amount',
            'taxable_value', 'cgst_amount', 'sgst_amount', 'igst_amount', 'cess_amount',
            'is_inter_state_tax', 'invoice_number', 'invoice_financial_year',
            'restaurant_gstin_snapshot', 'platform_gstin_snapshot',
            'restaurant_taxable_value', 'restaurant_cgst_amount', 'restaurant_sgst_amount',
            'restaurant_igst_amount', 'restaurant_cess_amount', 'restaurant_tax_amount',
            'platform_taxable_value', 'platform_cgst_amount', 'platform_sgst_amount',
            'platform_igst_amount', 'platform_cess_amount', 'platform_tax_amount',
            'total_amount',
            'delivery_address', 'delivery_address_label', 'delivery_address_text',
            'delivery_instructions', 'estimated_delivery_minutes',
            'table_number', 'number_of_guests',
            'special_instructions', 'estimated_ready_at',
            'delivery_agent_assigned', 'delivery_agent_name', 'delivery_agent_phone',
            'delivery_agent_vehicle', 'assigned_at', 'picked_up_at', 'delivered_at',
            'cancelled_reason', 'rejection_reason',
            'items', 'status_logs', 'estimated_loyalty_points', 'created_at', 'updated_at',
        ]

    def get_estimated_loyalty_points(self, obj):
        if not obj.user_id:
            return 0
        from rb.loyalty_services import estimate_points_for_order

        return estimate_points_for_order(obj, obj.user)

    def get_branch_address(self, obj):
        branch = obj.branch
        if not branch:
            return ''
        parts = [branch.address_line1, branch.city, branch.state, branch.pincode]
        return ', '.join(p for p in parts if p)

    def get_delivery_agent_assigned(self, obj):
        return obj.delivery_agent_id is not None

    def get_delivery_address_label(self, obj):
        addr = obj.delivery_address
        return addr.get_label_display() if addr else ''

    def get_delivery_address_text(self, obj):
        addr = obj.delivery_address
        return addr.full_address if addr else ''

    def get_delivery_agent_name(self, obj):
        if not obj.delivery_agent_id:
            return ''
        return obj.delivery_agent.full_name or obj.delivery_agent.username

    def get_delivery_agent_phone(self, obj):
        if not obj.delivery_agent_id:
            return ''
        return obj.delivery_agent.phone or ''

    def get_delivery_agent_vehicle(self, obj):
        if not obj.delivery_agent_id:
            return ''
        profile = getattr(obj.delivery_agent, 'delivery_profile', None)
        if not profile:
            return ''
        return profile.vehicle_type or ''


class PlaceOrderSerializer(serializers.Serializer):
    idempotency_key = serializers.CharField(max_length=64)
    service_type = serializers.ChoiceField(choices=['delivery', 'dine_in'])
    payment_method = serializers.CharField(default='cash')
    special_instructions = serializers.CharField(required=False, allow_blank=True, default='')
    offer_code = serializers.CharField(required=False, allow_blank=True, default='')
    loyalty_points_to_redeem = serializers.IntegerField(required=False, min_value=0, default=0)

    delivery_address_id = serializers.IntegerField(required=False, allow_null=True)
    delivery_instructions = serializers.CharField(required=False, allow_blank=True, default='')

    table_number = serializers.CharField(required=False, allow_blank=True, default='')
    number_of_guests = serializers.IntegerField(required=False, allow_null=True)

    def validate_table_number(self, value):
        value = (value or '').strip()
        if not value:
            return value

        user = self.context['request'].user
        try:
            cart = Cart.objects.get(user=user)
        except Cart.DoesNotExist:
            return value
        if not cart.branch_id:
            return value

        table = Table.objects.filter(
            branch=cart.branch,
            table_number=value,
            is_active=True,
        ).first()
        if table is None:
            return value
        if table.merge_group_id and not table.is_merge_primary:
            primary = Table.objects.filter(
                merge_group_id=table.merge_group_id,
                is_merge_primary=True,
                is_active=True,
            ).first()
            if primary:
                return primary.table_number
        return value

    def _cart_offer_context(self, cart):
        menu_item_ids = []
        category_ids = []
        for cart_item in cart.items.select_related('menu_item').all():
            menu_item_ids.append(cart_item.menu_item_id)
            if cart_item.menu_item.category_id:
                category_ids.append(cart_item.menu_item.category_id)
        return menu_item_ids, category_ids

    def validate(self, attrs):
        from rb.offer_models import Offer
        from rb.offer_services import validate_offer_for_checkout
        from rb.takeaway_services import find_existing_idempotent_order

        user = self.context['request'].user
        existing = find_existing_idempotent_order(user, attrs.get('idempotency_key'))
        if existing:
            attrs['existing_order'] = existing
            return attrs

        try:
            cart = Cart.objects.prefetch_related(
                'items__menu_item', 'items__variant'
            ).select_related('branch__restaurant').get(user=user)
        except Cart.DoesNotExist:
            raise serializers.ValidationError('Cart is empty.')

        if not cart.items.exists():
            raise serializers.ValidationError('Cart is empty.')

        if not cart.branch:
            raise serializers.ValidationError('No branch selected in cart.')

        validate_branch_allows_orders(cart.branch, field='branch')

        from rb.saas_billing_guards import validate_branch_live_ops_for_customer_order

        validate_branch_live_ops_for_customer_order(cart.branch)

        from rb.restaurant_closure_utils import is_restaurant_temporarily_closed

        if is_restaurant_temporarily_closed(cart.branch.restaurant):
            raise serializers.ValidationError(
                'This restaurant is temporarily closed. Ordering is unavailable right now.'
            )

        from rb.takeaway_services import resolve_variant, validate_menu_item_for_branch

        unavailable = []
        for cart_item in cart.items.select_related('menu_item', 'variant').all():
            menu_item, err = validate_menu_item_for_branch(cart.branch_id, cart_item.menu_item_id)
            if err:
                if menu_item is None:
                    raise serializers.ValidationError({'unavailable_items': [{'message': err}]})
                unavailable.append({'menu_item_id': cart_item.menu_item_id, 'message': err})
                continue
            from menu.combo_services import get_unavailable_combo_component_names, is_combo_item

            if is_combo_item(menu_item):
                component_names = get_unavailable_combo_component_names(menu_item)
                if component_names:
                    unavailable.append({
                        'menu_item_id': cart_item.menu_item_id,
                        'message': (
                            f'"{menu_item.name}" is unavailable: '
                            f'{", ".join(component_names)} is out of stock.'
                        ),
                    })
                continue
            if cart_item.variant_id:
                _variant, verr = resolve_variant(menu_item, cart_item.variant_id)
                if verr:
                    unavailable.append({'menu_item_id': cart_item.menu_item_id, 'message': verr})
        if unavailable:
            raise serializers.ValidationError({'unavailable_items': unavailable})

        if attrs['service_type'] == 'delivery':
            phone_digits = re.sub(r'\D', '', getattr(user, 'phone', None) or '')
            if len(phone_digits) > 10:
                phone_digits = phone_digits[-10:]
            if len(phone_digits) != 10 or phone_digits[0] not in '6789':
                raise serializers.ValidationError({
                    'phone': (
                        'A valid 10-digit Indian mobile number is required for delivery orders. '
                        'Please add your phone number to continue.'
                    ),
                })
            if not attrs.get('delivery_address_id'):
                raise serializers.ValidationError({'delivery_address_id': 'Required for delivery.'})
            try:
                attrs['delivery_address'] = CustomerAddress.objects.get(
                    id=attrs['delivery_address_id'], user=user
                )
            except CustomerAddress.DoesNotExist:
                raise serializers.ValidationError({'delivery_address_id': 'Address not found.'})
            from rb.delivery_zone_services import validate_delivery_address_zone

            zone_error = validate_delivery_address_zone(
                attrs['delivery_address'],
                cart.branch,
                cart.branch.restaurant,
            )
            if zone_error:
                raise serializers.ValidationError({'delivery_address_id': zone_error})
        else:
            attrs['delivery_address'] = None

        offer_code = (attrs.get('offer_code') or '').strip()
        attrs['offer'] = None
        attrs['offer_discount'] = Decimal('0')
        attrs['offer_free_delivery'] = False
        attrs['loyalty_points_to_redeem'] = int(attrs.get('loyalty_points_to_redeem') or 0)
        attrs['loyalty_discount'] = Decimal('0')

        if offer_code:
            offer = Offer.objects.filter(
                restaurant_id=cart.branch.restaurant_id,
                code__iexact=offer_code,
            ).first()
            if not offer:
                raise serializers.ValidationError({'offer_code': 'Invalid offer code.'})

            subtotal = Decimal('0')
            for cart_item in cart.items.select_related('menu_item', 'variant').all():
                from menu.combo_services import get_menu_item_unit_price

                unit_price = (
                    cart_item.variant.price
                    if cart_item.variant
                    else get_menu_item_unit_price(cart_item.menu_item)
                )
                addons_total = Decimal('0')
                if cart_item.selected_addons:
                    addons_total = sum(
                        opt.price for opt in AddOnOption.objects.filter(id__in=cart_item.selected_addons)
                    )
                subtotal += (unit_price + addons_total) * cart_item.quantity

            delivery_fee = (
                get_branch_delivery_fee(cart.branch)
                if attrs['service_type'] == 'delivery'
                else Decimal('0')
            )
            menu_item_ids, category_ids = self._cart_offer_context(cart)
            result = validate_offer_for_checkout(
                offer,
                user=user,
                subtotal=subtotal,
                delivery_fee=delivery_fee,
                cart_menu_item_ids=menu_item_ids,
                cart_category_ids=category_ids,
                cart_items=cart.items.select_related('menu_item').all(),
                service_type=attrs['service_type'],
                branch_id=cart.branch_id,
                offer_code=offer_code,
            )
            if not result['valid']:
                raise serializers.ValidationError({
                    'offer_code': result.get('message') or result['errors'][0],
                })

            attrs['offer'] = offer
            attrs['offer_discount'] = result['discount_amount']
            attrs['offer_free_delivery'] = result['free_delivery']

        subtotal, order_items_data = self._build_order_items_data(cart)
        delivery_fee = (
            get_branch_delivery_fee(cart.branch)
            if attrs['service_type'] == 'delivery'
            else Decimal('0')
        )
        from rb.tax_engine import MissingTaxCategoryError, compute_order_tax
        from rb.tax_services import build_tax_lines_from_order_item_dicts

        customer_state = None
        addr = attrs.get('delivery_address')
        if addr is not None:
            customer_state = getattr(addr, 'state', None)
        try:
            from rb.takeaway_services import discount_pools_from_offer

            rest_disc, plat_disc = discount_pools_from_offer(
                attrs.get('offer'), attrs['offer_discount']
            )
            tax_preview = compute_order_tax(
                lines=build_tax_lines_from_order_item_dicts(order_items_data),
                restaurant_funded_discount=rest_disc,
                platform_funded_discount=plat_disc,
                delivery_fee=delivery_fee,
                branch_state=getattr(cart.branch, 'state', None)
                or getattr(cart.branch.restaurant, 'state', None),
                customer_state=customer_state,
                restaurant_gstin=getattr(cart.branch.restaurant, 'gst_number', '') or '',
            )
        except MissingTaxCategoryError as exc:
            raise serializers.ValidationError({'tax': str(exc)}) from exc
        payable = tax_preview.total_amount
        if payable < 0:
            payable = Decimal('0')

        if attrs['loyalty_points_to_redeem'] > 0:
            from rb.loyalty_services import LoyaltyRedemptionError, validate_loyalty_redemption

            try:
                attrs['loyalty_discount'] = validate_loyalty_redemption(
                    user,
                    attrs['loyalty_points_to_redeem'],
                    payable,
                )
            except LoyaltyRedemptionError as exc:
                raise serializers.ValidationError({'loyalty_points_to_redeem': exc.message}) from exc

        attrs['cart'] = cart

        restaurant = cart.branch.restaurant
        min_order = restaurant.minimum_order_amount or Decimal('0')
        if min_order > 0:
            subtotal_for_min, _ = self._build_order_items_data(cart)
            if subtotal_for_min < min_order:
                raise serializers.ValidationError({
                    'cart': f'Minimum order amount is ₹{min_order.quantize(Decimal("0.01"))}.',
                })

        payment_method = (attrs.get('payment_method') or 'cash').strip().lower()
        if (
            payment_method not in COD_PAYMENT_METHODS
            and not self.context.get('allow_online_payment')
        ):
            raise serializers.ValidationError({
                'payment_method': 'Online payments must use the checkout payment flow.',
            })

        return attrs

    def _build_order_items_data(self, cart):
        from menu.combo_services import (
            build_order_components_snapshot,
            get_combo_unit_price,
            get_menu_item_unit_price,
            is_combo_item,
        )

        subtotal = Decimal('0')
        order_items_data = []

        for cart_item in cart.items.select_related('menu_item', 'variant').all():
            if is_combo_item(cart_item.menu_item):
                from menu.combo_services import money

                unit_price = get_combo_unit_price(cart_item.menu_item)
                components_snapshot = build_order_components_snapshot(cart_item.menu_item)
                item_total = money(unit_price * cart_item.quantity)
                subtotal += item_total
                order_items_data.append({
                    'menu_item': cart_item.menu_item,
                    'variant': None,
                    'menu_item_name': cart_item.menu_item.name,
                    'variant_name': '',
                    'quantity': cart_item.quantity,
                    'unit_price': unit_price,
                    'addons_snapshot': [],
                    'addons_total': Decimal('0'),
                    'components_snapshot': components_snapshot,
                    'item_total': item_total,
                    'special_instructions': cart_item.special_instructions,
                })
                continue

            from menu.combo_services import money

            unit_price = (
                money(cart_item.variant.price)
                if cart_item.variant
                else get_menu_item_unit_price(cart_item.menu_item)
            )
            addons_total = Decimal('0')
            addons_snapshot = []

            if cart_item.selected_addons:
                for opt in AddOnOption.objects.filter(id__in=cart_item.selected_addons):
                    addons_total += opt.price
                    addons_snapshot.append({'name': opt.name, 'price': str(money(opt.price))})

            addons_total = money(addons_total)
            item_total = money((unit_price + addons_total) * cart_item.quantity)
            subtotal += item_total

            order_items_data.append({
                'menu_item': cart_item.menu_item,
                'variant': cart_item.variant,
                'menu_item_name': cart_item.menu_item.name,
                'variant_name': cart_item.variant.name if cart_item.variant else '',
                'quantity': cart_item.quantity,
                'unit_price': unit_price,
                'addons_snapshot': addons_snapshot,
                'addons_total': addons_total,
                'components_snapshot': None,
                'item_total': item_total,
                'special_instructions': cart_item.special_instructions,
            })

        return subtotal, order_items_data

    def compute_total_amount(self, validated_data) -> Decimal:
        cart = validated_data['cart']
        service_type = validated_data['service_type']
        _, order_items_data = self._build_order_items_data(cart)
        delivery_fee = (
            get_branch_delivery_fee(cart.branch)
            if service_type == 'delivery'
            else Decimal('0')
        )
        discount_amount = validated_data.get('offer_discount', Decimal('0'))
        loyalty_discount = validated_data.get('loyalty_discount', Decimal('0'))
        from rb.tax_engine import MissingTaxCategoryError, compute_order_tax
        from rb.tax_services import build_tax_lines_from_order_item_dicts

        customer_state = None
        addr = validated_data.get('delivery_address')
        if addr is not None:
            customer_state = getattr(addr, 'state', None)
        try:
            from rb.takeaway_services import discount_pools_from_offer

            rest_disc, plat_disc = discount_pools_from_offer(
                validated_data.get('offer'), discount_amount
            )
            # Loyalty funding is a PRODUCT CONFIG flag (default platform), not a silent hardcode.
            # See LoyaltyProgramConfig.discount_funded_by / TODO.md — pending business decision.
            from rb.loyalty_config_services import get_loyalty_discount_funded_by

            if get_loyalty_discount_funded_by() == 'restaurant':
                rest_disc = rest_disc + loyalty_discount
            else:
                plat_disc = plat_disc + loyalty_discount
            tax = compute_order_tax(
                lines=build_tax_lines_from_order_item_dicts(order_items_data),
                restaurant_funded_discount=rest_disc,
                platform_funded_discount=plat_disc,
                delivery_fee=delivery_fee,
                branch_state=getattr(cart.branch, 'state', None)
                or getattr(cart.branch.restaurant, 'state', None),
                customer_state=customer_state,
                restaurant_gstin=getattr(cart.branch.restaurant, 'gst_number', '') or '',
            )
            return tax.total_amount
        except MissingTaxCategoryError as exc:
            raise serializers.ValidationError({'tax': str(exc)}) from exc

    def create(self, validated_data):
        from django.db import transaction

        if validated_data.get('existing_order'):
            return validated_data['existing_order']

        user = self.context['request'].user
        cart = validated_data['cart']
        service_type = validated_data['service_type']

        subtotal, order_items_data = self._build_order_items_data(cart)

        delivery_fee = (
            get_branch_delivery_fee(cart.branch)
            if service_type == 'delivery'
            else Decimal('0')
        )
        discount_amount = validated_data.get('offer_discount', Decimal('0'))
        loyalty_discount = validated_data.get('loyalty_discount', Decimal('0'))
        loyalty_points = validated_data.get('loyalty_points_to_redeem', 0)
        offer = validated_data.get('offer')
        from rb.takeaway_services import discount_pools_from_offer

        # Loyalty funding is a PRODUCT CONFIG flag (default platform), not a silent hardcode.
        # See LoyaltyProgramConfig.discount_funded_by / TODO.md — pending business decision.
        from rb.loyalty_config_services import get_loyalty_discount_funded_by

        rest_disc, plat_disc = discount_pools_from_offer(offer, discount_amount)
        if get_loyalty_discount_funded_by() == 'restaurant':
            rest_disc = rest_disc + loyalty_discount
        else:
            plat_disc = plat_disc + loyalty_discount

        from rb.tax_engine import MissingTaxCategoryError, compute_order_tax
        from rb.tax_services import (
            apply_tax_line_to_order_item,
            apply_tax_result_to_order,
            build_tax_lines_from_order_item_dicts,
        )
        from rb.tax_engine import mark_tax_versions_used

        customer_state = None
        delivery_address = validated_data.get('delivery_address')
        if delivery_address is not None:
            customer_state = getattr(delivery_address, 'state', None)
        branch_state = getattr(cart.branch, 'state', None) or getattr(
            cart.branch.restaurant, 'state', None
        )
        try:
            tax_result = compute_order_tax(
                lines=build_tax_lines_from_order_item_dicts(order_items_data),
                restaurant_funded_discount=rest_disc,
                platform_funded_discount=plat_disc,
                delivery_fee=delivery_fee,
                branch_state=branch_state,
                customer_state=customer_state,
                restaurant_gstin=getattr(cart.branch.restaurant, 'gst_number', '') or '',
            )
        except MissingTaxCategoryError as exc:
            raise serializers.ValidationError({'tax': str(exc.messages[0] if getattr(exc, 'messages', None) else exc)}) from exc

        tax_amount = tax_result.tax_amount
        total_amount = tax_result.total_amount
        subtotal = tax_result.subtotal
        combined_discount = rest_disc + plat_disc

        offer = validated_data.get('offer')
        payment_status = self.context.get('payment_status', Order.PaymentStatus.PENDING)
        send_notifications = self.context.get('send_notifications', True)

        from rb.loyalty_services import redeem_loyalty_points
        from rb.takeaway_services import (
            allocate_dine_in_token_number,
            create_customer_app_order_notifications,
            log_order_status_change,
        )

        token_number = (
            allocate_dine_in_token_number(cart.branch)
            if service_type == 'dine_in'
            else None
        )

        from rb.tax_engine import allocate_next_invoice_number, indian_financial_year

        invoice_number = allocate_next_invoice_number(cart.branch)
        invoice_fy = indian_financial_year()
        with transaction.atomic():
            order = Order.objects.create(
                user=user,
                restaurant=cart.branch.restaurant,
                branch=cart.branch,
                service_type=service_type,
                subtotal=subtotal,
                discount_amount=combined_discount,
                offer=offer,
                offer_code=offer.code if offer else '',
                loyalty_points_redeemed=loyalty_points,
                loyalty_discount_amount=loyalty_discount,
                delivery_fee=delivery_fee,
                tax_amount=tax_amount,
                total_amount=total_amount,
                invoice_number=invoice_number,
                invoice_financial_year=invoice_fy,
            )
            apply_tax_result_to_order(order, tax_result, assign_invoice=False)
            # Preserve loyalty split in discount fields
            order.discount_amount = discount_amount
            order.loyalty_discount_amount = loyalty_discount
            order.loyalty_points_redeemed = loyalty_points
            if delivery_address is not None:
                order.delivery_address = delivery_address
            order.payment_method = validated_data.get('payment_method', 'cash')
            order.payment_status = payment_status
            order.special_instructions = validated_data.get('special_instructions', '')
            order.token_number = token_number
            order.save()

            created_items = []
            from menu.combo_tax_lines import (
                component_tax_lines_for_order_index,
                enrich_components_snapshot_with_tax,
                group_item_tax_lines,
            )

            item_tax_lines = [line for line in tax_result.lines if not line.is_fee]
            grouped_tax_lines = group_item_tax_lines(item_tax_lines)
            for order_index, (item_data, tax_line) in enumerate(zip(order_items_data, grouped_tax_lines)):
                components_snapshot = item_data.get('components_snapshot')
                comp_lines = component_tax_lines_for_order_index(item_tax_lines, order_index)
                if comp_lines and components_snapshot:
                    components_snapshot = enrich_components_snapshot_with_tax(
                        components_snapshot,
                        comp_lines,
                    )
                oi = OrderItem.objects.create(
                    order=order,
                    menu_item=item_data['menu_item'],
                    variant=item_data.get('variant'),
                    menu_item_name=item_data['menu_item_name'],
                    variant_name=item_data.get('variant_name', ''),
                    quantity=item_data['quantity'],
                    unit_price=item_data['unit_price'],
                    addons_snapshot=item_data.get('addons_snapshot', []),
                    addons_total=item_data.get('addons_total', 0),
                    components_snapshot=components_snapshot,
                    item_total=item_data['item_total'],
                    special_instructions=item_data.get('special_instructions', ''),
                )
                apply_tax_line_to_order_item(oi, tax_line)
                oi.save()
                created_items.append(oi)
            mark_tax_versions_used([line.tax_version_id for line in tax_result.lines])

            # Fields that were on the original create() but applied after tax snapshot
            order.delivery_instructions = validated_data.get('delivery_instructions', '')
            order.table_number = validated_data.get('table_number', '')
            order.number_of_guests = validated_data.get('number_of_guests')
            order.idempotency_key = validated_data['idempotency_key']
            order.order_number = order.order_number or ''
            if not order.order_number:
                from rb.takeaway_services import generate_takeaway_order_number

                order.order_number = generate_takeaway_order_number(cart.branch)
            order.save()

            if offer:
                from rb.offer_services import apply_offer_redemption_at_checkout

                apply_offer_redemption_at_checkout(offer, user, order)

            if loyalty_points > 0:
                redeem_loyalty_points(
                    user,
                    points_to_redeem=loyalty_points,
                    idempotency_key=validated_data['idempotency_key'],
                    order=order,
                )

            cart.items.all().delete()
            cart.branch = None
            cart.save(update_fields=['branch', 'updated_at'])

        log_order_status_change(order, '', Order.Status.PENDING, changed_by=user)
        if send_notifications:
            create_customer_app_order_notifications(order)

        return order
