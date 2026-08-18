from rest_framework import serializers

from rb.models import Restaurant
from rb.offer_display import (
    offer_public_serializer_context,
    resolve_applicable_category_names,
    resolve_applicable_item_names,
    resolve_bogo_item_refs,
)
from rb.offer_models import Offer
from rb.offer_services import format_discount_label, get_offer_status, get_offer_status_for_branch, offer_is_enabled_for_branch


class OfferSerializer(serializers.ModelSerializer):
    restaurantId = serializers.IntegerField(source='restaurant_id', read_only=True)
    discountType = serializers.CharField(source='discount_type')
    discountValue = serializers.DecimalField(source='discount_value', max_digits=10, decimal_places=2)
    discountFundedBy = serializers.ChoiceField(
        source='discount_funded_by',
        choices=[('restaurant', 'Restaurant'), ('platform', 'Platform')],
        required=False,
        default='restaurant',
    )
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
    schedule = serializers.JSONField(required=False, default=dict)
    rules = serializers.JSONField(required=False, default=dict)
    branchIds = serializers.JSONField(source='branch_ids', required=False, default=list)
    disabledBranchIds = serializers.JSONField(source='disabled_branch_ids', required=False, default=list)
    autoApply = serializers.BooleanField(source='auto_apply', required=False, default=False)
    status = serializers.SerializerMethodField()
    discountLabel = serializers.SerializerMethodField()
    isShowingNow = serializers.SerializerMethodField()
    scheduleRestrictionSummary = serializers.SerializerMethodField()
    isActiveForBranch = serializers.SerializerMethodField()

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
            'discountFundedBy',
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
            'schedule',
            'rules',
            'branchIds',
            'disabledBranchIds',
            'autoApply',
            'status',
            'discountLabel',
            'isShowingNow',
            'scheduleRestrictionSummary',
            'isActiveForBranch',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'totalUsedCount', 'created_at', 'updated_at']

    def get_status(self, obj):
        branch_id = self.context.get('branch_id')
        if branch_id is not None:
            return get_offer_status_for_branch(obj, branch_id)
        return get_offer_status(obj)

    def get_discountLabel(self, obj):
        return format_discount_label(obj)

    def get_isActiveForBranch(self, obj):
        branch_id = self.context.get('branch_id')
        if branch_id is None:
            return bool(obj.is_active)
        return offer_is_enabled_for_branch(obj, branch_id)

    def get_isShowingNow(self, obj):
        from rb.offer_schedule_utils import offer_is_active_now

        branch_id = self.context.get('branch_id')
        if branch_id is not None and not offer_is_enabled_for_branch(obj, branch_id):
            return False
        return offer_is_active_now(obj)

    def get_scheduleRestrictionSummary(self, obj):
        from rb.offer_schedule_utils import summarize_offer_schedule_restriction

        branch_id = self.context.get('branch_id')
        return summarize_offer_schedule_restriction(obj, branch_id=branch_id)

    def validate_code(self, value):
        cleaned = (value or '').strip().upper()
        if not cleaned:
            raise serializers.ValidationError('Offer code is required.')
        return cleaned

    def validate(self, attrs):
        code = attrs.get('code') or (self.instance.code if self.instance else None)
        if code:
            qs = Offer.objects.filter(code__iexact=code)
            if self.instance:
                qs = qs.exclude(pk=self.instance.pk)
            if qs.exists():
                raise serializers.ValidationError({'code': 'This offer code is already in use.'})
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

        schedule = attrs.get('schedule')
        if schedule is None and self.instance:
            schedule = self.instance.schedule
        if schedule:
            from rb.offer_schedule_utils import validate_offer_schedule_payload

            try:
                attrs['schedule'] = validate_offer_schedule_payload(schedule)
            except ValueError as exc:
                raise serializers.ValidationError({'schedule': str(exc)}) from exc
            self._sync_legacy_dates_from_schedule(attrs, schedule)

        return attrs

    def _sync_legacy_dates_from_schedule(self, attrs, schedule: dict):
        from django.utils.dateparse import parse_datetime

        mode = schedule.get('mode') or 'date_range'
        if mode == 'date_range':
            date_range = schedule.get('date_range') or {}
            start_raw = date_range.get('start')
            end_raw = date_range.get('end')
            if start_raw and 'start_date' not in attrs:
                parsed = parse_datetime(str(start_raw))
                if parsed:
                    attrs['start_date'] = parsed
            if end_raw and 'end_date' not in attrs:
                parsed = parse_datetime(str(end_raw))
                if parsed:
                    attrs['end_date'] = parsed
        attrs['all_day'] = bool(schedule.get('all_day', True))

    def create(self, validated_data):
        restaurant_id = self.initial_data.get('restaurantId')
        restaurant = Restaurant.objects.get(pk=restaurant_id)
        return Offer.objects.create(restaurant=restaurant, **validated_data)

    def update(self, instance, validated_data):
        validated_data.pop('restaurant', None)
        return super().update(instance, validated_data)


