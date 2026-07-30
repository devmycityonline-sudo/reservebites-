"""Public restaurant search: FULLTEXT (MySQL), dish matching, fuzzy fallback."""

from __future__ import annotations

import re
from difflib import SequenceMatcher

from django.db.models import Case, Exists, IntegerField, OuterRef, Q, Value, When

from menu.models import MenuItem

# Stdlib fuzzy fallback — no new dependency. Used only when FULLTEXT/substring returns zero.
FUZZY_MIN_QUERY_LENGTH = 4
FUZZY_MIN_SIMILARITY = 0.78

# Lower-priority cuisine synonym expansion (JSON cuisine_types only; not a schema change).
CUISINE_SYNONYMS: dict[str, list[str]] = {
    'pizza': ['Italian', 'Pizza'],
    'pasta': ['Italian'],
    'burger': ['Fast Food'],
    'biryani': ['Biryani', 'North Indian'],
}

FULLTEXT_MIN_LENGTH = 3


def normalize_search_term(term: str) -> str:
    return (term or '').strip()


def build_boolean_fulltext_query(term: str) -> str:
    """Build a MySQL BOOLEAN MODE query with prefix wildcards per token."""
    words = [w for w in re.split(r'\W+', term.strip()) if len(w) >= 2]
    if not words:
        return ''
    parts = []
    for word in words:
        cleaned = re.sub(r'[+\-><()~*"@]+', '', word)
        if cleaned:
            parts.append(f'+{cleaned}*')
    return ' '.join(parts)


def _active_public_menu_items():
    return MenuItem.objects.filter(
        branch_id=OuterRef('pk'),
        is_active=True,
        is_available=True,
        category__is_active=True,
        category__is_disabled_by_admin=False,
    ).filter(
        Q(category__food_category__isnull=True) | Q(category__food_category__is_disabled=False),
    )


def _cuisine_synonym_q(term: str) -> Q:
    synonyms = CUISINE_SYNONYMS.get(term.lower(), [])
    clause = Q()
    for label in synonyms:
        clause |= Q(restaurant__cuisine_types__icontains=label)
    return clause


def _substring_search_qs(qs, term: str):
    """Fallback for very short queries where FULLTEXT token rules do not apply."""
    menu_exists = Exists(
        _active_public_menu_items().filter(
            Q(name__icontains=term)
            | Q(description__icontains=term)
            | Q(tags__icontains=term)
        )
    )
    return qs.filter(
        Q(restaurant__name__icontains=term)
        | Q(name__icontains=term)
        | Q(city__icontains=term)
        | Q(restaurant__locality__icontains=term)
        | Q(restaurant__cuisine_types__icontains=term)
        | _cuisine_synonym_q(term)
        | menu_exists
    ).distinct()


def _fulltext_search_qs(qs, term: str, ft_query: str):
    term_like = f'%{term}%'
    term_like_lower = f'%{term.lower()}%'

    where_sql = """
        (
            EXISTS (
                SELECT 1 FROM restaurants r
                WHERE r.id = branches.restaurant_id
                  AND MATCH(r.name, r.locality) AGAINST (%s IN BOOLEAN MODE)
            )
            OR MATCH(branches.name) AGAINST (%s IN BOOLEAN MODE)
            OR branches.city LIKE %s
            OR EXISTS (
                SELECT 1 FROM restaurants r2
                WHERE r2.id = branches.restaurant_id
                  AND LOWER(JSON_UNQUOTE(r2.cuisine_types)) LIKE %s
            )
            OR EXISTS (
                SELECT 1 FROM menu_items mi
                INNER JOIN menu_categories mc ON mc.id = mi.category_id
                LEFT JOIN food_categories fc ON fc.id = mc.food_category_id
                WHERE mi.branch_id = branches.id
                  AND mi.is_active = 1
                  AND mi.is_available = 1
                  AND mc.is_active = 1
                  AND mc.is_disabled_by_admin = 0
                  AND (mc.food_category_id IS NULL OR fc.is_disabled = 0)
                  AND (
                    MATCH(mi.name, mi.description) AGAINST (%s IN BOOLEAN MODE)
                    OR mi.name LIKE %s
                    OR mi.description LIKE %s
                    OR LOWER(COALESCE(JSON_UNQUOTE(mi.tags), '')) LIKE %s
                  )
            )
        )
    """

    filtered = qs.extra(
        where=[where_sql],
        params=[ft_query, ft_query, term_like, term_like_lower, ft_query, term_like, term_like, term_like_lower],
    )
    synonym_q = _cuisine_synonym_q(term)
    if synonym_q == Q():
        return filtered.distinct()
    return qs.filter(Q(pk__in=filtered.values('pk')) | synonym_q).distinct()


