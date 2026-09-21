import json
from rest_framework import serializers

from menu.models import MasterFoodItem, MenuItem
from rb.media_url_utils import build_media_absolute_url, build_media_absolute_url_from_field
from rb.models import FoodCategory


class FlexibleListOrJSONField(serializers.Field):
    """
    Accepts JSON strings, Python lists, comma-separated strings, or None,
    and reliably outputs a clean list of strings.
    """

    def to_internal_value(self, data):
        if data is None or data == '':
            return []
        if isinstance(data, list):
            return [str(x).strip() for x in data if str(x).strip()]
        if isinstance(data, str):
            trimmed = data.strip()
            if not trimmed:
                return []
            try:
                parsed = json.loads(trimmed)
                if isinstance(parsed, list):
                    return [str(x).strip() for x in parsed if str(x).strip()]
                if isinstance(parsed, (str, int, float)):
                    return [str(parsed).strip()]
            except Exception:
                return [p.strip() for p in trimmed.split(',') if p.strip()]
        return []

    def to_representation(self, value):
        if isinstance(value, list):
            return value
        if isinstance(value, str):
            try:
                parsed = json.loads(value)
                if isinstance(parsed, list):
                    return parsed
            except Exception:
                pass
            return [value] if value else []
        return []


class MasterFoodItemSerializer(serializers.ModelSerializer):
    image = serializers.SerializerMethodField()
    photos = serializers.SerializerMethodField()
    category_name = serializers.CharField(source='category.name', read_only=True, default='')

    class Meta:
        model = MasterFoodItem
        fields = [
            'id',
            'name',
            'category',
            'category_name',
            'food_type',
            'image',
            'image_url',
            'photos',
            'description',
            'tags',
            'is_active',
            'created_at',
            'updated_at',
        ]

    def _resolve_url(self, request, path_or_url):
        if not path_or_url:
            return None
        if path_or_url.startswith(('http://', 'https://', 'data:')):
            return path_or_url
        return build_media_absolute_url(request, path_or_url)

    def get_image(self, obj):
        request = self.context.get('request')
        if obj.image:
            return build_media_absolute_url_from_field(request, obj.image)
        if obj.image_url:
            return self._resolve_url(request, obj.image_url)
        if obj.photos and isinstance(obj.photos, list) and len(obj.photos) > 0:
            return self._resolve_url(request, obj.photos[0])
        return None

    def get_photos(self, obj):
        request = self.context.get('request')
        result = []
        # Primary image
        if obj.image:
            url = build_media_absolute_url_from_field(request, obj.image)
            if url:
                result.append(url)
        elif obj.image_url:
            url = self._resolve_url(request, obj.image_url)
            if url:
                result.append(url)

        # Gallery photos
        if obj.photos and isinstance(obj.photos, list):
            for p in obj.photos:
                url = self._resolve_url(request, p)
                if url and url not in result:
                    result.append(url)
        return result


class MasterFoodItemWriteSerializer(serializers.ModelSerializer):
    category = serializers.PrimaryKeyRelatedField(
        queryset=FoodCategory.objects.all(),
        allow_null=True,
        required=False,
    )
    image_url = serializers.CharField(
        required=False,
        allow_blank=True,
        allow_null=True,
        default='',
    )
    photos = FlexibleListOrJSONField(
        required=False,
        default=list,
    )
    tags = FlexibleListOrJSONField(
        required=False,
        default=list,
    )

    class Meta:
        model = MasterFoodItem
        fields = [
            'id',
            'name',
            'category',
            'food_type',
            'image',
            'image_url',
            'photos',
            'description',
            'tags',
            'is_active',
        ]
        read_only_fields = ['id']

    def validate_name(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError('Name is required.')
        return cleaned
