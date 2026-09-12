"""Discovery listing filters for public branch restaurant cards."""

from decimal import Decimal

from django.db.models import Avg, Case, F, FloatField, IntegerField, Min, OuterRef, Q, Subquery, Value, When
from django.db.models.expressions import RawSQL
from django.db.models.functions import Coalesce
from django.utils import timezone

from menu.models import MenuItem
from rb.customer_serializers import normalize_service_type
from rb.ordering_availability import _is_branch_open
from rb.offer_models import Offer
from rb.offer_schedule_utils import filter_offers_active_now
from rb.offer_services import (
    build_branch_offer_badge_map,
    offer_applies_to_service,
    offer_is_available_at_branch,
)

FAST_DELIVERY_MAX_MINUTES = 30
DEFAULT_PREP_MINUTES = 30
# Branches without coordinates sort after geo-ranked results.
MISSING_DISTANCE_KM = 9999.0
NON_PURE_VEG_FOOD_TYPES = (
    MenuItem.FoodType.NON_VEG,
    MenuItem.FoodType.EGG,
)
PURE_VEG_FOOD_TYPES = (
    MenuItem.FoodType.VEG,
    MenuItem.FoodType.JAIN,
    MenuItem.FoodType.VEGAN,
)


def _truthy(value) -> bool:
    return str(value or '').lower() in ('1', 'true', 'yes')


def _parse_coord(value):
    if value in (None, ''):
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _branch_haversine_distance_sql(table: str, lat: float, lng: float) -> RawSQL:
    return RawSQL(
        f"""(
            6371 * acos(
                least(
                    1.0,
                    greatest(
                        -1.0,
                        cos(radians(%s)) * cos(radians(`{table}`.`latitude`))
                        * cos(radians(`{table}`.`longitude`) - radians(%s))
                        + sin(radians(%s)) * sin(radians(`{table}`.`latitude`))
                    )
                )
            )
        )""",
        (lat, lng, lat),
        output_field=FloatField(),
    )


def annotate_branch_distance_km(qs, lat: float, lng: float):
    """Haversine distance (km) from customer coords to branch pin.

    ``distance_km`` is NULL when the branch has no coordinates (never a sentinel in API).
    ``distance_sort_km`` uses MISSING_DISTANCE_KM only for SQL ordering.
    """
    from rb.models import Branch

    table = Branch._meta.db_table
    haversine = _branch_haversine_distance_sql(table, lat, lng)
    qs = qs.annotate(
        distance_km=Case(
            When(latitude__isnull=False, longitude__isnull=False, then=haversine),
            default=None,
            output_field=FloatField(),
        ),
    )
    return qs.annotate(
        distance_sort_km=Coalesce(
            F('distance_km'),
            Value(MISSING_DISTANCE_KM),
            output_field=FloatField(),
        ),
    )


def _parse_cuisine_values(params) -> list[str]:
    """Support comma-separated or repeated cuisine query params (OR within selection)."""
    raw_values: list[str] = []
    getlist = getattr(params, 'getlist', None)
    if callable(getlist):
        raw_values.extend(params.getlist('cuisine'))
    elif cuisine := params.get('cuisine'):
        raw_values.append(cuisine)

    cuisines: list[str] = []
    for raw in raw_values:
        for part in str(raw).split(','):
            cleaned = part.strip()
            if cleaned and cleaned not in cuisines:
                cuisines.append(cleaned)
    return cuisines


def filter_branches_pure_veg(qs):
    """
    Restaurant-level Pure Veg for browse/search cards.

    Product behavior (dual-level with dish discover/search):
    - Include outlets flagged outlet_type=pure_veg
    - Also include mixed restaurants that still offer veg/jain/vegan dishes
      (customers can order veg from them; dish results use food_type separately)
    """
    candidate_ids = qs.values_list('id', flat=True)
    veg_branch_ids = (
        MenuItem.objects.filter(
            is_active=True,
            is_available=True,
            food_type__in=PURE_VEG_FOOD_TYPES,
            branch_id__in=candidate_ids,
        )
        .values_list('branch_id', flat=True)
        .distinct()
    )
    return qs.filter(
        Q(id__in=veg_branch_ids) | Q(restaurant__outlet_type='pure_veg')
    ).distinct()


def filter_branches_by_max_menu_price(qs, max_price: int):
    affordable_branch_ids = (
        MenuItem.objects.filter(
            is_active=True,
            is_available=True,
            branch_id__in=qs.values('id'),
        )
        .values('branch_id')
        .annotate(min_price=Min('base_price'))
        .filter(min_price__lte=Decimal(max_price))
        .values_list('branch_id', flat=True)
    )
    return qs.filter(id__in=affordable_branch_ids)


