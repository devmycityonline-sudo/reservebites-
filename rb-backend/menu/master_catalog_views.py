import json
import uuid

from django.core.files.storage import default_storage
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils.text import slugify
from rest_framework import status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from menu.master_catalog_serializers import (
    MasterFoodItemSerializer,
    MasterFoodItemWriteSerializer,
)
from menu.models import MasterFoodItem
from rb.media_url_utils import save_media_storage_path
from rb.permissions import IsSuperAdmin


def _process_extra_photos(request, item):
    """Save any uploaded files in request.FILES for photos/images into item.photos."""
    uploaded_files = (
        request.FILES.getlist('photos_files')
        or request.FILES.getlist('images')
        or request.FILES.getlist('photos')
        or request.FILES.getlist('image')
    )
    existing_photos = list(item.photos or [])

    if uploaded_files:
        for upload in uploaded_files:
            ext = upload.name.split('.')[-1] if '.' in upload.name else 'jpg'
            slug = slugify(item.name) or 'item'
            filename = f'master_food_items/{slug}_{uuid.uuid4().hex[:8]}.{ext}'
            saved_path = default_storage.save(filename, upload)
            saved_media = save_media_storage_path(saved_path)
            existing_photos.append(saved_media)

    # Also handle string URLs passed in photos/photo_urls
    raw_photo_urls = request.data.get('photo_urls')
    if raw_photo_urls:
        if isinstance(raw_photo_urls, str):
            try:
                urls = json.loads(raw_photo_urls)
            except Exception:
                urls = [u.strip() for u in raw_photo_urls.split(',') if u.strip()]
        elif isinstance(raw_photo_urls, list):
            urls = raw_photo_urls
        else:
            urls = []
        for u in urls:
            if u and u not in existing_photos:
                existing_photos.append(u)

    if existing_photos != (item.photos or []):
        item.photos = existing_photos
        if not item.image and not item.image_url and existing_photos:
            item.image_url = existing_photos[0]
        item.save(update_fields=['photos', 'image_url', 'updated_at'])


class MasterFoodItemSearchView(APIView):
    """Search active master food items with images for live menu creation suggestions."""

    permission_classes = [AllowAny]

    def get(self, request):
        query = (request.query_params.get('q') or request.query_params.get('search') or '').strip()
        category_id = request.query_params.get('category_id') or request.query_params.get('category')
        food_type = request.query_params.get('food_type')

        qs = MasterFoodItem.objects.filter(is_active=True).select_related('category')

        if query:
            qs = qs.filter(
                Q(name__icontains=query)
                | Q(description__icontains=query)
                | Q(tags__icontains=query)
            )

        if category_id:
            try:
                qs = qs.filter(category_id=int(category_id))
            except (ValueError, TypeError):
                pass

        if food_type:
            qs = qs.filter(food_type=food_type)

        results = qs.order_by('name')[:25]
        serializer = MasterFoodItemSerializer(results, many=True, context={'request': request})
        return Response(serializer.data)


class AdminMasterFoodItemListCreateView(APIView):
    """Superadmin list and create master food catalog items."""

    parser_classes = [MultiPartParser, FormParser, JSONParser]
    permission_classes = [IsSuperAdmin]

    def get(self, request):
        qs = MasterFoodItem.objects.all().select_related('category').order_by('-created_at')

        query = (request.query_params.get('q') or request.query_params.get('search') or '').strip()
        if query:
            qs = qs.filter(
                Q(name__icontains=query)
                | Q(description__icontains=query)
                | Q(tags__icontains=query)
            )

        category_id = request.query_params.get('category') or request.query_params.get('category_id')
        if category_id:
            try:
                qs = qs.filter(category_id=int(category_id))
            except (ValueError, TypeError):
                pass

        food_type = request.query_params.get('food_type')
        if food_type:
            qs = qs.filter(food_type=food_type)

        is_active_param = request.query_params.get('is_active')
        if is_active_param is not None:
            if is_active_param.lower() in ('true', '1'):
                qs = qs.filter(is_active=True)
            elif is_active_param.lower() in ('false', '0'):
                qs = qs.filter(is_active=False)

        serializer = MasterFoodItemSerializer(qs, many=True, context={'request': request})
        return Response(serializer.data)

    def post(self, request):
        serializer = MasterFoodItemWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        item = serializer.save(created_by=request.user)
        _process_extra_photos(request, item)
        return Response(
            MasterFoodItemSerializer(item, context={'request': request}).data,
            status=status.HTTP_201_CREATED,
        )


class AdminMasterFoodItemDetailView(APIView):
    """Superadmin retrieve, update, and delete master food catalog item."""

    parser_classes = [MultiPartParser, FormParser, JSONParser]
    permission_classes = [IsSuperAdmin]

    def get_object(self, pk):
        return get_object_or_404(MasterFoodItem, pk=pk)

    def get(self, request, pk):
        item = self.get_object(pk)
        return Response(MasterFoodItemSerializer(item, context={'request': request}).data)

    def put(self, request, pk):
        item = self.get_object(pk)
        serializer = MasterFoodItemWriteSerializer(item, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        item = serializer.save()
        _process_extra_photos(request, item)
        return Response(MasterFoodItemSerializer(item, context={'request': request}).data)

    def delete(self, request, pk):
        item = self.get_object(pk)
        item.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
