from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin


from rb.models import Branch, CustomerAddress, CustomerProfile, Kiosk, OTP, Permission, Restaurant, RestaurantStaff, Role, User
from rb.order_models import Cart, CartItem, Order, OrderItem, TakeawaySettings

from rb.models import Branch, CustomerAddress, CustomerProfile, OTP, Permission, Restaurant, RestaurantStaff, Role, User
from rb.order_models import Cart, CartItem, DeliveryAgent, DeliveryAgentProfile, DriveThroughSettings, Order, OrderItem, TakeawaySettings
from rb.delivery_earnings_models import (
    AgentPayout,
    DeliveryAgentEarning,
    DeliveryPricingConfig,
    MilestoneRule,
    PeakHourRule,
    SpecialBonus,
)

admin.site.register(Order)
admin.site.register(OrderItem)
admin.site.register(TakeawaySettings)
admin.site.register(DriveThroughSettings)
admin.site.register(DeliveryPricingConfig)
admin.site.register(PeakHourRule)
admin.site.register(SpecialBonus)
admin.site.register(MilestoneRule)
admin.site.register(DeliveryAgentEarning)
admin.site.register(AgentPayout)
admin.site.register(Cart)
admin.site.register(CartItem)
admin.site.register(DeliveryAgentProfile)
admin.site.register(DeliveryAgent)


admin.site.register(Kiosk)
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
    list_display = (
        'name', 'branch_code', 'restaurant', 'city', 'delivery_radius_km', 'is_active', 'created_at',
    )
    search_fields = ('name', 'branch_code', 'restaurant__name')
    list_filter = ('is_active', 'city')
    fieldsets = (
        (None, {
            'fields': (
                'restaurant', 'name', 'branch_code', 'is_primary', 'is_active', 'accepts_takeaway',
            ),
        }),
        ('Address', {
            'fields': (
                'address', 'address_line1', 'address_line2', 'city', 'state', 'pincode',
                'google_maps_link', 'latitude', 'longitude', 'delivery_radius_km',
            ),
        }),
        ('Contact & hours', {
            'fields': ('phone', 'email', 'operating_hours'),
        }),
    )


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
