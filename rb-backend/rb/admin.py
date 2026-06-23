from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin

from rb.models import Branch, CustomerAddress, CustomerProfile, Floor, OTP, Permission, Restaurant, RestaurantStaff, Role, Table, User


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    list_display = ('username', 'email', 'full_name', 'role', 'auth_provider', 'is_active', 'created_at')
    list_filter = ('role', 'auth_provider', 'is_active', 'is_staff')
    search_fields = ('username', 'email', 'full_name', 'phone')
    ordering = ('-created_at',)
    fieldsets = (
        (None, {'fields': ('username', 'password')}),
        ('Personal info', {'fields': ('full_name', 'email', 'phone')}),
        ('ReserveBites', {'fields': ('role', 'auth_provider', 'google_id')}),
        ('Permissions', {'fields': ('is_active', 'is_staff', 'is_superuser', 'groups', 'user_permissions')}),
    )
    add_fieldsets = (
        (None, {
            'classes': ('wide',),
            'fields': ('username', 'email', 'full_name', 'password1', 'password2', 'role', 'auth_provider'),
        }),
    )


@admin.register(Restaurant)
class RestaurantAdmin(admin.ModelAdmin):
    list_display = ('name', 'slug', 'owner', 'is_active', 'created_at')
    search_fields = ('name', 'slug', 'owner__username')
    list_filter = ('is_active',)


@admin.register(Branch)
class BranchAdmin(admin.ModelAdmin):
    list_display = ('name', 'branch_code', 'restaurant', 'city', 'is_active', 'created_at')
    search_fields = ('name', 'branch_code', 'restaurant__name')
    list_filter = ('is_active', 'city')


@admin.register(Floor)
class FloorAdmin(admin.ModelAdmin):
    list_display = ('name', 'branch', 'display_order', 'is_active', 'created_at')
    list_filter = ('is_active',)
    search_fields = ('name', 'branch__name')


@admin.register(Table)
class TableAdmin(admin.ModelAdmin):
    list_display = (
        'table_number',
        'branch',
        'floor',
        'capacity',
        'min_capacity',
        'shape',
        'status',
        'is_active',
        'version',
    )
    list_filter = ('status', 'is_active', 'shape', 'zone')
    search_fields = ('table_number', 'branch__name', 'branch__restaurant__name')
    readonly_fields = ('qr_token', 'merge_group_id')


@admin.register(RestaurantStaff)
class RestaurantStaffAdmin(admin.ModelAdmin):
    list_display = ('user', 'restaurant', 'branch', 'role', 'is_active', 'joined_at')
    list_filter = ('role', 'is_active')
    search_fields = ('user__username', 'restaurant__name')


@admin.register(OTP)
class OTPAdmin(admin.ModelAdmin):
    list_display = ('email', 'otp', 'is_used', 'created_at', 'expires_at')
    list_filter = ('is_used',)
    search_fields = ('email',)


@admin.register(CustomerProfile)
class CustomerProfileAdmin(admin.ModelAdmin):
    list_display = ('user', 'loyalty_points', 'updated_at')
    search_fields = ('user__username', 'user__email')


@admin.register(CustomerAddress)
class CustomerAddressAdmin(admin.ModelAdmin):
    list_display = ('label', 'user', 'city', 'is_default', 'created_at')
    list_filter = ('is_default',)
    search_fields = ('label', 'user__username', 'house_no', 'building', 'area', 'city')


@admin.register(Permission)
class PermissionAdmin(admin.ModelAdmin):
    list_display = ('name', 'codename', 'created_at')
    search_fields = ('name', 'codename')


@admin.register(Role)
class RoleAdmin(admin.ModelAdmin):
    list_display = ('name', 'slug', 'panel', 'created_at')
    search_fields = ('name', 'slug')
    filter_horizontal = ('permissions',)
