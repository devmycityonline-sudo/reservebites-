import json

from rest_framework import serializers

from menu.banned_words import contains_banned_word
from rb.media_url_utils import build_media_absolute_url_from_field
from rb.models import FoodCategory
from rb.tax_models import TaxCategory, is_menu_assignable_tax_category


class NullablePrimaryKeyRelatedField(serializers.PrimaryKeyRelatedField):
    """Treat empty multipart values as null for optional FK overrides."""

    def to_internal_value(self, data):
        if data in ('', None, 'null', 'None'):
            return None
        return super().to_internal_value(data)


def _absolute_image_url(request, image_field):
    return build_media_absolute_url_from_field(request, image_field)


class FoodCategorySerializer(serializers.ModelSerializer):
    image = serializers.SerializerMethodField()

    class Meta:
        model = FoodCategory
        fields = ['id', 'name', 'image', 'is_disabled', 'default_tax_category_id']

    def get_image(self, obj):
        return _absolute_image_url(self.context.get('request'), obj.image)


class FoodCategoryWriteSerializer(serializers.ModelSerializer):
    default_tax_category = NullablePrimaryKeyRelatedField(
        queryset=TaxCategory.objects.filter(is_active=True),
        allow_null=True,
        required=False,
    )

    class Meta:
        model = FoodCategory
        fields = ['id', 'name', 'image', 'is_disabled', 'default_tax_category']
        read_only_fields = ['id']
        extra_kwargs = {
            'name': {'validators': []},
        }

    def validate_name(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError('Category name is required.')
        if contains_banned_word(cleaned):
            raise serializers.ValidationError('Category name contains inappropriate content.')
        qs = FoodCategory.objects.filter(name__iexact=cleaned)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError('A category with this name already exists.')
        return cleaned

    def validate_default_tax_category(self, value):
        if value is not None and not is_menu_assignable_tax_category(value):
            raise serializers.ValidationError(
                'Only food or beverage tax categories can be assigned here.'
            )
        return value
