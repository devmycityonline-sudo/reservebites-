"""Public menu-item search for discovery (Swiggy/Zomato-style dish results)."""

from __future__ import annotations

from difflib import SequenceMatcher

from django.db.models import Avg, Case, Count, F, IntegerField, Prefetch, Q, Value, When

from public_api.restaurant_filters import PURE_VEG_FOOD_TYPES
from public_api.services import public_branch_queryset

FUZZY_MIN_QUERY_LENGTH = 4
FUZZY_MIN_SIMILARITY = 0.78


def _token_list(term: str) -> list[str]:
    return [t for t in (term or '').lower().split() if len(t) >= 2]


def _base_menu_item_qs(branch_ids, *, pure_veg: bool = False):
    from menu.models import AddOnGroup, AddOnOption, MenuItem, MenuItemVariant

    active_variants = MenuItemVariant.objects.filter(is_active=True).order_by('sort_order', 'id')
    active_addon_options = AddOnOption.objects.filter(is_active=True).order_by('sort_order', 'id')
    active_addon_groups = (
        AddOnGroup.objects.filter(is_active=True)
        .prefetch_related(Prefetch('options', queryset=active_addon_options))
        .order_by('sort_order', 'id')
    )

    qs = (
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
    )
    if pure_veg:
        qs = qs.filter(food_type__in=PURE_VEG_FOOD_TYPES)
    return qs


def _match_q(term: str, tokens: list[str]) -> Q:
    """Phrase OR all tokens present across name/description/category."""
    phrase = Q(name__icontains=term) | Q(description__icontains=term) | Q(category__name__icontains=term)
    if not tokens:
        return phrase
    token_q = Q()
    for token in tokens:
        token_q &= (
            Q(name__icontains=token)
            | Q(description__icontains=token)
            | Q(category__name__icontains=token)
        )
    return phrase | token_q


def _fuzzy_menu_item_ids(qs, term: str, *, limit: int = 80) -> set[int]:
    term_l = term.lower()
    matched: set[int] = set()
    # Drop select_related before .only() — deferred fields conflict with joins.
    scan_qs = qs.select_related(None).prefetch_related(None).only('id', 'name', 'description')[:limit]
    for item in scan_qs:
        for field in (item.name or '', item.description or ''):
            field_l = field.lower()
            if not field_l:
                continue
            if SequenceMatcher(None, term_l, field_l).ratio() >= FUZZY_MIN_SIMILARITY:
                matched.add(item.id)
                break
            for word in field_l.split():
                if len(word) < 3:
                    continue
                if SequenceMatcher(None, term_l, word).ratio() >= FUZZY_MIN_SIMILARITY:
                    matched.add(item.id)
                    break
            if item.id in matched:
                break
    return matched


def search_public_menu_items(
    term: str,
    *,
    city: str | None = None,
    limit: int = 20,
    pure_veg: bool = False,
):
    """
    Return available menu items from approved, active branches matching the term.

    Ranking: exact name > prefix > multi-token/phrase > fuzzy fallback.
    Secondary: restaurant rating, then name.
    """
    from menu.models import MenuItem

    q = (term or '').strip()
    if len(q) < 2:
        return MenuItem.objects.none()

    branches = public_branch_queryset()
    if city:
        city = city.strip()
        if city:
            branches = branches.filter(
                Q(city__icontains=city)
                | Q(restaurant__city__icontains=city)
                | Q(restaurant__locality__icontains=city)
            )

    branch_ids = branches.values_list('id', flat=True)
    tokens = _token_list(q)
    qs = _base_menu_item_qs(branch_ids, pure_veg=pure_veg)
    matched = qs.filter(_match_q(q, tokens))

    if not matched.exists() and len(q) >= FUZZY_MIN_QUERY_LENGTH:
        fuzzy_ids = _fuzzy_menu_item_ids(qs, q)
        if fuzzy_ids:
            matched = qs.filter(id__in=fuzzy_ids)

    return (
        matched.annotate(
            restaurant_avg_rating=Avg(
                'branch__reviews__rating',
                filter=Q(branch__reviews__branch_id=F('branch_id')),
            ),
            restaurant_review_count=Count(
                'branch__reviews',
                filter=Q(branch__reviews__branch_id=F('branch_id')),
                distinct=True,
            ),
            name_rank=Case(
                When(name__iexact=q, then=Value(0)),
                When(name__istartswith=q, then=Value(1)),
                When(name__icontains=q, then=Value(2)),
                default=Value(3),
                output_field=IntegerField(),
            ),
        )
        .order_by('name_rank', '-restaurant_avg_rating', 'name', 'id')
    )[: max(1, min(limit, 50))]
