from django.contrib import admin

from rb.device_provisioning_models import (
    BillingAdjustmentLog,
    BranchDeviceAllocation,
    SuperadminPricingConfig,
)


@admin.register(SuperadminPricingConfig)
class SuperadminPricingConfigAdmin(admin.ModelAdmin):
    list_display = (
        'id',
        'per_outlet_price',
        'kiosk_addon_price',
        'pos_addon_price',
        'kds_addon_price',
        'is_configured',
        'updated_at',
    )
    readonly_fields = ('updated_at',)


@admin.register(BranchDeviceAllocation)
class BranchDeviceAllocationAdmin(admin.ModelAdmin):
    list_display = (
        'id',
        'branch',
        'device_type',
        'quantity',
        'is_default',
        'updated_at',
    )
    list_filter = ('device_type', 'is_default')
    search_fields = ('branch__name', 'branch__restaurant__name')
    readonly_fields = ('created_at', 'updated_at')


@admin.register(BillingAdjustmentLog)
class BillingAdjustmentLogAdmin(admin.ModelAdmin):
    list_display = (
        'id',
        'branch',
        'delta_monthly_amount',
        'reason',
        'applied_at',
    )
    list_filter = ('reason',)
    search_fields = ('branch__name', 'branch__restaurant__name', 'notes')
    readonly_fields = ('applied_at',)
