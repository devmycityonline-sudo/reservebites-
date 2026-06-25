from django.db.models import Q
from rest_framework.response import Response
from rest_framework.views import APIView

from rb.india_geo_data import static_areas_for_cities, static_cities_for_states
from rb.models import AreaAdmin, Branch, Restaurant
from rb.permissions import IsSuperAdmin


def _normalize(value):
    return (value or '').strip()


def _collect_cities(states=None, query=''):
    cities = set()
    restaurant_qs = Restaurant.objects.exclude(city='')
    branch_qs = Branch.objects.exclude(city='')

    if states:
        state_filter = Q()
        for state in states:
            state_filter |= Q(state__iexact=state)
        restaurant_qs = restaurant_qs.filter(state_filter)
        branch_qs = branch_qs.filter(state_filter)

    cities.update(restaurant_qs.values_list('city', flat=True).distinct())
    cities.update(branch_qs.values_list('city', flat=True).distinct())

    for admin in AreaAdmin.objects.all():
        for city in admin.cities or []:
            if city:
                cities.add(city.strip())

    cities.update(static_cities_for_states(states))

    results = sorted({c.strip() for c in cities if c and c.strip()})
    if query:
        q = query.lower()
        results = [c for c in results if q in c.lower()]
    return results


def _collect_areas(states=None, cities=None, query=''):
    areas = set()
    restaurant_qs = Restaurant.objects.exclude(locality='')

    if cities:
        city_filter = Q()
        for city in cities:
            city_filter |= Q(city__iexact=city)
        restaurant_qs = restaurant_qs.filter(city_filter)

    if states:
        state_filter = Q()
        for state in states:
            state_filter |= Q(state__iexact=state)
        restaurant_qs = restaurant_qs.filter(state_filter)

    areas.update(restaurant_qs.values_list('locality', flat=True).distinct())

    for admin in AreaAdmin.objects.all():
        for area in admin.areas or []:
            if area:
                areas.add(area.strip())

    if cities:
        areas.update(static_areas_for_cities(cities))

    results = sorted({a.strip() for a in areas if a and a.strip()})
    if query:
        q = query.lower()
        results = [a for a in results if q in a.lower()]
    return results


class AdminGeoCitiesView(APIView):
    permission_classes = [IsSuperAdmin]

    def get(self, request):
        states = [s.strip() for s in request.query_params.getlist('state') if s.strip()]
        if not states:
            raw = _normalize(request.query_params.get('state'))
            if raw:
                states = [raw]
        query = _normalize(request.query_params.get('q'))
        return Response(_collect_cities(states=states or None, query=query))


class AdminGeoAreasView(APIView):
    permission_classes = [IsSuperAdmin]

    def get(self, request):
        states = [s.strip() for s in request.query_params.getlist('state') if s.strip()]
        if not states:
            raw = _normalize(request.query_params.get('state'))
            if raw:
                states = [raw]
        cities = [c.strip() for c in request.query_params.getlist('city') if c.strip()]
        if not cities:
            raw = _normalize(request.query_params.get('city'))
            if raw:
                cities = [raw]
        query = _normalize(request.query_params.get('q'))
        return Response(_collect_areas(states=states or None, cities=cities or None, query=query))
