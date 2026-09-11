from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from public_api.serializers import (
    PublicMarqueeCategorySerializer,
    PublicMenuCategorySerializer,
    PublicMenuItemSearchResultSerializer,
    PublicRestaurantDetailPublicSerializer,
    PublicRestaurantListSerializer,
)
from public_api.menu_search import search_public_menu_items
from public_api.menu_discovery import discover_public_menu_items
from public_api.services import (
    apply_public_restaurant_filters,
    branch_offer_badge_context,
    build_search_match_metadata,
    get_public_marquee_categories,
    get_public_branch_menu,
    paginate_queryset,
    public_branch_queryset,
    public_restaurant_queryset,
)
from public_api.suggestions import get_search_suggestions
from rb.order_models import RestaurantReview
from rb.review_display import rating_summary_for_restaurant


def serialize_public_review(review):
    customer_name = review.customer_name
    if not customer_name:
        customer_name = review.customer.full_name or review.customer.username or 'Customer'
    payload = {
        'id': review.id,
        'rating': review.rating,
        'comment': review.comment,
        'customer_name': customer_name,
        'created_at': review.created_at.isoformat(),
    }
    owner_reply = (review.owner_reply or '').strip()
    if owner_reply:
        payload['owner_reply'] = owner_reply
        if review.owner_replied_at:
            payload['owner_replied_at'] = review.owner_replied_at.isoformat()
    return payload


class PublicRestaurantListView(APIView):
    """
    GET /api/public/restaurants/
    Read-only listing of approved restaurants (one card per active branch).
    """

    permission_classes = [AllowAny]

    def get(self, request):
        search_term = (request.query_params.get('search') or '').strip()
        qs = apply_public_restaurant_filters(public_branch_queryset(), request.query_params)
        page_qs, page, page_size, total = paginate_queryset(request, qs)
        page_list = list(page_qs)
        search_matches = (
            build_search_match_metadata(page_list, search_term)
            if search_term
            else {}
        )
        serializer = PublicRestaurantListSerializer(
            page_list,
            many=True,
            context={
                'request': request,
                'search_matches': search_matches,
                **branch_offer_badge_context(request, page_list),
            },
        )
        total_pages = (total + page_size - 1) // page_size if page_size else 0
        return Response({
            'results': serializer.data,
            'page': page,
            'page_size': page_size,
            'total': total,
            'total_pages': total_pages,
        })


class PublicNearbyRestaurantsView(APIView):
    """GET /api/public/home/nearby-restaurants/ — lightweight home feed for nearby cards."""

    permission_classes = [AllowAny]

    def get(self, request):
        qs = apply_public_restaurant_filters(public_branch_queryset(), request.query_params)
        try:
            limit = max(1, min(int(request.query_params.get('limit', 20)), 50))
        except (TypeError, ValueError):
            limit = 20
        branch_list = list(qs[:limit])
        serializer = PublicRestaurantListSerializer(
            branch_list,
            many=True,
            context={
                'request': request,
                'search_matches': {},
                **branch_offer_badge_context(request, branch_list),
            },
        )
        return Response({'results': serializer.data})


class PublicMarqueeCategoryListView(APIView):
    """GET /api/public/home/marquee-categories/ — marquee categories for home carousel."""

    permission_classes = [AllowAny]

    def get(self, request):
        city = (request.query_params.get('city') or '').strip() or None
        try:
            limit = max(1, min(int(request.query_params.get('limit', 20)), 50))
        except (TypeError, ValueError):
            limit = 20
        categories = get_public_marquee_categories(city=city, limit=limit)
        serializer = PublicMarqueeCategorySerializer(
            categories,
            many=True,
            context={'request': request},
        )
        return Response({'results': serializer.data})


class PublicSearchSuggestionsView(APIView):
    """GET /api/public/search/suggestions/?city= — cuisines + popular dishes for pre-search UI."""

    permission_classes = [AllowAny]

    def get(self, request):
        city = request.query_params.get('city')
        return Response(get_search_suggestions(city))


class PublicMenuItemDiscoverView(APIView):
    """GET /api/public/menu-items/discover/ — filtered dish results for delivery discovery."""

    permission_classes = [AllowAny]

    def get(self, request):
        try:
            limit = min(50, max(1, int(request.query_params.get('limit', 24))))
        except (TypeError, ValueError):
            limit = 24

        items = list(discover_public_menu_items(request.query_params, limit=limit))
        serializer = PublicMenuItemSearchResultSerializer(
            items,
            many=True,
            context={'request': request},
        )
        return Response({
            'results': serializer.data,
            'total': len(serializer.data),
        })


