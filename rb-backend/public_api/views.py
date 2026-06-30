from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from public_api.serializers import (
    PublicMenuCategorySerializer,
    PublicRestaurantDetailPublicSerializer,
    PublicRestaurantListSerializer,
)
from public_api.services import (
    apply_public_restaurant_filters,
    get_public_branch_menu,
    paginate_queryset,
    public_branch_queryset,
    public_restaurant_queryset,
)


class PublicRestaurantListView(APIView):
    """
    GET /api/public/restaurants/
    Read-only listing of approved restaurants (one card per active branch).
    """

    permission_classes = [AllowAny]

    def get(self, request):
        qs = apply_public_restaurant_filters(public_branch_queryset(), request.query_params)
        page_qs, page, page_size, total = paginate_queryset(request, qs)
        serializer = PublicRestaurantListSerializer(
            page_qs,
            many=True,
            context={'request': request},
        )
        total_pages = (total + page_size - 1) // page_size if page_size else 0
        return Response({
            'results': serializer.data,
            'page': page,
            'page_size': page_size,
            'total': total,
            'total_pages': total_pages,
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
