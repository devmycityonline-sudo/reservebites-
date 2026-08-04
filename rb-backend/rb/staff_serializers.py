from django.db import transaction
from rest_framework import serializers

from rb.models import Branch, RestaurantStaff, User
from rb.staff_password_validation import validate_staff_password_strength
from rb.staff_role_presets import (
    ACCESS_ROLES,
    db_role_for_access_role,
    detect_access_role,
    resolve_role_and_permissions,
)


class StaffCreateSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=150)
    password = serializers.CharField(write_only=True)
    name = serializers.CharField(max_length=200)
    email = serializers.EmailField(required=False, allow_blank=True, default='')
    phone = serializers.CharField(required=False, allow_blank=True, default='', max_length=15)
    branch_id = serializers.IntegerField(required=True)
    role = serializers.ChoiceField(choices=[(r, r) for r in ACCESS_ROLES], required=False)
    # Accepted only when it exactly matches a fixed role preset; otherwise rejected.
    # Prefer sending `role` — permissions are always derived server-side.
    permissions = serializers.JSONField(required=False)

    def validate_username(self, value):
        username = value.strip()
        if User.objects.filter(username__iexact=username).exists():
            raise serializers.ValidationError('This username is already taken.')
        return username

    def validate_password(self, value):
        return validate_staff_password_strength(value)

    def validate_email(self, value):
        cleaned = (value or '').strip()
        if not cleaned:
            return None
        if User.objects.filter(email=cleaned).exists():
            raise serializers.ValidationError('A user with this email already exists.')
        return cleaned

    def validate(self, attrs):
        restaurant = self.context['restaurant']
        branch_id = attrs.get('branch_id')
        branch = Branch.objects.filter(id=branch_id, restaurant=restaurant, is_active=True).first()
        if branch is None:
            raise serializers.ValidationError({'branch_id': 'Invalid branch for this restaurant.'})
        attrs['branch'] = branch

        access_role, permissions = resolve_role_and_permissions(
            role=attrs.get('role'),
            permissions=attrs.get('permissions'),
        )
        attrs['access_role'] = access_role
        attrs['permissions'] = permissions
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        restaurant = self.context['restaurant']
        created_by = self.context['request'].user
        branch = validated_data.get('branch')
        access_role = validated_data['access_role']
        permissions = validated_data['permissions']

        user = User.objects.create_user(
            username=validated_data['username'],
            password=validated_data['password'],
            email=validated_data.get('email'),
            phone=(validated_data.get('phone') or '').strip() or None,
            full_name=validated_data['name'],
            role=User.Role.RESTAURANT_STAFF,
        )

        return RestaurantStaff.objects.create(
            user=user,
            restaurant=restaurant,
            branch=branch,
            role=db_role_for_access_role(access_role),
            permissions=permissions,
            created_by=created_by,
            is_active=True,
        )


class StaffUpdateSerializer(serializers.ModelSerializer):
    name = serializers.CharField(required=False, write_only=True)
    email = serializers.EmailField(required=False, write_only=True)
    phone = serializers.CharField(required=False, write_only=True, allow_blank=True)
    branch_id = serializers.IntegerField(required=False, allow_null=True, write_only=True)
    role = serializers.ChoiceField(
        choices=[(r, r) for r in ACCESS_ROLES],
        required=False,
        write_only=True,
    )

    class Meta:
        model = RestaurantStaff
        fields = ['branch_id', 'is_active', 'permissions', 'role', 'name', 'email', 'phone']

    def validate(self, attrs):
        branch_id = attrs.pop('branch_id', serializers.empty)
        if branch_id is not serializers.empty:
            if branch_id is None:
                raise serializers.ValidationError({'branch_id': 'A branch is required.'})
            branch = Branch.objects.filter(
                id=branch_id,
                restaurant=self.instance.restaurant,
                is_active=True,
            ).first()
            if branch is None:
                raise serializers.ValidationError({'branch_id': 'Invalid branch for this restaurant.'})
            attrs['branch'] = branch

        role = attrs.pop('role', serializers.empty)
        permissions = attrs.pop('permissions', serializers.empty)
        if role is not serializers.empty or permissions is not serializers.empty:
            access_role, derived = resolve_role_and_permissions(
                role=None if role is serializers.empty else role,
                permissions=None if permissions is serializers.empty else permissions,
            )
            attrs['role'] = db_role_for_access_role(access_role)
            attrs['permissions'] = derived

        return attrs

    def update(self, instance, validated_data):
        user_fields = {}
        if 'name' in validated_data:
            user_fields['full_name'] = validated_data.pop('name')
        if 'email' in validated_data:
            email = (validated_data.pop('email') or '').strip() or None
            user_fields['email'] = email
        if 'phone' in validated_data:
            phone = (validated_data.pop('phone') or '').strip() or None
            user_fields['phone'] = phone

        if user_fields:
            for key, value in user_fields.items():
                setattr(instance.user, key, value)
            instance.user.save(update_fields=list(user_fields.keys()))

        instance = super().update(instance, validated_data)

        if 'is_active' in validated_data:
            instance.user.is_active = instance.is_active
            instance.user.save(update_fields=['is_active'])

        return instance


class StaffDetailSerializer(serializers.ModelSerializer):
    user_id = serializers.IntegerField(source='user.id', read_only=True)
    name = serializers.CharField(source='user.full_name', read_only=True)
    username = serializers.CharField(source='user.username', read_only=True)
    email = serializers.EmailField(source='user.email', read_only=True)
    phone = serializers.CharField(source='user.phone', read_only=True)
    branch_name = serializers.SerializerMethodField()
    permissions = serializers.SerializerMethodField()
    role = serializers.SerializerMethodField()
    created_at = serializers.DateTimeField(source='joined_at', read_only=True)
    has_pos_pin = serializers.SerializerMethodField()

    class Meta:
        model = RestaurantStaff
        fields = [
            'id',
            'user_id',
            'name',
            'username',
            'email',
            'phone',
            'branch',
            'branch_name',
            'is_active',
            'role',
            'permissions',
            'created_at',
            'has_pos_pin',
        ]

    def get_branch_name(self, obj):
        return obj.branch.name if obj.branch_id else None

    def get_permissions(self, obj):
        return obj.get_permissions()

    def get_role(self, obj):
        """Access Level id when permissions match a fixed preset; null if custom/legacy."""
        # Use stored JSON (not get_permissions inventory inference) so legacy POS-only
        # rows without an inventory key still match the POS Manager preset.
        return detect_access_role(obj.permissions or {})

    def get_has_pos_pin(self, obj):
        from rb.models import StaffPosPin

        if not obj.branch_id:
            return StaffPosPin.objects.filter(staff_user_id=obj.user_id).exists()
        return StaffPosPin.objects.filter(staff_user_id=obj.user_id, branch_id=obj.branch_id).exists()