class OfferPublicSerializer(OfferSerializer):
    applicableItemNames = serializers.SerializerMethodField()
    applicableCategoryNames = serializers.SerializerMethodField()
    bogoBuyItems = serializers.SerializerMethodField()
    bogoGetItems = serializers.SerializerMethodField()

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
            'applicableTo',
            'rules',
            'discountLabel',
            'serviceTypes',
            'status',
            'applicableItemNames',
            'applicableCategoryNames',
            'bogoBuyItems',
            'bogoGetItems',
        ]

    def _display_maps(self) -> dict[str, dict[int, str]]:
        cached = getattr(self, '_offer_display_maps', None)
        if cached is not None:
            return cached
        maps = self.context.get('offer_display_maps') or {}
        self._offer_display_maps = maps
        return maps

    def _items_by_id(self) -> dict[int, dict]:
        return self._display_maps().get('items_by_id', {})

    def _item_names(self) -> dict[int, str]:
        return {
            item_id: meta.get('name') or f'Item #{item_id}'
            for item_id, meta in self._items_by_id().items()
        }

    def _category_names(self) -> dict[int, str]:
        return self._display_maps().get('category_names_by_id', {})

    def get_applicableItemNames(self, obj):
        return resolve_applicable_item_names(obj, self._items_by_id())

    def get_applicableCategoryNames(self, obj):
        return resolve_applicable_category_names(obj, self._category_names())

    def get_bogoBuyItems(self, obj):
        return resolve_bogo_item_refs(obj, self._items_by_id(), side='buy')

    def get_bogoGetItems(self, obj):
        return resolve_bogo_item_refs(obj, self._items_by_id(), side='get')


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
        from rb.offer_services import resolve_marketplace_branch_for_offer

        branches = self.context.get('branches_by_restaurant', {}).get(obj.restaurant_id) or []
        resolved = resolve_marketplace_branch_for_offer(obj, branches)
        if resolved is not None:
            return resolved
        branch = self.context.get('branch_map', {}).get(obj.restaurant_id)
        return branch.id if branch else None

    def get_imageUrl(self, obj):
        from rb.customer_serializers import _absolute_media_url, _restaurant_cover_image
        from rb.offer_display import resolve_offer_food_image

        request = self.context.get('request')
        food_path = resolve_offer_food_image(obj, self._display_maps())
        if food_path:
            url = _absolute_media_url(request, food_path)
            if url:
                return url

        restaurant = obj.restaurant
        for gallery in (getattr(restaurant, 'food_gallery', None), getattr(restaurant, 'restaurant_gallery', None)):
            if gallery:
                url = _absolute_media_url(request, gallery[0])
                if url:
                    return url
        return _restaurant_cover_image(restaurant, request)


class OfferValidateSerializer(serializers.Serializer):
    valid = serializers.BooleanField()
    errors = serializers.ListField(child=serializers.CharField())
    discount_amount = serializers.DecimalField(max_digits=10, decimal_places=2)
    free_delivery = serializers.BooleanField()
    offer = OfferPublicSerializer(required=False)
