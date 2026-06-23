from rest_framework import serializers

from menu.models import AddOnGroup, AddOnOption, MenuCategory, MenuItem, MenuItemVariant


class AddOnOptionSerializer(serializers.ModelSerializer):
    class Meta:
        model = AddOnOption
        fields = '__all__'
        read_only_fields = ('id', 'group')


class AddOnGroupWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = AddOnGroup
        fields = ('name', 'is_required', 'min_select', 'max_select', 'is_active', 'sort_order')


class AddOnGroupSerializer(serializers.ModelSerializer):
    options = AddOnOptionSerializer(many=True, read_only=True)

    class Meta:
        model = AddOnGroup
        fields = '__all__'
        read_only_fields = ('id', 'item')


class MenuItemVariantSerializer(serializers.ModelSerializer):
    class Meta:
        model = MenuItemVariant
        fields = '__all__'
        read_only_fields = ('id', 'item')


class MenuItemSerializer(serializers.ModelSerializer):
    variants = MenuItemVariantSerializer(many=True, read_only=True)
    addon_groups = AddOnGroupSerializer(many=True, read_only=True)
    discounted_price = serializers.ReadOnlyField()

    class Meta:
        model = MenuItem
        fields = '__all__'
        read_only_fields = ('id', 'branch', 'slug', 'created_at', 'updated_at')


class MenuItemWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = MenuItem
        fields = (
            'category',
            'name',
            'description',
            'image',
            'food_type',
            'base_price',
            'discount_percent',
            'is_available',
            'is_featured',
            'is_active',
            'sort_order',
            'prep_time_minutes',
            'calories',
            'tags',
        )


class MenuCategorySerializer(serializers.ModelSerializer):
    items = MenuItemSerializer(many=True, read_only=True)
    item_count = serializers.SerializerMethodField()

    class Meta:
        model = MenuCategory
        fields = '__all__'
        read_only_fields = (
            'id',
            'branch',
            'slug',
            'is_disabled_by_admin',
            'disabled_reason',
            'created_at',
            'updated_at',
        )

    def get_item_count(self, obj):
        return obj.items.count()


class MenuCategoryWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = MenuCategory
        fields = ('name', 'description', 'image', 'sort_order', 'is_active')

    def validate_name(self, value):
        from menu.banned_words import contains_banned_word

        branch = self.context.get('branch')
        name = (value or '').strip()
        if not name:
            raise serializers.ValidationError('Category name is required.')

        if contains_banned_word(name):
            raise serializers.ValidationError('Category name contains inappropriate content.')

        if branch:
            qs = MenuCategory.objects.filter(
                branch__restaurant_id=branch.restaurant_id,
                name__iexact=name,
            )
            if self.instance:
                qs = qs.exclude(pk=self.instance.pk)
            if qs.exists():
                raise serializers.ValidationError(
                    'A category with this name already exists for this restaurant.'
                )
        return name