def _name_tokens(value: str) -> list[str]:
    return [token for token in re.split(r'\W+', (value or '').lower()) if len(token) >= 3]


def _similarity(left: str, right: str) -> float:
    return SequenceMatcher(None, left.lower(), right.lower()).ratio()


def _fuzzy_field_match(term_l: str, field: str) -> bool:
    field_l = (field or '').lower()
    if not field_l:
        return False
    if _similarity(term_l, field_l) >= FUZZY_MIN_SIMILARITY:
        return True
    return any(_similarity(term_l, token) >= FUZZY_MIN_SIMILARITY for token in _name_tokens(field_l))


def _fuzzy_branch_ids(qs, term: str) -> set[int]:
    term_l = term.lower()
    matched: set[int] = set()

    branch_rows = qs.select_related('restaurant').only(
        'id',
        'name',
        'city',
        'restaurant__name',
        'restaurant__locality',
    )

    for branch in branch_rows:
        restaurant = branch.restaurant
        candidates = [
            branch.name,
            branch.city,
            restaurant.name,
            restaurant.locality,
        ]
        if any(candidate and _similarity(term_l, candidate) >= FUZZY_MIN_SIMILARITY for candidate in candidates):
            matched.add(branch.id)
            continue

        menu_names = (
            MenuItem.objects.filter(
                branch_id=branch.id,
                is_active=True,
                is_available=True,
                category__is_active=True,
                category__is_disabled_by_admin=False,
            )
            .filter(Q(category__food_category__isnull=True) | Q(category__food_category__is_disabled=False))
            .values_list('name', flat=True)[:200]
        )
        for menu_name in menu_names:
            if menu_name and _fuzzy_field_match(term_l, menu_name):
                matched.add(branch.id)
                break

    return matched


def filter_branches_by_search(qs, term: str):
    """
    Filter an approved-branch queryset by search term.
    Uses FULLTEXT for terms >= 3 chars, substring fallback for shorter terms,
    then stdlib fuzzy fallback when primary search returns nothing.
    """
    term = normalize_search_term(term)
    if not term:
        return qs

    if len(term) < FULLTEXT_MIN_LENGTH:
        primary = _substring_search_qs(qs, term)
    else:
        ft_query = build_boolean_fulltext_query(term)
        if not ft_query:
            primary = _substring_search_qs(qs, term)
        else:
            primary = _fulltext_search_qs(qs, term, ft_query)

    if primary.exists():
        return primary

    if len(term) >= FUZZY_MIN_QUERY_LENGTH:
        fuzzy_ids = _fuzzy_branch_ids(qs, term)
        if fuzzy_ids:
            return qs.filter(id__in=fuzzy_ids).distinct()

    return primary


def order_branches_by_search_relevance(qs, term: str):
    """Rank search results: exact name > prefix > substring > cuisine/locality/dish."""
    term = normalize_search_term(term)
    if not term:
        return qs.order_by('-review_avg', 'restaurant__name', 'name')

    menu_exists = Exists(
        _active_public_menu_items().filter(
            Q(name__icontains=term)
            | Q(description__icontains=term)
            | Q(tags__icontains=term)
        )
    )
    when_clauses = [
        When(restaurant__name__iexact=term, then=Value(100)),
        When(restaurant__name__istartswith=term, then=Value(85)),
        When(restaurant__name__icontains=term, then=Value(70)),
        When(name__iexact=term, then=Value(65)),
        When(name__istartswith=term, then=Value(55)),
        When(name__icontains=term, then=Value(45)),
    ]
    cuisine_match = Q()
    for token in [t for t in term.lower().split() if len(t) >= 2]:
        cuisine_match |= Q(restaurant__cuisine_types__icontains=token)
    if cuisine_match:
        when_clauses.append(When(cuisine_match, then=Value(40)))
    when_clauses.extend(
        [
            When(restaurant__locality__icontains=term, then=Value(35)),
            When(city__icontains=term, then=Value(30)),
            When(menu_exists, then=Value(25)),
        ]
    )

    return qs.annotate(
        search_rank=Case(
            *when_clauses,
            default=Value(10),
            output_field=IntegerField(),
        ),
    ).order_by('-search_rank', '-review_avg', 'restaurant__name', 'name')


