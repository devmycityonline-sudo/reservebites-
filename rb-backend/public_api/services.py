from django.db.models import Count, Q

from rb.customer_serializers import (
    normalize_service_type,
)
from rb.offer_services import build_branch_offer_badge_map
from rb.review_display import annotate_branch_review_stats, annotate_restaurant_review_stats
from public_api.search import build_search_match_metadata
from public_api.restaurant_filters import apply_discovery_filters

__all__ = [
    'apply_public_restaurant_filters',
    'branch_offer_badge_context',
    'get_public_marquee_categories',
    'get_public_branch_menu',
    'paginate_queryset',
    'public_branch_queryset',
    'public_restaurant_queryset',
    'build_search_match_metadata',
]


def branch_offer_badge_context(request, branches, *, default_service_type='delivery'):
    """Serializer context with per-branch offer badges for public restaurant cards."""
    service = request.query_params.get('order_mode') or request.query_params.get('service_type')
    service_type = normalize_service_type(service or default_service_type)
    badges = build_branch_offer_badge_map(branches, service_type=service_type)
    return {'branch_offer_badges': badges, 'offer_badge_service_type': service_type}


def paginate_queryset(request, queryset, default_size=20):
    try:
        page = max(1, int(request.query_params.get('page', 1)))
    except (TypeError, ValueError):
        page = 1
    try:
        page_size = min(100, max(1, int(request.query_params.get('page_size', default_size))))
    except (TypeError, ValueError):
        page_size = default_size
    total = queryset.count()
    start = (page - 1) * page_size
    return queryset[start : start + page_size], page, page_size, total


def public_branch_queryset():
    from rb.branch_querysets import exclude_warehouse_branches
    from rb.models import Branch

    return annotate_branch_review_stats(
        exclude_warehouse_branches(
            Branch.objects.filter(
                is_active=True,
                restaurant__is_active=True,
                restaurant__approval_status='approved',
            )
        )
        .select_related('restaurant', 'takeaway_settings', 'drive_through_settings')
        .prefetch_related('restaurant__branches')
    )


def public_restaurant_queryset():
    from rb.models import Restaurant

    return annotate_restaurant_review_stats(
        Restaurant.objects.filter(
            is_active=True,
            approval_status='approved',
        )
        .prefetch_related('branches')
    )


def apply_public_restaurant_filters(qs, params):
    return apply_discovery_filters(qs, params)


def get_public_branch_menu(branch):
    """Active categories with available items for the public branch menu endpoint.

    Prefetch is required to avoid N+1 queries on variants, addon groups, and options.
    """
    from django.db.models import Prefetch
    from menu.models import AddOnGroup, AddOnOption, MenuCategory, MenuItem, MenuItemVariant

    active_options = AddOnOption.objects.filter(is_active=True).order_by('sort_order', 'id')
    active_addon_groups = (
        AddOnGroup.objects.filter(is_active=True)
        .prefetch_related(Prefetch('options', queryset=active_options))
        .order_by('sort_order', 'id')
    )
    active_variants = MenuItemVariant.objects.filter(is_active=True).order_by('sort_order', 'id')
    # Prefetch only sellable items so category.items.all() does not re-query / leak unavailable rows.
    available_items = (
        MenuItem.objects.filter(
            branch=branch,
            is_active=True,
            is_available=True,
        )
        .select_related('category')
        .prefetch_related(
            Prefetch('variants', queryset=active_variants),
            Prefetch('addon_groups', queryset=active_addon_groups),
        )
        .order_by('sort_order', 'id')
    )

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
                filter=Q(
                    items__is_active=True,
                    items__is_available=True,
                    items__branch=branch,
                ),
                distinct=True,
            ),
        )
        .filter(available_item_count__gt=0)
        .prefetch_related(Prefetch('items', queryset=available_items))
        .order_by('sort_order', 'id')
    ).distinct()


def get_public_marquee_categories(*, city=None, limit=20):
    from django.db.models import OuterRef, Subquery

    from menu.models import MenuItem
    from rb.models import FoodCategory

    active_branch_filter = Q(
        branch_menu_categories__is_active=True,
        branch_menu_categories__is_disabled_by_admin=False,
        branch_menu_categories__branch__is_active=True,
        branch_menu_categories__branch__restaurant__is_active=True,
        branch_menu_categories__branch__restaurant__approval_status='approved',
    )
    if city:
        active_branch_filter &= (
            Q(branch_menu_categories__branch__city__icontains=city)
            | Q(branch_menu_categories__branch__restaurant__city__icontains=city)
            | Q(branch_menu_categories__branch__restaurant__locality__icontains=city)
        )

    # When CMS category image is blank, use a representative dish photo from that category.
    fallback_image = (
        MenuItem.objects.filter(
            category__food_category_id=OuterRef('pk'),
            category__is_active=True,
            category__is_disabled_by_admin=False,
            is_active=True,
            is_available=True,
        )
        .exclude(image='')
        .order_by('-is_featured', 'sort_order', 'id')
        .values('image')[:1]
    )

    cleaned_limit = max(1, min(int(limit or 20), 50))
    return (
        FoodCategory.objects.filter(is_disabled=False)
        .annotate(
            restaurant_count=Count(
                'branch_menu_categories__branch__restaurant_id',
                filter=active_branch_filter,
                distinct=True,
            ),
            fallback_image=Subquery(fallback_image),
        )
        .filter(restaurant_count__gt=0)
        .order_by('-restaurant_count', 'name')[:cleaned_limit]
    )
