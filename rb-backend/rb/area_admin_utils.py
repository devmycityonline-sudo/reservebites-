from django.db.models import Q

from rb.models import AreaAdmin, Branch, Restaurant, RestaurantDraft


def _normalize_location(value):
    return (value or '').strip().casefold()


def _normalized_set(values):
    return {_normalize_location(item) for item in (values or []) if _normalize_location(item)}


def restaurant_matches_area_admin(restaurant, area_admin: AreaAdmin) -> bool:
    """
    Area admin sees a restaurant when:
    - city is set and matches one of their cities, OR
    - city is empty and state matches one of their states.

    If city/state fall outside their coverage, they do not see it.
    """
    city = _normalize_location(restaurant.city)
    state = _normalize_location(restaurant.state)
    admin_cities = _normalized_set(area_admin.cities)
    admin_states = _normalized_set(area_admin.states)

    if city and city in admin_cities:
        return True
    if state and state in admin_states:
        return True
    return False


def build_area_admin_location_filter(area_admin: AreaAdmin) -> Q:
    """ORM filter matching restaurant_matches_area_admin for queryset use."""
    city_q = Q()
    for city in area_admin.cities or []:
        normalized = (city or '').strip()
        if normalized:
            city_q |= Q(city__iexact=normalized)

    state_q = Q()
    for state in area_admin.states or []:
        normalized = (state or '').strip()
        if normalized:
            state_q |= Q(state__iexact=normalized)

    # Match restaurants whose city is explicitly covered
    city_match = city_q if city_q else Q(pk__in=[])

    # Match restaurants whose state is covered (regardless of whether city is set)
    # This handles cases like Mumbai (city not in anyone's city list) under Maharashtra
    state_match = state_q if state_q else Q(pk__in=[])

    if city_q and state_q:
        return city_match | state_match
    if city_q:
        return city_match
    if state_q:
        return state_match
    return Q(pk__in=[])


def get_area_admin_for_restaurant(restaurant):
    """Assign the area admin whose city/state coverage includes this restaurant."""
    city = _normalize_location(restaurant.city)
    state = _normalize_location(restaurant.state)

    if city:
        for admin in AreaAdmin.objects.select_related('user').order_by('id'):
            if city in _normalized_set(admin.cities):
                return admin

    if state:
        for admin in AreaAdmin.objects.select_related('user').order_by('id'):
            if state in _normalized_set(admin.states):
                return admin

    return None


def restaurant_queryset_for_area_admin(area_admin: AreaAdmin):
    return Restaurant.objects.filter(build_area_admin_location_filter(area_admin))


def build_area_admin_draft_filter(area_admin: AreaAdmin) -> Q:
    """ORM filter for RestaurantDraft JSON city/state matching area admin coverage."""
    city_q = Q()
    for city in area_admin.cities or []:
        normalized = (city or '').strip()
        if normalized:
            city_q |= Q(data__city__iexact=normalized)

    state_q = Q()
    for state in area_admin.states or []:
        normalized = (state or '').strip()
        if normalized:
            state_q |= Q(data__state__iexact=normalized)

    city_match = city_q if city_q else Q(pk__in=[])
    state_match = state_q if state_q else Q(pk__in=[])

    if city_q and state_q:
        return city_match | state_match
    if city_q:
        return city_match
    if state_q:
        return state_match
    return Q(pk__in=[])


def draft_queryset_for_area_admin(area_admin: AreaAdmin):
    return RestaurantDraft.objects.filter(build_area_admin_draft_filter(area_admin))


def branch_queryset_for_area_admin(area_admin: AreaAdmin):
    """Branches whose parent restaurant falls within the area admin's coverage."""
    return Branch.objects.filter(
        restaurant__in=restaurant_queryset_for_area_admin(area_admin)
    )