def _menu_items_for_branch(branch_id: int):
    return MenuItem.objects.filter(
        branch_id=branch_id,
        is_active=True,
        is_available=True,
        category__is_active=True,
        category__is_disabled_by_admin=False,
    ).filter(Q(category__food_category__isnull=True) | Q(category__food_category__is_disabled=False))


def _matched_menu_items(branch_id: int, term: str, *, fuzzy: bool) -> list[dict]:
    term_l = term.lower()
    matches: list[dict] = []

    for item in _menu_items_for_branch(branch_id).only('id', 'name', 'description', 'tags'):
        fields = [item.name, item.description]
        if item.tags:
            fields.append(' '.join(str(tag) for tag in item.tags))

        for field in fields:
            if not field:
                continue
            field_l = field.lower()
            if fuzzy:
                if _fuzzy_field_match(term_l, field_l):
                    matches.append({'id': item.id, 'name': item.name})
                    break
            elif term_l in field_l:
                matches.append({'id': item.id, 'name': item.name})
                break

    return matches


def build_search_match_metadata(branches, term: str) -> dict[int, dict]:
    """
    Per-branch match metadata for serializer context.
    Keys are branch IDs; values describe how the branch matched.
    """
    term = normalize_search_term(term)
    if not term:
        return {}

    term_l = term.lower()
    ft_query = build_boolean_fulltext_query(term) if len(term) >= FULLTEXT_MIN_LENGTH else ''
    metadata: dict[int, dict] = {}

    for branch in branches:
        restaurant = branch.restaurant
        match_types: list[str] = []
        matched_menu_items: list[dict] = []

        if restaurant.name and term_l in restaurant.name.lower():
            match_types.append('restaurant_name')
        if branch.name and term_l in branch.name.lower():
            match_types.append('branch_name')
        if restaurant.locality and term_l in restaurant.locality.lower():
            match_types.append('locality')
        if branch.city and term_l in branch.city.lower():
            match_types.append('city')

        cuisines = restaurant.cuisine_types or []
        if any(term_l in str(cuisine).lower() for cuisine in cuisines):
            match_types.append('cuisine')
        elif any(
            term_l in synonym.lower() or synonym.lower() in term_l
            for synonym in CUISINE_SYNONYMS.get(term_l, [])
            for cuisine in cuisines
            if str(cuisine).lower() == synonym.lower()
        ):
            match_types.append('cuisine_synonym')

        matched_menu_items = _matched_menu_items(branch.id, term, fuzzy=False)

        used_fuzzy = False
        if not match_types and not matched_menu_items:
            fuzzy_items = _matched_menu_items(branch.id, term, fuzzy=True)
            if fuzzy_items:
                matched_menu_items = fuzzy_items
                match_types.append('fuzzy_dish')
                used_fuzzy = True
            else:
                candidates = [
                    ('restaurant_name', restaurant.name),
                    ('branch_name', branch.name),
                    ('locality', restaurant.locality),
                ]
                for match_type, value in candidates:
                    if value and _similarity(term_l, value) >= FUZZY_MIN_SIMILARITY:
                        match_types.append(f'fuzzy_{match_type}')
                        used_fuzzy = True
                        break

        if matched_menu_items and 'dish' not in match_types and not used_fuzzy:
            match_types.append('dish')

        if match_types or matched_menu_items:
            metadata[branch.id] = {
                'match_types': match_types,
                'matched_menu_items': matched_menu_items[:3],
            }

    return metadata


def search_sql_uses_fulltext(sql: str) -> bool:
    return 'MATCH(' in sql.upper() and 'AGAINST' in sql.upper()