class PublicMenuItemSearchView(APIView):
    """GET /api/public/menu-items/search/?q= — dish results across approved restaurants."""

    permission_classes = [AllowAny]

    def get(self, request):
        q = (request.query_params.get('q') or request.query_params.get('search') or '').strip()
        if len(q) < 2:
            return Response({'results': [], 'total': 0, 'q': q})

        try:
            limit = min(50, max(1, int(request.query_params.get('limit', 20))))
        except (TypeError, ValueError):
            limit = 20

        city = (request.query_params.get('city') or '').strip() or None
        from public_api.restaurant_filters import _truthy

        pure_veg = _truthy(request.query_params.get('pure_veg'))
        items = list(
            search_public_menu_items(q, city=city, limit=limit, pure_veg=pure_veg)
        )
        serializer = PublicMenuItemSearchResultSerializer(
            items,
            many=True,
            context={'request': request},
        )
        return Response({
            'results': serializer.data,
            'total': len(serializer.data),
            'q': q,
        })


class PublicRestaurantDetailView(APIView):
    """GET /api/public/restaurants/<slug>/ — approved restaurant detail only."""

    permission_classes = [AllowAny]

    def get(self, request, slug):
        restaurant = public_restaurant_queryset().filter(slug=slug).first()
        if not restaurant:
            return Response({'detail': 'Not found.'}, status=404)

        serializer = PublicRestaurantDetailPublicSerializer(
            restaurant,
            context={'request': request},
        )
        return Response(serializer.data)


class PublicRestaurantReviewsView(APIView):
    """GET /api/public/restaurants/<restaurant_id>/reviews/ — public, paginated review list."""

    permission_classes = [AllowAny]

    def get(self, request, restaurant_id):
        restaurant = public_restaurant_queryset().filter(id=restaurant_id).first()
        if not restaurant:
            return Response({'detail': 'Not found.'}, status=404)

        qs = RestaurantReview.objects.filter(restaurant_id=restaurant_id).select_related('customer')
        branch_id = request.query_params.get('branch_id')
        branch_filter = None
        if branch_id:
            try:
                branch_filter = int(branch_id)
            except (TypeError, ValueError):
                return Response({'detail': 'branch_id must be an integer.'}, status=400)
            qs = qs.filter(branch_id=branch_filter)

        qs = qs.order_by('-created_at')
        page_qs, page, page_size, total = paginate_queryset(request, qs, default_size=10)
        total_pages = (total + page_size - 1) // page_size if page_size else 0
        summary = rating_summary_for_restaurant(restaurant_id, branch_id=branch_filter)

        return Response({
            'results': [serialize_public_review(review) for review in page_qs],
            'avg_rating': summary['avg_rating'],
            'review_count': summary['review_count'],
            'page': page,
            'page_size': page_size,
            'total': total,
            'total_pages': total_pages,
        })


class PublicBranchMenuView(APIView):
    """GET /api/public/branches/<branch_id>/menu/ — full menu for an active branch."""

    permission_classes = [AllowAny]

    def get(self, request, branch_id):
        branch = public_branch_queryset().filter(id=branch_id).first()
        if not branch:
            return Response({'detail': 'Not found.'}, status=404)

        categories = get_public_branch_menu(branch)
        serializer = PublicMenuCategorySerializer(
            categories,
            many=True,
            context={'request': request},
        )
        return Response(serializer.data)


class PublicBranchMenuItemLabelsView(APIView):
    """GET /api/public/branches/<branch_id>/menu-item-labels/?ids=1,2 — item names for offer display."""

    permission_classes = [AllowAny]

    def get(self, request, branch_id):
        branch = public_branch_queryset().filter(id=branch_id).first()
        if not branch:
            return Response({'detail': 'Not found.'}, status=404)

        item_ids: list[int] = []
        for part in (request.query_params.get('ids') or '').split(','):
            part = part.strip()
            if not part:
                continue
            try:
                parsed = int(part)
            except (TypeError, ValueError):
                continue
            if parsed > 0:
                item_ids.append(parsed)

        if not item_ids:
            return Response({'items': []})

        from menu.models import MenuItem

        rows = list(
            MenuItem.objects.filter(
                id__in=item_ids,
                branch__restaurant_id=branch.restaurant_id,
            ).values('id', 'name')
        )
        found_ids = {row['id'] for row in rows}
        missing_ids = set(item_ids) - found_ids
        if missing_ids:
            rows.extend(
                MenuItem.objects.filter(id__in=missing_ids).values('id', 'name')
            )

        return Response({'items': rows})