def filter_branches_with_non_veg(qs):
    """Branches with at least one active non-veg or egg menu item."""
    branch_ids = (
        MenuItem.objects.filter(
            is_active=True,
            is_available=True,
            food_type__in=NON_PURE_VEG_FOOD_TYPES,
            branch_id__in=qs.values('id'),
        )
        .values_list('branch_id', flat=True)
        .distinct()
    )
    if not branch_ids:
        return qs.none()
    return qs.filter(id__in=branch_ids)


def filter_branches_with_free_delivery(qs, *, service_type: str = 'delivery'):
    """Branches with an active FREE_DELIVERY offer right now."""
    normalized = normalize_service_type(service_type)
    now = timezone.now()
    restaurant_ids = qs.values_list('restaurant_id', flat=True).distinct()
    offers_qs = Offer.objects.filter(
        restaurant_id__in=restaurant_ids,
        is_active=True,
        show_on_page=True,
        type=Offer.OfferType.FREE_DELIVERY,
        start_date__lte=now,
        end_date__gte=now,
    )
    offers = [o for o in offers_qs if offer_applies_to_service(o, normalized)]
    offers = filter_offers_active_now(offers, now)

    branches_by_restaurant: dict[int, list] = {}
    for branch in qs:
        branches_by_restaurant.setdefault(branch.restaurant_id, []).append(branch)

    branch_ids: set[int] = set()
    for offer in offers:
        for branch in branches_by_restaurant.get(offer.restaurant_id, []):
            if offer_is_available_at_branch(offer, branch.id):
                branch_ids.add(branch.id)

    if not branch_ids:
        return qs.none()
    return qs.filter(id__in=branch_ids)


def filter_branches_by_cuisines(qs, cuisines: list[str]):
    if not cuisines:
        return qs
    cuisine_q = Q()
    for cuisine in cuisines:
        cuisine_q |= Q(restaurant__cuisine_types__icontains=cuisine)
    return qs.filter(cuisine_q)


def _branch_avg_prep_subquery():
    return (
        MenuItem.objects.filter(
            branch_id=OuterRef('pk'),
            is_active=True,
            is_available=True,
        )
        .values('branch_id')
        .annotate(avg=Avg('prep_time_minutes'))
        .values('avg')[:1]
    )


def _branch_min_menu_price_subquery():
    return (
        MenuItem.objects.filter(
            branch_id=OuterRef('pk'),
            is_active=True,
            is_available=True,
        )
        .values('branch_id')
        .annotate(min_price=Min('base_price'))
        .values('min_price')[:1]
    )


def _annotate_branch_sort_cost(qs):
    """Prefer restaurant avg_cost_for_two; fall back to cheapest active menu item."""
    from django.db.models import DecimalField

    return qs.annotate(
        sort_cost=Coalesce(
            'restaurant__avg_cost_for_two',
            Subquery(_branch_min_menu_price_subquery(), output_field=DecimalField(max_digits=10, decimal_places=2)),
            Value(Decimal('999999.00')),
            output_field=DecimalField(max_digits=10, decimal_places=2),
        ),
    )


def _annotate_branch_avg_prep(qs):
    return qs.annotate(
        branch_avg_prep=Coalesce(
            Subquery(_branch_avg_prep_subquery(), output_field=FloatField()),
            Value(float(DEFAULT_PREP_MINUTES), output_field=FloatField()),
        ),
    )


def filter_branches_fast_delivery(qs, max_minutes: int = FAST_DELIVERY_MAX_MINUTES):
    return _annotate_branch_avg_prep(qs).filter(branch_avg_prep__lte=float(max_minutes))


def filter_branches_open_now(qs):
    open_ids = [branch.id for branch in qs if _is_branch_open(branch)]
    if not open_ids:
        return qs.none()
    return qs.filter(id__in=open_ids)


def filter_branches_with_offers(qs, *, service_type: str = 'delivery'):
    branches = list(qs)
    if not branches:
        return qs.none()
    badge_map = build_branch_offer_badge_map(branches, service_type=normalize_service_type(service_type))
    offer_ids = [branch_id for branch_id, label in badge_map.items() if label]
    if not offer_ids:
        return qs.none()
    return qs.filter(id__in=offer_ids)


def _annotate_premium_listing_rank(qs):
    """Premium partners rank above standard listings when boost is active."""
    now = timezone.now()
    premium_active = Q(restaurant__listing_tier='premium') & (
        Q(restaurant__listing_boost_until__isnull=True)
        | Q(restaurant__listing_boost_until__gt=now)
    )
    return qs.annotate(
        _premium_listing_rank=Case(
            When(premium_active, then=Value(1)),
            default=Value(0),
            output_field=IntegerField(),
        ),
    )


