"""Filtered menu-item discovery for delivery listing (dishes row)."""

from decimal import Decimal

from django.db.models import Avg, Case, Count, F, Prefetch, Q, Value, When

from menu.models import AddOnGroup, AddOnOption, MenuItem, MenuItemVariant
from public_api.restaurant_filters import (
    NON_PURE_VEG_FOOD_TYPES,
    PURE_VEG_FOOD_TYPES,
    _parse_cuisine_values,
    _truthy,
)
from public_api.services import public_branch_queryset

NON_VEG_FOOD_TYPES = NON_PURE_VEG_FOOD_TYPES

DISCOVERY_FILTER_KEYS = (
    'min_rating',
    'pure_veg',
    'max_menu_price',
    'max_avg_cost_for_two',
    'fast_delivery',
    'is_open_now',
    'is_open',
    'has_offers',
    'has_free_delivery',
    'has_non_veg',
    'cuisine',
    'search',
    'q',
)


def has_active_discovery_filters(params) -> bool:
    if _parse_cuisine_values(params):
        return True
    for key in DISCOVERY_FILTER_KEYS:
        if key in ('is_open', 'is_open_now', 'pure_veg', 'fast_delivery', 'has_offers', 'has_free_delivery', 'has_non_veg'):
            if _truthy(params.get(key)):
                return True
        elif params.get(key) not in (None, ''):
            return True
    return False


def _menu_item_prefetch_queryset():
    active_variants = MenuItemVariant.objects.filter(is_active=True).order_by('sort_order', 'id')
    active_addon_options = AddOnOption.objects.filter(is_active=True).order_by('sort_order', 'id')
    active_addon_groups = AddOnGroup.objects.filter(is_active=True).prefetch_related(
        Prefetch('options', queryset=active_addon_options),
    ).order_by('sort_order', 'id')
    return active_variants, active_addon_groups


def _base_menu_items_qs(branch_ids):
    active_variants, active_addon_groups = _menu_item_prefetch_queryset()
    return (
        MenuItem.objects.filter(
            is_active=True,
            is_available=True,
            branch_id__in=branch_ids,
            category__is_active=True,
            category__is_disabled_by_admin=False,
        )
        .filter(Q(category__food_category__isnull=True) | Q(category__food_category__is_disabled=False))
        .select_related('branch', 'branch__restaurant', 'category')
        .prefetch_related(
            Prefetch('variants', queryset=active_variants),
            Prefetch('addon_groups', queryset=active_addon_groups),
        )
        .annotate(
            restaurant_avg_rating=Avg(
                'branch__reviews__rating',
                filter=Q(branch__reviews__branch_id=F('branch_id')),
            ),
            restaurant_review_count=Count(
                'branch__reviews',
                filter=Q(branch__reviews__branch_id=F('branch_id')),
                distinct=True,
            ),
        )
    )


def _apply_item_level_filters(qs, params):
    max_price_raw = params.get('max_menu_price')
    if max_price_raw not in (None, ''):
        try:
            max_price = Decimal(str(max_price_raw))
            qs = qs.filter(base_price__lte=max_price)
        except (TypeError, ValueError, ArithmeticError):
            pass

    if _truthy(params.get('pure_veg')):
        qs = qs.filter(food_type__in=PURE_VEG_FOOD_TYPES)  # MenuItem.is_veg

    if _truthy(params.get('has_non_veg')):
        qs = qs.filter(food_type__in=NON_VEG_FOOD_TYPES)

    term = (params.get('q') or params.get('search') or '').strip()
    if len(term) >= 2:
        qs = qs.filter(
            Q(name__icontains=term)
            | Q(description__icontains=term)
            | Q(category__name__icontains=term)
        ).annotate(
            name_rank=Case(
                When(name__iexact=term, then=Value(0)),
                When(name__istartswith=term, then=Value(1)),
                default=Value(2),
            ),
        )
    return qs, term


def _order_menu_items(qs, params, *, trending: bool, search_term: str):
    if search_term:
        return qs.order_by('name_rank', 'name', 'id')
    if trending:
        return qs.order_by('-is_featured', '-id')

    sort = (params.get('sort') or 'relevance').lower()
    if sort == 'rating':
        return qs.order_by('-restaurant_avg_rating', 'name', 'id')
    if sort in ('cost_low', 'costlow'):
        return qs.order_by('base_price', 'name', 'id')
    if sort in ('cost_high', 'costhigh'):
        return qs.order_by('-base_price', 'name', 'id')
    if sort == 'fastest':
        return qs.order_by('prep_time_minutes', 'name', 'id')
    return qs.order_by('-is_featured', 'name', 'id')


def discover_public_menu_items(params, *, limit: int = 24):
    """
    Return delivery-eligible menu items from branches matching discovery filters.
    Uses the same branch-level filters as the public restaurant list.
    """
    from public_api.restaurant_filters import apply_discovery_filters

    branches_qs = apply_discovery_filters(public_branch_queryset(), params)
    branch_ids = list(branches_qs.values_list('id', flat=True))
    if not branch_ids:
        return MenuItem.objects.none()

    qs = _base_menu_items_qs(branch_ids)
    qs, search_term = _apply_item_level_filters(qs, params)
    trending = not has_active_discovery_filters(params)
    qs = _order_menu_items(qs, params, trending=trending, search_term=search_term)
    return qs[: max(1, min(limit, 50))]
