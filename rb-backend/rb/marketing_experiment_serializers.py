from rest_framework import serializers

from rb.marketing_experiment_services import variant_ctr
from rb.platform_models import MarketingExperiment, MarketingVariant
from rb.platform_serializers import absolute_media_url


class MarketingVariantSerializer(serializers.ModelSerializer):
    image_url = serializers.SerializerMethodField()
    ctr_percent = serializers.SerializerMethodField()

    class Meta:
        model = MarketingVariant
        fields = [
            'id',
            'label',
            'title',
            'image',
            'image_url',
            'link_url',
            'traffic_weight',
            'impression_count',
            'click_count',
            'ctr_percent',
            'created_at',
        ]
        read_only_fields = [
            'id',
            'image_url',
            'impression_count',
            'click_count',
            'ctr_percent',
            'created_at',
        ]

    def get_image_url(self, obj):
        return absolute_media_url(self.context.get('request'), obj.image)

    def get_ctr_percent(self, obj):
        return variant_ctr(obj)


class MarketingExperimentSerializer(serializers.ModelSerializer):
    variants = MarketingVariantSerializer(many=True, read_only=True)

    class Meta:
        model = MarketingExperiment
        fields = [
            'id',
            'name',
            'status',
            'start_at',
            'end_at',
            'variants',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'status', 'variants', 'created_at', 'updated_at']
