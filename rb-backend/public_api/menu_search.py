"""Public menu-item search for discovery (Swiggy/Zomato-style dish results)."""

from django.db.models import Avg, Case, Count, F, Prefetch, Q, Value, When

from public_api.services import public_branch_queryset


def search_public_menu_items(term: str, *, city: str | None = None, limit: int = 20):
    """
    Return available menu items from approved, active branches matching the term.
    Matches item name, description, and category name (case-insensitive).
    """
    from menu.models import AddOnGroup, AddOnOption, MenuItem, MenuItemVariant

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
    active_variants = MenuItemVariant.objects.filter(is_active=True).order_by('sort_order', 'id')
    active_addon_options = AddOnOption.objects.filter(is_active=True).order_by('sort_order', 'id')
    active_addon_groups = AddOnGroup.objects.filter(is_active=True).prefetch_related(
        Prefetch('options', queryset=active_addon_options),
    ).order_by('sort_order', 'id')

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
        .filter(
            Q(name__icontains=q)
            | Q(description__icontains=q)
            | Q(category__name__icontains=q)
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
            name_rank=Case(
                When(name__iexact=q, then=Value(0)),
                When(name__istartswith=q, then=Value(1)),
                default=Value(2),
            ),
        )
        .order_by('name_rank', 'name', 'id')
    )
    return qs[: max(1, min(limit, 50))]
