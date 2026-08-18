from rest_framework import serializers

from menu.banned_words import contains_banned_word
from rb.models import Branch, CategoryRequest


class CategoryRequestCreateSerializer(serializers.Serializer):
    requested_name = serializers.CharField(max_length=100)
    requested_hsn = serializers.CharField(max_length=20, required=False, allow_blank=True, default='')
    branch_id = serializers.IntegerField()

    def validate_requested_name(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError('Category name is required.')
        if contains_banned_word(cleaned):
            raise serializers.ValidationError('Category name contains inappropriate content.')
        return cleaned

    def validate(self, attrs):
        branch_id = attrs['branch_id']
        branch = Branch.objects.select_related('restaurant').filter(pk=branch_id).first()
        if branch is None:
            raise serializers.ValidationError({'branch_id': 'Branch not found.'})

        request = self.context['request']
        from menu.permissions import staff_has_menu_branch_access

        if not staff_has_menu_branch_access(request.user, branch_id):
            raise serializers.ValidationError({'branch_id': 'You do not have access to this branch.'})

        attrs['branch'] = branch
        attrs['restaurant'] = branch.restaurant

        cleaned_name = attrs['requested_name'].strip()
        if CategoryRequest.objects.filter(
            branch=branch,
            requested_name__iexact=cleaned_name,
            status=CategoryRequest.Status.PENDING,
        ).exists():
            raise serializers.ValidationError(
                {'requested_name': 'A pending request for this category name already exists for this branch.'}
            )

        return attrs

    def create(self, validated_data):
        return CategoryRequest.objects.create(
            requested_name=validated_data['requested_name'].strip(),
            requested_hsn=(validated_data.get('requested_hsn') or '').strip(),
            restaurant=validated_data['restaurant'],
            branch=validated_data['branch'],
            requested_by=self.context['request'].user,
        )


class CategoryRequestOwnerSerializer(serializers.ModelSerializer):
    class Meta:
        model = CategoryRequest
        fields = [
            'id',
            'requested_name',
            'requested_hsn',
            'status',
            'admin_note',
            'resulting_food_category_id',
            'created_at',
            'updated_at',
            'reviewed_at',
        ]


class CategoryRequestAdminSerializer(serializers.ModelSerializer):
    restaurant_id = serializers.IntegerField(source='restaurant.id', read_only=True)
    restaurant_name = serializers.CharField(source='restaurant.name', read_only=True)
    branch_id = serializers.IntegerField(source='branch.id', read_only=True)
    branch_name = serializers.CharField(source='branch.name', read_only=True)
    requested_by_id = serializers.IntegerField(source='requested_by.id', read_only=True)
    requested_by_name = serializers.SerializerMethodField()
    reviewed_by_name = serializers.SerializerMethodField()

    class Meta:
        model = CategoryRequest
        fields = [
            'id',
            'requested_name',
            'requested_hsn',
            'status',
            'admin_note',
            'restaurant_id',
            'restaurant_name',
            'branch_id',
            'branch_name',
            'requested_by_id',
            'requested_by_name',
            'reviewed_by_name',
            'resulting_food_category_id',
            'created_at',
            'updated_at',
            'reviewed_at',
        ]

    def get_requested_by_name(self, obj):
        user = obj.requested_by
        full = (getattr(user, 'full_name', '') or '').strip()
        return full or user.username or user.email

    def get_reviewed_by_name(self, obj):
        if obj.reviewed_by_id is None:
            return None
        user = obj.reviewed_by
        full = (getattr(user, 'full_name', '') or '').strip()
        return full or user.username or user.email


class CategoryRequestApproveSerializer(serializers.Serializer):
    tax_category_id = serializers.IntegerField(required=False, allow_null=True)

    def validate(self, attrs):
        tax_category_id = attrs.get('tax_category_id')
        if tax_category_id is None:
            attrs['tax_category'] = None
            return attrs
        from rb.tax_models import TaxCategory, is_menu_assignable_tax_category

        tax_category = TaxCategory.objects.filter(pk=tax_category_id, is_active=True).first()
        if tax_category is None:
            raise serializers.ValidationError({'tax_category_id': 'Tax category not found.'})
        if not is_menu_assignable_tax_category(tax_category):
            raise serializers.ValidationError(
                {'tax_category_id': 'Only food or beverage tax categories can be assigned here.'}
            )
        attrs['tax_category'] = tax_category
        return attrs


class CategoryRequestRejectSerializer(serializers.Serializer):
    admin_note = serializers.CharField()

    def validate_admin_note(self, value):
        cleaned = (value or '').strip()
        if not cleaned:
            raise serializers.ValidationError('A rejection reason is required.')
        return cleaned
