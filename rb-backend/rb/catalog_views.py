from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from rb.catalog_serializers import (
    FoodCategorySerializer,
    FoodCategoryWriteSerializer,
)
from rb.catalog_services import get_food_category_usage
from rb.models import FoodCategory, User
from rb.permissions import IsSuperAdmin
from rb.utils import conflict_response


def _food_categories_for_request(request):
    qs = FoodCategory.objects.all().order_by('name')
    user = request.user
    if not (getattr(user, 'is_authenticated', False) and user.role == User.Role.SUPER_ADMIN):
        qs = qs.filter(is_disabled=False)
    return qs


class FoodCategoryListCreateView(APIView):
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_permissions(self):
        if self.request.method == 'GET':
            return [AllowAny()]
        return [IsSuperAdmin()]

    def get(self, request):
        categories = _food_categories_for_request(request)
        serializer = FoodCategorySerializer(categories, many=True, context={'request': request})
        return Response(serializer.data)

    def post(self, request):
        serializer = FoodCategoryWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        category = serializer.save()
        return Response(
            FoodCategorySerializer(category, context={'request': request}).data,
            status=status.HTTP_201_CREATED,
        )


class FoodCategoryDetailView(APIView):
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_permissions(self):
        if self.request.method == 'GET':
            return [AllowAny()]
        return [IsSuperAdmin()]

    def get_object(self, pk):
        return get_object_or_404(FoodCategory, pk=pk)

    def get(self, request, pk):
        category = self.get_object(pk)
        user = request.user
        if category.is_disabled and not (
            getattr(user, 'is_authenticated', False) and user.role == User.Role.SUPER_ADMIN
        ):
            return Response({'detail': 'Not found.'}, status=status.HTTP_404_NOT_FOUND)
        return Response(FoodCategorySerializer(category, context={'request': request}).data)

    def put(self, request, pk):
        category = self.get_object(pk)
        serializer = FoodCategoryWriteSerializer(category, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        category = serializer.save()
        return Response(FoodCategorySerializer(category, context={'request': request}).data)

    def delete(self, request, pk):
        category = self.get_object(pk)
        usage = get_food_category_usage(category)
        if not usage['can_delete']:
            return conflict_response(
                'Category in use',
                blockers={
                    'menu_categories': usage['menu_categories'],
                    'active_menu_items': usage['active_menu_items'],
                    'branches': usage['branches'],
                    'blocking_links': usage['blocking_links'],
                    'order_items': usage['order_items'],
                },
            )
        category.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class FoodCategoryUsageView(APIView):
    """Reference counts before delete/disable (super-admin only)."""

    permission_classes = [IsSuperAdmin]

    def get(self, request, pk):
        category = get_object_or_404(FoodCategory, pk=pk)
        return Response(get_food_category_usage(category))
