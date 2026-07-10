from rest_framework import serializers

from rb.offer_models import Offer, RestaurantDeal


class RestaurantDealSerializer(serializers.ModelSerializer):
    restaurantId = serializers.IntegerField(source='restaurant_id', read_only=True)
    discountType = serializers.CharField(source='discount_type')
    discountValue = serializers.DecimalField(source='discount_value', max_digits=10, decimal_places=2)
    maxDiscountCap = serializers.DecimalField(
        source='max_discount_cap', max_digits=10, decimal_places=2, required=False, allow_null=True,
    )
    minOrderValue = serializers.DecimalField(source='min_order_value', max_digits=10, decimal_places=2, required=False)
    badgeText = serializers.CharField(source='badge_text')
    applicableService = serializers.CharField(source='applicable_service')
    validFrom = serializers.DateField(source='valid_from')
    validTill = serializers.DateField(source='valid_till')
    isActive = serializers.BooleanField(source='is_active', required=False, default=True)
    isFeatured = serializers.BooleanField(source='is_featured', required=False, default=False)
    linkedOfferId = serializers.PrimaryKeyRelatedField(
        source='linked_offer',
        queryset=Offer.objects.all(),
        required=False,
        allow_null=True,
    )
    linkedOfferCode = serializers.CharField(source='linked_offer.code', read_only=True, allow_null=True)

    class Meta:
        model = RestaurantDeal
        fields = [
            'id',
            'restaurantId',
            'title',
            'badgeText',
            'description',
            'discountType',
            'discountValue',
            'maxDiscountCap',
            'minOrderValue',
            'applicableService',
            'validFrom',
            'validTill',
            'isActive',
            'isFeatured',
            'linkedOfferId',
            'linkedOfferCode',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']

    def validate_badge_text(self, value):
        cleaned = (value or '').strip()
        if not cleaned:
            raise serializers.ValidationError('Badge text is required.')
        if len(cleaned) > 20:
            raise serializers.ValidationError('Badge text must be 20 characters or fewer.')
        return cleaned

    def validate(self, attrs):
        valid_from = attrs.get('valid_from') or (self.instance.valid_from if self.instance else None)
        valid_till = attrs.get('valid_till') or (self.instance.valid_till if self.instance else None)
        if valid_from and valid_till and valid_till < valid_from:
            raise serializers.ValidationError({'validTill': 'End date must be on or after start date.'})

        linked_offer = attrs.get('linked_offer')
        restaurant_id = self.initial_data.get('restaurantId') or getattr(self.instance, 'restaurant_id', None)
        if linked_offer and restaurant_id and linked_offer.restaurant_id != int(restaurant_id):
            raise serializers.ValidationError(
                {'linkedOfferId': 'Linked offer must belong to the same restaurant.'}
            )
        return attrs


class PublicRestaurantDealSerializer(serializers.ModelSerializer):
    discount_type = serializers.CharField()
    discount_value = serializers.DecimalField(max_digits=10, decimal_places=2)
    min_order_value = serializers.DecimalField(max_digits=10, decimal_places=2)
    badge_text = serializers.CharField()
    applicable_service = serializers.CharField()
    valid_till = serializers.DateField()
    linked_offer_code = serializers.CharField(source='linked_offer.code', read_only=True, allow_null=True)

    class Meta:
        model = RestaurantDeal
        fields = [
            'id',
            'title',
            'badge_text',
            'description',
            'discount_type',
            'discount_value',
            'min_order_value',
            'applicable_service',
            'valid_till',
            'is_featured',
            'linked_offer_code',
        ]