def apply_public_restaurant_sort(
    qs,
    sort_value: str | None,
    *,
    has_search: bool = False,
    has_distance: bool = False,
):
    """
    Apply explicit sort. Default `relevance`:
    - with search: keep text match rank, then distance, then rating
    - without search: nearest + highest rated (not alphabetical dump)
    Premium listing partners are boosted on default/relevance sorts only.
    """
    sort = (sort_value or 'relevance').lower()
    boost_relevance = sort in ('', 'relevance')
    if boost_relevance:
        qs = _annotate_premium_listing_rank(qs)
        premium_prefix = ['-_premium_listing_rank']
    else:
        premium_prefix = []

    if sort == 'rating':
        return qs.order_by(*premium_prefix, '-review_avg', 'restaurant__name', 'name')
    if sort in ('cost_low', 'costlow'):
        return _annotate_branch_sort_cost(qs).order_by(*premium_prefix, 'sort_cost', 'restaurant__name', 'name')
    if sort in ('cost_high', 'costhigh'):
        return _annotate_branch_sort_cost(qs).order_by(*premium_prefix, '-sort_cost', 'restaurant__name', 'name')
    if sort == 'fastest':
        return _annotate_branch_avg_prep(qs).order_by(*premium_prefix, 'branch_avg_prep', 'restaurant__name', 'name')
    if sort == 'distance' and has_distance:
        return qs.order_by('distance_sort_km', '-review_avg', 'restaurant__name', 'name')

    # relevance (default)
    if has_search:
        order = [*premium_prefix, '-search_rank']
        if has_distance:
            order.append('distance_sort_km')
        order.extend(['-review_avg', 'restaurant__name', 'name'])
        return qs.order_by(*order)

    if has_distance:
        return qs.order_by(*premium_prefix, 'distance_sort_km', '-review_avg', 'restaurant__name', 'name')
    return qs.order_by(*premium_prefix, '-review_avg', 'restaurant__name', 'name')


def apply_discovery_filters(qs, params):
    """
    Apply listing discovery filters with AND semantics.
    Returns queryset; open/offer filters may evaluate branch rows in Python.
    """
    if city := params.get('city'):
        qs = qs.filter(
            Q(city__icontains=city)
            | Q(restaurant__city__icontains=city)
            | Q(restaurant__locality__icontains=city)
        )

    search = (params.get('search') or '').strip()
    has_search = bool(search)
    if has_search:
        from public_api.search import filter_branches_by_search, order_branches_by_search_relevance

        qs = filter_branches_by_search(qs, search)
        qs = order_branches_by_search_relevance(qs, search)

    cuisines = _parse_cuisine_values(params)
    if cuisines:
        qs = filter_branches_by_cuisines(qs, cuisines)

    service = params.get('order_mode') or params.get('service_type')
    if service:
        from rb.customer_serializers import filter_branches_by_service_type

        qs = filter_branches_by_service_type(qs, service)

    if category := params.get('category'):
        from rb.customer_serializers import filter_branches_by_menu_category

        qs = filter_branches_by_menu_category(qs, category)

    if price_range := params.get('price_range'):
        qs = qs.filter(restaurant__price_range=price_range)

    min_rating_raw = params.get('min_rating')
    if min_rating_raw not in (None, ''):
        try:
            min_rating = float(min_rating_raw)
            qs = qs.filter(review_avg__gte=min_rating)
        except (TypeError, ValueError):
            pass

    if _truthy(params.get('pure_veg')):
        qs = filter_branches_pure_veg(qs)

    max_menu_price_raw = params.get('max_menu_price')
    if max_menu_price_raw not in (None, ''):
        try:
            qs = filter_branches_by_max_menu_price(qs, int(max_menu_price_raw))
        except (TypeError, ValueError):
            pass

    max_avg_cost_raw = params.get('max_avg_cost_for_two')
    if max_avg_cost_raw not in (None, ''):
        try:
            qs = qs.filter(restaurant__avg_cost_for_two__lte=int(max_avg_cost_raw))
        except (TypeError, ValueError):
            pass

    if _truthy(params.get('fast_delivery')):
        qs = filter_branches_fast_delivery(qs)

    if _truthy(params.get('is_open_now')) or _truthy(params.get('is_open')):
        qs = filter_branches_open_now(qs)

    if _truthy(params.get('has_offers')):
        qs = filter_branches_with_offers(qs, service_type=service or 'delivery')

    if _truthy(params.get('has_free_delivery')):
        qs = filter_branches_with_free_delivery(qs, service_type=service or 'delivery')

    if _truthy(params.get('has_non_veg')):
        qs = filter_branches_with_non_veg(qs)

    lat = _parse_coord(params.get('lat'))
    lng = _parse_coord(params.get('lng'))
    has_distance = False
    if lat is not None and lng is not None:
        from django.db import connection
        from rb.models import Branch

        table = Branch._meta.db_table
        try:
            with connection.cursor() as cursor:
                cursor.execute(f'SHOW COLUMNS FROM `{table}` LIKE %s', ['latitude'])
                has_distance = cursor.fetchone() is not None
        except Exception:
            has_distance = False
        if has_distance:
            qs = annotate_branch_distance_km(qs, lat, lng)

    return apply_public_restaurant_sort(
        qs,
        params.get('sort'),
        has_search=has_search,
        has_distance=has_distance,
    )
