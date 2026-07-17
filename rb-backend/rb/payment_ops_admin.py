"""Read-only Django admin visibility into payment / fulfillment mismatches."""

from django.contrib import admin

from rb.models import KioskPaymentSession, PaidUnfulfilledKioskPaymentSession
from rb.order_models import (
    CustomerCheckoutPaymentSession,
    Order,
    PaidCancelledOrRejectedOrder,
    PaidUnfulfilledCheckoutSession,
)


class ReadOnlyModelAdmin(admin.ModelAdmin):
    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False

    def has_change_permission(self, request, obj=None):
        # Allow opening the change form (all fields readonly); block POST saves.
        return request.method in ('GET', 'HEAD')

    def get_readonly_fields(self, request, obj=None):
        return [field.name for field in self.model._meta.fields]


@admin.register(PaidUnfulfilledCheckoutSession)
class PaidUnfulfilledCheckoutSessionAdmin(ReadOnlyModelAdmin):
    list_display = (
        'id',
        'reference',
        'user',
        'amount',
        'order_type',
        'razorpay_order_id',
        'razorpay_payment_id',
        'paid_at',
        'created_at',
        'expires_at',
    )
    list_filter = ('order_type', 'payment_method')
    search_fields = (
        'id',
        'reference',
        'razorpay_order_id',
        'razorpay_payment_id',
        'user__email',
        'user__username',
        'user__full_name',
    )
    ordering = ('-paid_at', '-created_at')

    def get_queryset(self, request):
        return (
            super()
            .get_queryset(request)
            .filter(
                status=CustomerCheckoutPaymentSession.Status.PAID,
                order_id__isnull=True,
            )
            .select_related('user')
        )


@admin.register(PaidUnfulfilledKioskPaymentSession)
class PaidUnfulfilledKioskPaymentSessionAdmin(ReadOnlyModelAdmin):
    list_display = (
        'id',
        'reference',
        'kiosk',
        'amount',
        'payment_method',
        'razorpay_order_id',
        'razorpay_payment_id',
        'paid_at',
        'created_at',
        'expires_at',
    )
    list_filter = ('payment_method',)
    search_fields = (
        'id',
        'reference',
        'razorpay_order_id',
        'razorpay_payment_id',
        'kiosk__name',
        'kiosk__branch__name',
    )
    ordering = ('-paid_at', '-created_at')

    def get_queryset(self, request):
        return (
            super()
            .get_queryset(request)
            .filter(
                status=KioskPaymentSession.Status.PAID,
                order_id__isnull=True,
            )
            .select_related('kiosk', 'kiosk__branch')
        )


@admin.register(PaidCancelledOrRejectedOrder)
class PaidCancelledOrRejectedOrderAdmin(ReadOnlyModelAdmin):
    list_display = (
        'id',
        'order_number',
        'user',
        'total_amount',
        'status',
        'payment_status',
        'service_type',
        'linked_razorpay_order_id',
        'linked_razorpay_payment_id',
        'cancelled_at',
        'created_at',
    )
    list_filter = ('status', 'service_type', 'order_source')
    search_fields = (
        'id',
        'order_number',
        'user__email',
        'user__username',
        'user__full_name',
        'checkout_payment_sessions__razorpay_order_id',
        'checkout_payment_sessions__razorpay_payment_id',
        'kiosk_payment_sessions__razorpay_order_id',
        'kiosk_payment_sessions__razorpay_payment_id',
    )
    ordering = ('-cancelled_at', '-created_at')

    @admin.display(description='Razorpay order id')
    def linked_razorpay_order_id(self, obj):
        session = obj.checkout_payment_sessions.order_by('-created_at').first()
        if session and session.razorpay_order_id:
            return session.razorpay_order_id
        kiosk_session = obj.kiosk_payment_sessions.order_by('-created_at').first()
        return (kiosk_session.razorpay_order_id if kiosk_session else '') or '—'

    @admin.display(description='Razorpay payment id')
    def linked_razorpay_payment_id(self, obj):
        session = obj.checkout_payment_sessions.order_by('-created_at').first()
        if session and session.razorpay_payment_id:
            return session.razorpay_payment_id
        kiosk_session = obj.kiosk_payment_sessions.order_by('-created_at').first()
        return (kiosk_session.razorpay_payment_id if kiosk_session else '') or '—'

    def get_queryset(self, request):
        return (
            super()
            .get_queryset(request)
            .filter(
                payment_status=Order.PaymentStatus.PAID,
                status__in=[Order.Status.CANCELLED, Order.Status.REJECTED],
            )
            .select_related('user')
            .prefetch_related('checkout_payment_sessions', 'kiosk_payment_sessions')
        )
