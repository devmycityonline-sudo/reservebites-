from django.db.models import Count, Q

from rb.customer_serializers import (
    filter_branches_by_menu_category,
    filter_branches_by_service_type,
    get_public_menu_categories_for_branch,
)
from rb.review_display import annotate_branch_review_stats, annotate_restaurant_review_stats
from public_api.search import build_search_match_metadata, filter_branches_by_search, order_branches_by_search_relevance

__all__ = [
    'apply_public_restaurant_filters',
    'get_public_marquee_categories',
    'get_public_branch_menu',
    'paginate_queryset',
    'public_branch_queryset',
    'public_restaurant_queryset',
    'build_search_match_metadata',
]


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
    if city := params.get('city'):
        qs = qs.filter(
            Q(city__icontains=city)
            | Q(restaurant__city__icontains=city)
            | Q(restaurant__locality__icontains=city)
        )

    if search := params.get('search'):
        qs = filter_branches_by_search(qs, search)
        qs = order_branches_by_search_relevance(qs, search)

    if cuisine := params.get('cuisine'):
        qs = qs.filter(restaurant__cuisine_types__icontains=cuisine)

    service = params.get('order_mode') or params.get('service_type')
    if service:
        qs = filter_branches_by_service_type(qs, service)

    if category := params.get('category'):
        qs = filter_branches_by_menu_category(qs, category)

    if price_range := params.get('price_range'):
        qs = qs.filter(restaurant__price_range=price_range)

    if str(params.get('pure_veg', '')).lower() == 'true':
        qs = qs.filter(restaurant__cuisine_types__icontains='veg')

    if str(params.get('is_open', '')).lower() == 'true':
        # Filter in Python after fetch would be expensive; keep queryset broad for now.
        pass

    return qs.order_by('restaurant__name', 'name')


def get_public_branch_menu(branch):
    return get_public_menu_categories_for_branch(branch)


def get_public_marquee_categories(*, city=None, limit=20):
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

    cleaned_limit = max(1, min(int(limit or 20), 50))
    return (
        FoodCategory.objects.annotate(
            restaurant_count=Count(
                'branch_menu_categories__branch__restaurant_id',
                filter=active_branch_filter,
                distinct=True,
            ),
        )
        .filter(restaurant_count__gt=0)
        .order_by('-restaurant_count', 'name')[:cleaned_limit]
    )
