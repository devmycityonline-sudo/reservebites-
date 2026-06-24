from rest_framework import serializers

from rb.models import Branch, Restaurant, User


class OwnerRestaurantListSerializer(serializers.ModelSerializer):
    branch_count = serializers.SerializerMethodField()

    class Meta:
        model = Restaurant
        fields = (
            'id',
            'name',
            'slug',
            'logo',
            'banner',
            'description',
            'approval_status',
            'cuisine_types',
            'service_types',
            'is_active',
            'city',
            'state',
            'branch_count',
        )

    def get_branch_count(self, obj):
        return obj.branches.count()


class OwnerRestaurantDetailSerializer(serializers.ModelSerializer):
    approved_by_name = serializers.SerializerMethodField()
    branch_count = serializers.SerializerMethodField()

    class Meta:
        model = Restaurant
        fields = (
            'id',
            'name',
            'slug',
            'logo',
            'banner',
            'description',
            'approval_status',
            'approved_at',
            'approved_by',
            'approved_by_name',
            'rejection_reason',
            'fssai_number',
            'gst_number',
            'pan_number',
            'cuisine_types',
            'service_types',
            'is_active',
            'city',
            'state',
            'avg_cost_for_two',
            'price_range',
            'operating_hours',
            'seating_capacity',
            'seating_type',
            'delivery_radius_km',
            'delivery_type',
            'google_maps_link',
            'restaurant_gallery',
            'food_gallery',
            'branch_count',
            'created_at',
        )
        read_only_fields = (
            'id',
            'name',
            'slug',
            'approval_status',
            'approved_at',
            'approved_by',
            'approved_by_name',
            'rejection_reason',
            'fssai_number',
            'gst_number',
            'pan_number',
            'branch_count',
            'created_at',
        )

    def get_approved_by_name(self, obj):
        if obj.approved_by_id:
            return obj.approved_by.full_name or obj.approved_by.username
        return None

    def get_branch_count(self, obj):
        return obj.branches.count()


class OwnerRestaurantUpdateSerializer(serializers.ModelSerializer):
    VALID_SERVICE_TYPES = frozenset({'delivery', 'dine_in', 'takeaway', 'drive_through'})

    class Meta:
        model = Restaurant
        fields = (
            'description',
            'logo',
            'banner',
            'cuisine_types',
            'service_types',
            'avg_cost_for_two',
            'price_range',
            'operating_hours',
            'seating_capacity',
            'seating_type',
            'delivery_radius_km',
            'delivery_type',
            'google_maps_link',
            'restaurant_gallery',
            'food_gallery',
        )

    def validate_service_types(self, value):
        if not value:
            raise serializers.ValidationError('Select at least one service type.')
        invalid = set(value) - self.VALID_SERVICE_TYPES
        if invalid:
            raise serializers.ValidationError(
                f'Invalid service types: {", ".join(sorted(invalid))}'
            )
        return value


class OwnerBranchSerializer(serializers.ModelSerializer):
    class Meta:
        model = Branch
        fields = (
            'id',
            'name',
            'branch_code',
            'address_line1',
            'address_line2',
            'city',
            'state',
            'pincode',
            'phone',
            'email',
            'google_maps_link',
            'operating_hours',
            'is_primary',
            'is_active',
            'created_at',
        )


class OwnerBranchWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = Branch
        fields = (
            'name',
            'address_line1',
            'address_line2',
            'city',
            'state',
            'pincode',
            'phone',
            'email',
            'google_maps_link',
            'operating_hours',
            'is_active',
        )

    def validate_name(self, value):
        name = (value or '').strip()
        if not name:
            raise serializers.ValidationError('Branch name is required.')
        return name
