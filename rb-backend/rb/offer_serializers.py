from rest_framework import serializers

from rb.models import Restaurant
from rb.offer_models import Offer
from rb.offer_services import format_discount_label, get_offer_status


class OfferSerializer(serializers.ModelSerializer):
    restaurantId = serializers.IntegerField(source='restaurant_id', read_only=True)
    discountType = serializers.CharField(source='discount_type')
    discountValue = serializers.DecimalField(source='discount_value', max_digits=10, decimal_places=2)
    minOrderValue = serializers.DecimalField(
        source='min_order_value', max_digits=10, decimal_places=2, required=False, allow_null=True,
    )
    maxDiscountCap = serializers.DecimalField(
        source='max_discount_cap', max_digits=10, decimal_places=2, required=False, allow_null=True,
    )
    applicableTo = serializers.JSONField(source='applicable_to', required=False)
    buyQuantity = serializers.IntegerField(source='buy_quantity', required=False, allow_null=True)
    getQuantity = serializers.IntegerField(source='get_quantity', required=False, allow_null=True)
    startDate = serializers.DateTimeField(source='start_date')
    endDate = serializers.DateTimeField(source='end_date')
    allDay = serializers.BooleanField(source='all_day', required=False, default=True)
    maxTotalUses = serializers.IntegerField(source='max_total_uses', required=False, allow_null=True)
    maxUsesPerUser = serializers.IntegerField(source='max_uses_per_user', required=False, allow_null=True)
    totalUsedCount = serializers.IntegerField(source='total_used_count', read_only=True)
    isActive = serializers.BooleanField(source='is_active', required=False, default=True)
    showOnPage = serializers.BooleanField(source='show_on_page', required=False, default=True)
    serviceTypes = serializers.JSONField(source='service_types', required=False, default=list)
    status = serializers.SerializerMethodField()
    discountLabel = serializers.SerializerMethodField()

    class Meta:
        model = Offer
        fields = [
            'id',
            'restaurantId',
            'title',
            'code',
            'description',
            'type',
            'discountType',
            'discountValue',
            'minOrderValue',
            'maxDiscountCap',
            'applicableTo',
            'buyQuantity',
            'getQuantity',
            'startDate',
            'endDate',
            'allDay',
            'maxTotalUses',
            'maxUsesPerUser',
            'totalUsedCount',
            'isActive',
            'showOnPage',
            'serviceTypes',
            'status',
            'discountLabel',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'totalUsedCount', 'created_at', 'updated_at']

    def get_status(self, obj):
        return get_offer_status(obj)

    def get_discountLabel(self, obj):
        return format_discount_label(obj)

    def validate_code(self, value):
        cleaned = (value or '').strip().upper()
        if not cleaned:
            raise serializers.ValidationError('Offer code is required.')
        return cleaned

    def validate(self, attrs):
        restaurant_id = self.initial_data.get('restaurantId') or getattr(self.instance, 'restaurant_id', None)
        code = attrs.get('code') or (self.instance.code if self.instance else None)
        if restaurant_id and code:
            qs = Offer.objects.filter(restaurant_id=restaurant_id, code__iexact=code)
            if self.instance:
                qs = qs.exclude(pk=self.instance.pk)
            if qs.exists():
                raise serializers.ValidationError({'code': 'This offer code already exists for the restaurant.'})
        start = attrs.get('start_date') or (self.instance.start_date if self.instance else None)
        end = attrs.get('end_date') or (self.instance.end_date if self.instance else None)
        if start and end and end <= start:
            raise serializers.ValidationError({'endDate': 'End date must be after start date.'})
        service_types = attrs.get('service_types')
        if service_types is None and self.instance:
            service_types = self.instance.service_types
        if service_types is not None:
            from rb.customer_serializers import normalize_service_type

            cleaned = []
            for raw in service_types:
                value = normalize_service_type(str(raw))
                if value and value not in cleaned:
                    cleaned.append(value)
            attrs['service_types'] = cleaned
        return attrs

    def create(self, validated_data):
        restaurant_id = self.initial_data.get('restaurantId')
        restaurant = Restaurant.objects.get(pk=restaurant_id)
        return Offer.objects.create(restaurant=restaurant, **validated_data)

    def update(self, instance, validated_data):
        validated_data.pop('restaurant', None)
        return super().update(instance, validated_data)


class OfferPublicSerializer(OfferSerializer):
    class Meta(OfferSerializer.Meta):
        fields = [
            'id',
            'title',
            'code',
            'description',
            'type',
            'discountType',
            'discountValue',
            'minOrderValue',
            'buyQuantity',
            'getQuantity',
            'discountLabel',
            'serviceTypes',
            'status',
        ]


class PublicMarketplaceOfferSerializer(OfferPublicSerializer):
    restaurantId = serializers.IntegerField(source='restaurant_id', read_only=True)
    restaurantName = serializers.CharField(source='restaurant.name', read_only=True)
    restaurantSlug = serializers.CharField(source='restaurant.slug', read_only=True)
    branchId = serializers.SerializerMethodField()
    imageUrl = serializers.SerializerMethodField()
    endDate = serializers.DateTimeField(source='end_date', read_only=True)

    class Meta(OfferPublicSerializer.Meta):
        fields = OfferPublicSerializer.Meta.fields + [
            'restaurantId',
            'restaurantName',
            'restaurantSlug',
            'branchId',
            'imageUrl',
            'endDate',
        ]

    def get_branchId(self, obj):
        branch = self.context.get('branch_map', {}).get(obj.restaurant_id)
        return branch.id if branch else None

    def get_imageUrl(self, obj):
        from rb.customer_serializers import _restaurant_cover_image

        request = self.context.get('request')
        return _restaurant_cover_image(obj.restaurant, request)


class OfferValidateSerializer(serializers.Serializer):
    valid = serializers.BooleanField()
    errors = serializers.ListField(child=serializers.CharField())
    discount_amount = serializers.DecimalField(max_digits=10, decimal_places=2)
    free_delivery = serializers.BooleanField()
    offer = OfferPublicSerializer(required=False)
