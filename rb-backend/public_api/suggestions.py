"""Pre-search suggestion data: city cuisines and popular dishes (order-frequency proxy)."""

from __future__ import annotations

from collections import Counter

from django.core.cache import cache
from django.db.models import Q, Sum

SEARCH_SUGGESTIONS_CACHE_SECONDS = 60 * 60 * 6  # 6 hours — no real-time search analytics yet

COMPLETED_ORDER_STATUSES = ('delivered', 'completed', 'picked_up')


def _normalize_city(city: str | None) -> str:
    return (city or '').strip()


def _city_branch_filter(city: str):
    return (
        Q(city__icontains=city)
        | Q(restaurant__city__icontains=city)
        | Q(restaurant__locality__icontains=city)
    )


def _approved_branch_queryset():
    from rb.branch_querysets import exclude_warehouse_branches
    from rb.models import Branch

    return exclude_warehouse_branches(
        Branch.objects.filter(
            is_active=True,
            restaurant__is_active=True,
            restaurant__approval_status='approved',
        )
    ).select_related('restaurant')


def get_explore_cuisines_for_city(city: str | None, *, limit: int = 12) -> list[str]:
    """Distinct cuisine tags from approved restaurants in the city, most common first."""
    city = _normalize_city(city)
    qs = _approved_branch_queryset()
    if city:
        qs = qs.filter(_city_branch_filter(city))

    counter: Counter[str] = Counter()
    for branch in qs:
        for raw in branch.restaurant.cuisine_types or []:
            label = str(raw).strip()
            if label:
                counter[label] += 1

    if not counter and city:
        for branch in _approved_branch_queryset():
            for raw in branch.restaurant.cuisine_types or []:
                label = str(raw).strip()
                if label:
                    counter[label] += 1

    return [name for name, _ in counter.most_common(limit)]


def get_popular_dishes_for_city(city: str | None, *, limit: int = 6) -> list[str]:
    """
    Proxy for 'popular near you' — most-ordered menu item names in the city.
    No server-side search-term logging exists yet; order volume is the stand-in.
    """
    from rb.menu_item_name_display import canonical_menu_item_display_name
    from rb.order_models import OrderItem

    city = _normalize_city(city)
    qs = OrderItem.objects.filter(order__status__in=COMPLETED_ORDER_STATUSES)

    if city:
        qs = qs.filter(
            Q(order__branch__city__icontains=city)
            | Q(order__branch__restaurant__city__icontains=city)
            | Q(order__branch__restaurant__locality__icontains=city)
        )

    rows = (
        qs.values('menu_item_name')
        .annotate(order_count=Sum('quantity'))
        .order_by('-order_count', 'menu_item_name')[:limit]
    )
    names = [
        canonical_menu_item_display_name(row['menu_item_name'])
        for row in rows
        if row['menu_item_name']
    ]
    if names or not city:
        return _dedupe_preserve_order(names)

    rows = (
        OrderItem.objects.filter(order__status__in=COMPLETED_ORDER_STATUSES)
        .values('menu_item_name')
        .annotate(order_count=Sum('quantity'))
        .order_by('-order_count', 'menu_item_name')[:limit]
    )
    return _dedupe_preserve_order(
        [
            canonical_menu_item_display_name(row['menu_item_name'])
            for row in rows
            if row['menu_item_name']
        ]
    )


def _dedupe_preserve_order(names: list[str]) -> list[str]:
    seen: set[str] = set()
    out: list[str] = []
    for name in names:
        key = name.casefold()
        if key in seen:
            continue
        seen.add(key)
        out.append(name)
    return out


def get_search_suggestions(city: str | None) -> dict:
    city_key = _normalize_city(city).lower() or '__all__'
    cache_key = f'public_search_suggestions:{city_key}'
    cached = cache.get(cache_key)
    if cached is not None:
        return cached

    payload = {
        'city': _normalize_city(city) or None,
        'popular_near_you': get_popular_dishes_for_city(city),
        'explore_cuisines': get_explore_cuisines_for_city(city),
    }
    cache.set(cache_key, payload, SEARCH_SUGGESTIONS_CACHE_SECONDS)
    return payload
