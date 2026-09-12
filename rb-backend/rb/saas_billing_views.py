from datetime import timedelta
from decimal import Decimal

from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.views import APIView

from rb.permissions import IsSuperAdmin
from rb.restaurant_permissions import IsRestaurantOwner, get_owner_restaurant_or_404
from rb.saas_billing_models import (
    AddonModule,
    BranchAddonSubscription,
    Invoice,
    PricingOffer,
    RestaurantSubscription,
    SaaSBillingConfig,
    SubscriptionPlan,
    get_manual_offline_billing,
    get_trial_period_days,
)
from rb.saas_billing_serializers import (
    ActivateAddonsOnlySerializer,
    ActivateSubscriptionSerializer,
    AddonModuleSerializer,
    BranchAddonSubscriptionSerializer,
    InvoiceSerializer,
    PricingOfferSerializer,
    RedeemCouponSerializer,
    RestaurantSubscriptionSerializer,
    SaaSBillingConfigSerializer,
    SubscriptionPlanSerializer,
    UpsertBranchAddonSerializer,
)
from rb.saas_billing_services import (
    calculate_invoice_for_restaurant,
    create_trial_subscription,
    ensure_outstanding_invoice_payment_link,
    finalize_subscription_activation,
    get_subscription_access_payload,
    get_plan_quotes_for_restaurant,
    queue_addon_proration,
    queue_plan_change_proration,
    redeem_coupon,
    restaurant_saas_write_allowed,
    saas_online_billing_required,
    saas_razorpay_payments_enabled,
    try_complete_saas_billing_cycle,
)
from rb.saas_razorpay import (
    create_mandate_order,
    create_saas_customer,
    create_saas_subscription,
    ensure_razorpay_plans_for_subscription_plan,
    fetch_razorpay_payment,
    format_saas_payment_method_summary,
    handle_saas_addon_payment_link_webhook,
    handle_saas_razorpay_webhook_event,
    handle_saas_subscription_webhook_event,
    saas_checkout_prefill_for_owner,
    verify_saas_mandate_payment,
)
from rb.kiosk_razorpay import get_razorpay_key_id, verify_razorpay_webhook_signature
from rb.utils import error_response, success_list_response, success_response, validation_error_response


class OwnerPlansListView(APIView):
    permission_classes = [IsAuthenticated, IsRestaurantOwner]

    def get(self, request):
        plans = SubscriptionPlan.objects.filter(is_active=True)
        return success_list_response(SubscriptionPlanSerializer(plans, many=True).data)


class PublicSaasTrialConfigView(APIView):
    """Public read of configured free-trial length (marketing / registration copy)."""

    permission_classes = [AllowAny]

    def get(self, request):
        return success_response({'trial_period_days': get_trial_period_days()})


class OwnerAddonsCatalogView(APIView):
    permission_classes = [IsAuthenticated, IsRestaurantOwner]

    def get(self, request):
        # Delivery stays platform-included. Captain App + extra branches are sellable add-ons.
        addons = AddonModule.objects.filter(is_active=True).exclude(code='delivery')
        return success_list_response(AddonModuleSerializer(addons, many=True).data)


class OwnerSubscriptionView(APIView):
    permission_classes = [IsAuthenticated, IsRestaurantOwner]

    def get(self, request, restaurant_id):
        restaurant = get_owner_restaurant_or_404(request.user, restaurant_id)
        sub = create_trial_subscription(restaurant)
        data = RestaurantSubscriptionSerializer(sub).data
        branch = None
        branch_id = request.query_params.get('branch_id')
        if branch_id:
            branch = restaurant.branches.filter(pk=branch_id).first()
        data['access'] = get_subscription_access_payload(restaurant, branch=branch)
        return success_response(data)


class OwnerInvoicePreviewView(APIView):
    permission_classes = [IsAuthenticated, IsRestaurantOwner]

    def get(self, request, restaurant_id):
        restaurant = get_owner_restaurant_or_404(request.user, restaurant_id)
        create_trial_subscription(restaurant)
        now = timezone.now()
        cycle = request.query_params.get('billing_cycle')
        period_end = now + timedelta(days=365 if cycle == 'annual' else 30)
        plan_override = None
        plan_id = request.query_params.get('plan_id')
        addons_only = str(request.query_params.get('addons_only') or '').lower() in (
            '1',
            'true',
            'yes',
        )
        if plan_id and not addons_only:
            plan_override = get_object_or_404(SubscriptionPlan, pk=plan_id, is_active=True)
        calc = calculate_invoice_for_restaurant(
            restaurant,
            now,
            period_end,
            billing_cycle=cycle,
            plan_override=plan_override,
            omit_plan=addons_only,
        )
        return success_response(
            {
                'subtotal': str(calc.subtotal),
                'discount_total': str(calc.discount_total),
                'gst_percent': str(calc.gst_percent),
                'gst_amount': str(calc.gst_amount),
                'grand_total': str(calc.grand_total),
                'plan_portion': str(calc.plan_portion),
                'addon_portion': str(calc.addon_portion),
                'billing_cycle': calc.billing_cycle,
                'line_items': [
                    {
                        'branch_id': li.branch_id,
                        'item_type': li.item_type,
                        'description': li.description,
                        'quantity': li.quantity,
                        'unit_price': str(li.unit_price),
                        'discount_applied': str(li.discount_applied),
                        'line_total': str(li.line_total),
                    }
                    for li in calc.line_items
                ],
            }
        )


class OwnerPlanQuotesView(APIView):
    """Per-plan prices with offer discounts for the owner plans page."""

    permission_classes = [IsAuthenticated, IsRestaurantOwner]

    def get(self, request, restaurant_id):
        restaurant = get_owner_restaurant_or_404(request.user, restaurant_id)
        create_trial_subscription(restaurant)
        cycle = request.query_params.get('billing_cycle') or 'monthly'
        if cycle not in ('monthly', 'annual'):
            return error_response('Invalid billing_cycle.', status.HTTP_400_BAD_REQUEST)
        return success_response(get_plan_quotes_for_restaurant(restaurant, billing_cycle=cycle))


class OwnerInvoiceListView(APIView):
    permission_classes = [IsAuthenticated, IsRestaurantOwner]

    def get(self, request, restaurant_id):
        restaurant = get_owner_restaurant_or_404(request.user, restaurant_id)
        invoices = Invoice.objects.filter(restaurant=restaurant).prefetch_related('line_items', 'line_items__branch')
        return success_list_response(InvoiceSerializer(invoices, many=True).data)


class OwnerInvoiceDetailView(APIView):
    permission_classes = [IsAuthenticated, IsRestaurantOwner]

    def get(self, request, restaurant_id, pk):
        restaurant = get_owner_restaurant_or_404(request.user, restaurant_id)
        invoice = get_object_or_404(
            Invoice.objects.prefetch_related('line_items', 'line_items__branch'),
            pk=pk,
            restaurant=restaurant,
        )
        if request.query_params.get('format') == 'html':
            from django.http import HttpResponse

            rows = ''.join(
                f'<tr><td>{li.branch.name if li.branch_id else "—"}</td>'
                f'<td>{li.description}</td><td>{li.quantity}</td>'
                f'<td>₹{li.unit_price}</td><td>₹{li.discount_applied}</td>'
                f'<td>₹{li.line_total}</td></tr>'
                for li in invoice.line_items.all()
            )
            html = f"""<!doctype html><html><head><meta charset="utf-8"><title>Invoice #{invoice.id}</title>
            <style>body{{font-family:sans-serif;padding:24px}} table{{border-collapse:collapse;width:100%}}
            td,th{{border:1px solid #ddd;padding:8px;text-align:left}} h1{{color:#ea580c}}</style></head>
            <body><h1>ReserveBites Invoice #{invoice.id}</h1>
            <p>{restaurant.name}<br>Period: {invoice.period_start.date()} → {invoice.period_end.date()}
            <br>Billing cycle: {invoice.billing_cycle}</p>
            <table><thead><tr><th>Branch</th><th>Item</th><th>Qty</th><th>Unit</th><th>Discount</th><th>Total</th></tr></thead>
            <tbody>{rows}</tbody></table>
            <p>Subtotal: ₹{invoice.subtotal}<br>Discount: ₹{invoice.discount_total}<br>
            GST: ₹{invoice.gst_amount}<br><strong>Grand total: ₹{invoice.grand_total}</strong></p>
            <p><em>Print this page to save as PDF.</em></p>
            <script>window.onload=()=>window.print()</script></body></html>"""
            return HttpResponse(html, content_type='text/html')
        return success_response(InvoiceSerializer(invoice).data)

    def post(self, request, restaurant_id, pk):
        """Create or return a restaurant-panel payment link for an unpaid invoice."""
        restaurant = get_owner_restaurant_or_404(request.user, restaurant_id)
        invoice = get_object_or_404(Invoice, pk=pk, restaurant=restaurant)
        if invoice.status == Invoice.Status.PAID:
            return error_response('This invoice is already paid.', status.HTTP_400_BAD_REQUEST)
        from rb.saas_razorpay import payment_link_is_paid

        if invoice.razorpay_addon_order_id and payment_link_is_paid(invoice.razorpay_addon_order_id):
            try_complete_saas_billing_cycle(invoice)
            invoice.refresh_from_db()
            return success_response(InvoiceSerializer(invoice).data)
        invoice = ensure_outstanding_invoice_payment_link(invoice)
        if not (invoice.razorpay_addon_payment_link or '').strip():
            return error_response(
                'Could not create a payment link. Try again or contact support.',
                status.HTTP_502_BAD_GATEWAY,
            )
        return success_response(InvoiceSerializer(invoice).data)


class OwnerBranchAddonsView(APIView):
    permission_classes = [IsAuthenticated, IsRestaurantOwner]

    def get(self, request, restaurant_id):
        restaurant = get_owner_restaurant_or_404(request.user, restaurant_id)
        rows = BranchAddonSubscription.objects.filter(
            branch__restaurant=restaurant,
        ).select_related('addon', 'branch')
        return success_list_response(BranchAddonSubscriptionSerializer(rows, many=True).data)

    def put(self, request, restaurant_id):
        restaurant = get_owner_restaurant_or_404(request.user, restaurant_id)
        if not restaurant_saas_write_allowed(restaurant):
            return error_response(
                'Subscription is past due. Activate a plan to change add-ons.',
                status.HTTP_403_FORBIDDEN,
            )
        serializer = UpsertBranchAddonSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        branch = get_object_or_404(
            restaurant.branches.all(),
            pk=serializer.validated_data['branch_id'],
        )
        addon = get_object_or_404(AddonModule, pk=serializer.validated_data['addon_id'], is_active=True)
        if addon.code == 'delivery':
            return error_response(
                f'{addon.name} is included for every restaurant and cannot be purchased as an add-on.',
                status.HTTP_400_BAD_REQUEST,
            )
        if addon.code == 'branch':
            return error_response(
                'Add another outlet from Branches. Extra branches are billed automatically at the plan per-branch rate.',
                status.HTTP_400_BAD_REQUEST,
            )
        qty = serializer.validated_data['quantity']
        confirm = serializer.validated_data['confirm_proration']
        sub = create_trial_subscription(restaurant)
        plan = sub.plan

        from rb.saas_device_entitlements import (
            billable_units_for_branch_addon,
            get_minimum_device_quantity,
            is_device_addon_code,
        )

        if is_device_addon_code(addon.code):
            minimum = get_minimum_device_quantity(branch, addon.code)
            if qty < minimum:
                from rb.saas_device_entitlements import device_quantity_floor_error

                return error_response(
                    device_quantity_floor_error(addon.code, minimum, qty),
                    status.HTTP_400_BAD_REQUEST,
                )

        existing = BranchAddonSubscription.objects.filter(branch=branch, addon=addon).first()
        old_qty = existing.quantity if existing and existing.is_active else 0

        old_billable = (
            billable_units_for_branch_addon(branch, addon.code, old_qty, plan=plan)
            if is_device_addon_code(addon.code)
            else (old_qty if old_qty > 0 else 0)
        )
        new_billable = (
            billable_units_for_branch_addon(branch, addon.code, qty, plan=plan)
            if is_device_addon_code(addon.code)
            else (1 if qty > 0 else 0)
        )
        delta_billable = new_billable - old_billable

        # Preview proration when billable units increase mid-cycle on an active paid subscription
        proration_preview = None
        if (
            sub.status == RestaurantSubscription.Status.ACTIVE
            and sub.current_period_start
            and sub.current_period_end
            and delta_billable > 0
        ):
            from rb.saas_billing_services import compute_mid_cycle_proration

            unit = addon.price_for_cycle(sub.billing_cycle)
            amount = compute_mid_cycle_proration(
                unit_price=unit,
                quantity=delta_billable,
                period_start=sub.current_period_start,
                period_end=sub.current_period_end,
            )
            proration_preview = {
                'quantity_increase': delta_billable,
                'unit_price': str(unit),
                'prorated_amount': str(amount),
                'note': 'Charged on your next invoice (not immediately).',
            }
            if not confirm:
                return success_response(
                    {
                        'requires_confirmation': True,
                        'proration': proration_preview,
                    },
                    message='Confirm prorated cost before applying add-on change.',
                )

        if qty <= 0:
            if existing:
                existing.is_active = False
                existing.quantity = 0
                existing.deactivated_at = timezone.now()
                existing.save(update_fields=['is_active', 'quantity', 'deactivated_at', 'updated_at'])
            return success_response({'deactivated': True})

        if existing is None:
            existing = BranchAddonSubscription.objects.create(
                branch=branch,
                addon=addon,
                quantity=qty,
                is_active=True,
            )
        else:
            existing.quantity = qty
            existing.is_active = True
            existing.deactivated_at = None
            if old_qty == 0:
                existing.activated_at = timezone.now()
            existing.save()

        if proration_preview and confirm and Decimal(proration_preview['prorated_amount']) > 0:
            queue_addon_proration(
                restaurant=restaurant,
                branch=branch,
                addon=addon,
                quantity=proration_preview['quantity_increase'],
                billing_cycle=sub.billing_cycle,
                period_start=sub.current_period_start,
                period_end=sub.current_period_end,
            )

        return success_response(
            BranchAddonSubscriptionSerializer(existing).data,
            message='Add-on updated.',
        )


class OwnerRedeemCouponView(APIView):
    permission_classes = [IsAuthenticated, IsRestaurantOwner]

    def post(self, request, restaurant_id):
        restaurant = get_owner_restaurant_or_404(request.user, restaurant_id)
        serializer = RedeemCouponSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        try:
            offer = redeem_coupon(restaurant, serializer.validated_data['coupon_code'])
        except ValueError as exc:
            return error_response(str(exc), status.HTTP_400_BAD_REQUEST)
        return success_response(PricingOfferSerializer(offer).data, message='Coupon applied.')


class OwnerActivateSubscriptionView(APIView):
    """Pick plan + authorize Razorpay mandate for BASE PLAN only."""

    permission_classes = [IsAuthenticated, IsRestaurantOwner]

    def post(self, request, restaurant_id):
        restaurant = get_owner_restaurant_or_404(request.user, restaurant_id)
        serializer = ActivateSubscriptionSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        plan = get_object_or_404(
            SubscriptionPlan,
            pk=serializer.validated_data['plan_id'],
            is_active=True,
        )
        cycle = serializer.validated_data['billing_cycle']
        coupon = serializer.validated_data.get('coupon_code') or ''
        if coupon:
            try:
                redeem_coupon(restaurant, coupon)
            except ValueError as exc:
                return error_response(str(exc), status.HTTP_400_BAD_REQUEST)

        sub = create_trial_subscription(restaurant)
        old_plan = sub.plan
        was_active = sub.status == RestaurantSubscription.Status.ACTIVE

        # Mid-cycle plan change: queue prorated difference on the NEXT invoice
        if (
            was_active
            and old_plan
            and old_plan.id != plan.id
            and sub.current_period_start
            and sub.current_period_end
        ):
            branches = restaurant.branches.filter(is_active=True)
            branch_count = branches.count() or restaurant.branches.count()
            queue_plan_change_proration(
                restaurant=restaurant,
                old_plan=old_plan,
                new_plan=plan,
                billing_cycle=cycle,
                period_start=sub.current_period_start,
                period_end=sub.current_period_end,
                branch_count=branch_count,
            )

        sub.plan = plan
        sub.billing_cycle = cycle
        # First activation: pending_activation until mandate confirm. Keep active for plan swaps.
        if was_active:
            # stay active — confirm finalizes without resetting periods
            pass
        elif sub.status in (
            RestaurantSubscription.Status.TRIAL,
            RestaurantSubscription.Status.PAST_DUE,
            RestaurantSubscription.Status.CANCELLED,
            RestaurantSubscription.Status.PENDING_ACTIVATION,
        ):
            sub.status = RestaurantSubscription.Status.PENDING_ACTIVATION
        sub.save(update_fields=['plan', 'billing_cycle', 'status', 'updated_at'])

        if not saas_online_billing_required():
            return error_response(
                'Online billing is not configured. Contact support to activate your subscription.',
                status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        manual_offline = get_manual_offline_billing()
        owner = restaurant.owner
        customer_id = sub.razorpay_customer_id
        mandate_order = None
        subscription_payload = None
        razorpay_plan_id = ''
        free_activation = False
        activation_charge = Decimal('0.00')

        now = timezone.now()
        preview = calculate_invoice_for_restaurant(
            restaurant,
            now if not was_active else (sub.current_period_start or now),
            (now + timedelta(days=365 if cycle == 'annual' else 30))
            if not was_active
            else (sub.current_period_end or now),
            billing_cycle=cycle,
        )
        activation_charge = preview.grand_total

        if not manual_offline:
            if not saas_razorpay_payments_enabled():
                return error_response(
                    'Razorpay is not configured. Billing cannot be activated.',
                    status.HTTP_503_SERVICE_UNAVAILABLE,
                )
            ensure_razorpay_plans_for_subscription_plan(plan)
            plan.refresh_from_db()
            razorpay_plan_id = plan.razorpay_plan_id_for_cycle(cycle)
            if not razorpay_plan_id:
                return error_response(
                    'Could not prepare Razorpay plan for this subscription. Try again or contact support.',
                    status.HTTP_502_BAD_GATEWAY,
                )
            if not customer_id:
                prefill = saas_checkout_prefill_for_owner(owner)
                customer_id = create_saas_customer(
                    name=prefill['name'] or restaurant.name,
                    email=prefill['email'],
                    contact=prefill['contact'],
                    restaurant_id=restaurant.id,
                ) or ''
                if customer_id:
                    sub.razorpay_customer_id = customer_id
                    sub.save(update_fields=['razorpay_customer_id', 'updated_at'])
            if not customer_id:
                return error_response(
                    'Could not create Razorpay customer.',
                    status.HTTP_502_BAD_GATEWAY,
                )

            if was_active:
                checkout_amount = Decimal('1.00')
            elif activation_charge <= 0:
                checkout_amount = Decimal('0.00')
                free_activation = True
            else:
                checkout_amount = activation_charge

            if checkout_amount > 0:
                mandate_order = create_mandate_order(
                    amount=checkout_amount,
                    restaurant_id=restaurant.id,
                    customer_id=customer_id,
                )
                if not mandate_order or not mandate_order.get('id'):
                    return error_response(
                        'Could not start checkout payment. Try again later.',
                        status.HTTP_502_BAD_GATEWAY,
                    )

            branch_count = restaurant.branches.filter(is_active=True).count() or restaurant.branches.count()
            branch_count = max(1, branch_count)
            total_count = 120 if cycle == 'monthly' else 10
            period_delta = timedelta(days=365 if cycle == 'annual' else 30)
            subscription_start_at = None
            if not was_active:
                subscription_start_at = int((now + period_delta).timestamp())
            subscription_payload = create_saas_subscription(
                plan_id=razorpay_plan_id,
                customer_id=customer_id,
                total_count=total_count,
                restaurant_id=restaurant.id,
                quantity=branch_count,
                start_at=subscription_start_at,
            )
            if not subscription_payload or not subscription_payload.get('id'):
                return error_response(
                    'Could not create Razorpay subscription for recurring billing.',
                    status.HTTP_502_BAD_GATEWAY,
                )
            sub.razorpay_subscription_id = subscription_payload['id']
            sub.save(update_fields=['razorpay_subscription_id', 'updated_at'])

        return success_response(
            {
                'subscription': RestaurantSubscriptionSerializer(sub).data,
                'razorpay_key_id': get_razorpay_key_id() if not manual_offline else None,
                'mandate_order': mandate_order,
                'razorpay_plan_id': razorpay_plan_id,
                'razorpay_subscription': subscription_payload,
                'manual_offline_billing': manual_offline,
                'free_activation': free_activation,
                'activation_charge': str(activation_charge),
                'checkout_prefill': saas_checkout_prefill_for_owner(owner),
                'checkout_preview': {
                    'subtotal': str(preview.subtotal),
                    'discount_total': str(preview.discount_total),
                    'gst_amount': str(preview.gst_amount),
                    'grand_total': str(preview.grand_total),
                    'plan_portion': str(preview.plan_portion),
                    'addon_portion': str(preview.addon_portion),
                    'line_items': [
                        {
                            'description': li.description,
                            'quantity': li.quantity,
                            'unit_price': str(li.unit_price),
                            'line_total': str(li.line_total),
                            'item_type': li.item_type,
                        }
                        for li in preview.line_items
                    ],
                },
            },
            message=(
                'Complete payment to activate your subscription.'
                if not manual_offline and not free_activation
                else 'Confirm activation to start offline billing.'
                if manual_offline
                else 'Confirm activation to start your subscription.'
            ),
        )


class OwnerActivateAddonsOnlyView(APIView):
    """Pay for selected branch add-ons without a base plan."""

    permission_classes = [IsAuthenticated, IsRestaurantOwner]

    def post(self, request, restaurant_id):
        restaurant = get_owner_restaurant_or_404(request.user, restaurant_id)
        serializer = ActivateAddonsOnlySerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        from rb.saas_device_entitlements import restaurant_has_any_addon_entitlement

        if not restaurant_has_any_addon_entitlement(restaurant):
            return error_response(
                'Enable at least one add-on (POS, KDS, Kiosk, Captain App, or Delivery) before checkout.',
                status.HTTP_400_BAD_REQUEST,
            )

        cycle = serializer.validated_data['billing_cycle']
        coupon = serializer.validated_data.get('coupon_code') or ''
        if coupon:
            try:
                redeem_coupon(restaurant, coupon)
            except ValueError as exc:
                return error_response(str(exc), status.HTTP_400_BAD_REQUEST)

        sub = create_trial_subscription(restaurant)
        was_active = sub.status == RestaurantSubscription.Status.ACTIVE

        # Add-ons only: clear base plan so invoicing charges devices/modules alone.
        sub.plan = None
        sub.billing_cycle = cycle
        if was_active:
            pass
        elif sub.status in (
            RestaurantSubscription.Status.TRIAL,
            RestaurantSubscription.Status.PAST_DUE,
            RestaurantSubscription.Status.CANCELLED,
            RestaurantSubscription.Status.PENDING_ACTIVATION,
        ):
            sub.status = RestaurantSubscription.Status.PENDING_ACTIVATION
        sub.save(update_fields=['plan', 'billing_cycle', 'status', 'updated_at'])

        if not saas_online_billing_required():
            return error_response(
                'Online billing is not configured. Contact support to activate billing.',
                status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        manual_offline = get_manual_offline_billing()
        owner = restaurant.owner
        customer_id = sub.razorpay_customer_id
        mandate_order = None
        free_activation = False

        now = timezone.now()
        preview = calculate_invoice_for_restaurant(
            restaurant,
            now if not was_active else (sub.current_period_start or now),
            (now + timedelta(days=365 if cycle == 'annual' else 30))
            if not was_active
            else (sub.current_period_end or now),
            billing_cycle=cycle,
            omit_plan=True,
        )
        activation_charge = preview.grand_total

        if activation_charge <= 0 and not restaurant_has_any_addon_entitlement(restaurant):
            return error_response(
                'Nothing to bill. Enable at least one paid add-on.',
                status.HTTP_400_BAD_REQUEST,
            )

        if not manual_offline:
            if not saas_razorpay_payments_enabled():
                return error_response(
                    'Razorpay is not configured. Billing cannot be activated.',
                    status.HTTP_503_SERVICE_UNAVAILABLE,
                )
            if not customer_id:
                prefill = saas_checkout_prefill_for_owner(owner)
                customer_id = create_saas_customer(
                    name=prefill['name'] or restaurant.name,
                    email=prefill['email'],
                    contact=prefill['contact'],
                    restaurant_id=restaurant.id,
                ) or ''
                if customer_id:
                    sub.razorpay_customer_id = customer_id
                    sub.save(update_fields=['razorpay_customer_id', 'updated_at'])
            if not customer_id:
                return error_response(
                    'Could not create Razorpay customer.',
                    status.HTTP_502_BAD_GATEWAY,
                )

            if activation_charge <= 0:
                free_activation = True
            else:
                mandate_order = create_mandate_order(
                    amount=activation_charge,
                    restaurant_id=restaurant.id,
                    customer_id=customer_id,
                )
                if not mandate_order or not mandate_order.get('id'):
                    return error_response(
                        'Could not start checkout payment. Try again later.',
                        status.HTTP_502_BAD_GATEWAY,
                    )

        return success_response(
            {
                'subscription': RestaurantSubscriptionSerializer(sub).data,
                'razorpay_key_id': get_razorpay_key_id() if not manual_offline else None,
                'mandate_order': mandate_order,
                'addons_only': True,
                'manual_offline_billing': manual_offline,
                'free_activation': free_activation,
                'activation_charge': str(activation_charge),
                'checkout_prefill': saas_checkout_prefill_for_owner(owner),
                'checkout_preview': {
                    'subtotal': str(preview.subtotal),
                    'discount_total': str(preview.discount_total),
                    'gst_amount': str(preview.gst_amount),
                    'grand_total': str(preview.grand_total),
                    'plan_portion': str(preview.plan_portion),
                    'addon_portion': str(preview.addon_portion),
                    'line_items': [
                        {
                            'description': li.description,
                            'quantity': li.quantity,
                            'unit_price': str(li.unit_price),
                            'line_total': str(li.line_total),
                            'item_type': li.item_type,
                        }
                        for li in preview.line_items
                    ],
                },
            },
            message=(
                'Complete payment to activate your add-ons.'
                if not manual_offline and not free_activation
                else 'Confirm activation to start add-on billing.'
            ),
        )


class OwnerConfirmActivationView(APIView):
    permission_classes = [IsAuthenticated, IsRestaurantOwner]

    def post(self, request, restaurant_id):
        restaurant = get_owner_restaurant_or_404(request.user, restaurant_id)
        sub = create_trial_subscription(restaurant)
        from rb.saas_device_entitlements import restaurant_has_any_addon_entitlement

        if not sub.plan_id and not restaurant_has_any_addon_entitlement(restaurant):
            return error_response(
                'Select a plan or enable at least one add-on before activating.',
                status.HTTP_400_BAD_REQUEST,
            )

        manual_offline = get_manual_offline_billing()
        mandate_id = ''
        mark_paid = True

        if manual_offline:
            if not saas_online_billing_required():
                return error_response(
                    'Billing is not configured.',
                    status.HTTP_503_SERVICE_UNAVAILABLE,
                )
        else:
            if not saas_razorpay_payments_enabled():
                return error_response(
                    'Razorpay is not configured. Activation requires payment verification.',
                    status.HTTP_503_SERVICE_UNAVAILABLE,
                )
            now = timezone.now()
            preview = calculate_invoice_for_restaurant(
                sub.restaurant,
                now,
                now + timedelta(
                    days=365
                    if sub.billing_cycle == RestaurantSubscription.BillingCycle.ANNUAL
                    else 30
                ),
                billing_cycle=sub.billing_cycle,
                omit_plan=not sub.plan_id,
            )
            order_id = (request.data.get('razorpay_order_id') or '').strip()
            payment_id = (
                request.data.get('razorpay_payment_id') or request.data.get('mandate_id') or ''
            ).strip()[:100]
            signature = (request.data.get('razorpay_signature') or '').strip()
            needs_payment = (
                sub.status == RestaurantSubscription.Status.PENDING_ACTIVATION
                and preview.grand_total > 0
            )
            if needs_payment and (not order_id or not payment_id):
                return error_response(
                    'Payment details are required.',
                    status.HTTP_400_BAD_REQUEST,
                )
            if order_id and payment_id:
                ok, err = verify_saas_mandate_payment(
                    order_id=order_id,
                    payment_id=payment_id,
                    signature=signature,
                )
                if not ok:
                    return error_response(err or 'Payment verification failed.', status.HTTP_400_BAD_REQUEST)
                mandate_id = payment_id
            # Base-plan checkout requires a Razorpay subscription; add-ons-only uses order payment only.
            if needs_payment and sub.plan_id and not sub.razorpay_subscription_id:
                return error_response(
                    'Recurring subscription was not created. Restart checkout.',
                    status.HTTP_400_BAD_REQUEST,
                )

        try:
            sub, invoice = finalize_subscription_activation(
                sub,
                razorpay_mandate_id=mandate_id,
                mark_first_invoice_paid=mark_paid,
            )
        except ValueError as exc:
            return error_response(str(exc), status.HTTP_400_BAD_REQUEST)

        payload = RestaurantSubscriptionSerializer(sub).data
        if invoice is not None:
            payload['first_invoice'] = InvoiceSerializer(invoice).data
        return success_response(
            payload,
            message='Subscription activated.' if invoice else 'Billing saved.',
        )


class OwnerCancelSubscriptionView(APIView):
    permission_classes = [IsAuthenticated, IsRestaurantOwner]

    def post(self, request, restaurant_id):
        restaurant = get_owner_restaurant_or_404(request.user, restaurant_id)
        sub = create_trial_subscription(restaurant)
        try:
            from rb.saas_billing_services import schedule_cancel_at_period_end

            sub = schedule_cancel_at_period_end(sub)
        except ValueError as exc:
            return error_response(str(exc), status.HTTP_400_BAD_REQUEST)
        end = sub.current_period_end
        end_label = end.strftime('%d %b %Y') if end else 'the end of your billing period'
        return success_response(
            RestaurantSubscriptionSerializer(sub).data,
            message=f'Subscription will cancel on {end_label}. You keep full access until then.',
        )


class OwnerReactivateSubscriptionView(APIView):
    permission_classes = [IsAuthenticated, IsRestaurantOwner]

    def post(self, request, restaurant_id):
        restaurant = get_owner_restaurant_or_404(request.user, restaurant_id)
        sub = create_trial_subscription(restaurant)
        try:
            from rb.saas_billing_services import reactivate_scheduled_cancellation

            sub = reactivate_scheduled_cancellation(sub)
        except ValueError as exc:
            return error_response(str(exc), status.HTTP_400_BAD_REQUEST)
        return success_response(
            RestaurantSubscriptionSerializer(sub).data,
            message='Cancellation undone. Your subscription will renew as normal.',
        )


class OwnerPaymentMethodView(APIView):
    permission_classes = [IsAuthenticated, IsRestaurantOwner]

    def get(self, request, restaurant_id):
        restaurant = get_owner_restaurant_or_404(request.user, restaurant_id)
        sub = create_trial_subscription(restaurant)
        if not sub.razorpay_mandate_id:
            return success_response({'has_method': False, 'summary': None})
        payment = fetch_razorpay_payment(sub.razorpay_mandate_id)
        if not payment:
            return success_response(
                {
                    'has_method': True,
                    'summary': {'type': 'unknown', 'method': '', 'label': 'Payment method on file'},
                }
            )
        return success_response(
            {
                'has_method': True,
                'summary': format_saas_payment_method_summary(payment),
            }
        )


class OwnerUpdatePaymentMethodView(APIView):
    """Re-authorize Razorpay mandate (₹1 verification) and store new payment id."""

    permission_classes = [IsAuthenticated, IsRestaurantOwner]

    def post(self, request, restaurant_id):
        restaurant = get_owner_restaurant_or_404(request.user, restaurant_id)
        sub = create_trial_subscription(restaurant)
        if sub.status not in (
            RestaurantSubscription.Status.ACTIVE,
            RestaurantSubscription.Status.PAST_DUE,
            RestaurantSubscription.Status.CANCELLED,
        ):
            return error_response(
                'Activate your subscription before updating payment method.',
                status.HTTP_400_BAD_REQUEST,
            )

        action = (request.data.get('action') or 'init').lower()
        if action == 'init':
            owner = restaurant.owner
            customer_id = sub.razorpay_customer_id
            if not customer_id:
                prefill = saas_checkout_prefill_for_owner(owner)
                customer_id = create_saas_customer(
                    name=prefill['name'] or restaurant.name,
                    email=prefill['email'],
                    contact=prefill['contact'],
                    restaurant_id=restaurant.id,
                ) or ''
                if customer_id:
                    sub.razorpay_customer_id = customer_id
                    sub.save(update_fields=['razorpay_customer_id', 'updated_at'])
            mandate_order = create_mandate_order(
                amount=Decimal('1.00'),
                restaurant_id=restaurant.id,
                customer_id=customer_id or None,
            )
            return success_response(
                {
                    'razorpay_key_id': get_razorpay_key_id(),
                    'mandate_order': mandate_order,
                    'checkout_prefill': saas_checkout_prefill_for_owner(owner),
                },
                message='Complete Razorpay authorization to update your payment method.',
            )

        if action == 'confirm':
            payment_id = (request.data.get('razorpay_payment_id') or '')[:100]
            if not payment_id:
                return error_response('Missing payment confirmation.', status.HTTP_400_BAD_REQUEST)
            sub.razorpay_mandate_id = payment_id
            sub.save(update_fields=['razorpay_mandate_id', 'updated_at'])
            payment = fetch_razorpay_payment(payment_id)
            summary = (
                format_saas_payment_method_summary(payment)
                if payment
                else {'type': 'unknown', 'method': '', 'label': 'Payment method updated'}
            )
            return success_response(
                {'has_method': True, 'summary': summary},
                message='Payment method updated.',
            )

        return error_response('Invalid action.', status.HTTP_400_BAD_REQUEST)


class OwnerAbandonActivationView(APIView):
    """Revert pending_activation when mandate checkout is abandoned.

    trial_enabled=True: restore trial/past_due but keep the selected plan for resume.
    trial_enabled=False: intentionally leave pending_activation + plan set (resume UI);
    the restaurant never had trial live-ops, so there is nothing to revert to except
    the unpaid checkout state.
    """

    permission_classes = [IsAuthenticated, IsRestaurantOwner]

    def post(self, request, restaurant_id):
        restaurant = get_owner_restaurant_or_404(request.user, restaurant_id)
        sub = create_trial_subscription(restaurant)
        if sub.status == RestaurantSubscription.Status.PENDING_ACTIVATION:
            from rb.saas_billing_models import get_trial_enabled

            if get_trial_enabled():
                # Keep selected plan so they can retry; restore trial until confirmed.
                if sub.trial_ends_at and sub.trial_ends_at > timezone.now():
                    sub.status = RestaurantSubscription.Status.TRIAL
                else:
                    sub.status = RestaurantSubscription.Status.PAST_DUE
                sub.save(update_fields=['status', 'updated_at'])
        return success_response(
            RestaurantSubscriptionSerializer(sub).data,
            message='Activation cancelled. You can retry anytime.',
        )


class SaasRazorpayWebhookView(APIView):
    """Razorpay webhook for SaaS mandate / subscription billing (not kiosk orders)."""

    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        signature = request.headers.get('X-Razorpay-Signature', '')
        body = request.body
        if not verify_razorpay_webhook_signature(body, signature):
            return error_response('Invalid webhook signature.', status.HTTP_400_BAD_REQUEST)
        try:
            import json

            event = json.loads(body.decode('utf-8'))
        except (json.JSONDecodeError, UnicodeDecodeError):
            return error_response('Invalid webhook payload.', status.HTTP_400_BAD_REQUEST)
        handled = (
            handle_saas_razorpay_webhook_event(event)
            or handle_saas_subscription_webhook_event(event)
            or handle_saas_addon_payment_link_webhook(event)
        )
        return success_response({'handled': handled})


# --- Superadmin CRUD ---


class AdminSubscriptionPlanListCreateView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def get(self, request):
        return success_list_response(
            SubscriptionPlanSerializer(SubscriptionPlan.objects.all(), many=True).data
        )

    def post(self, request):
        serializer = SubscriptionPlanSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        plan = serializer.save()
        from rb.saas_razorpay import ensure_razorpay_plans_for_subscription_plan

        ensure_razorpay_plans_for_subscription_plan(plan)
        plan.refresh_from_db()
        return success_response(SubscriptionPlanSerializer(plan).data, status=status.HTTP_201_CREATED)


class AdminSubscriptionPlanDetailView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def patch(self, request, pk):
        plan = get_object_or_404(SubscriptionPlan, pk=pk)
        serializer = SubscriptionPlanSerializer(plan, data=request.data, partial=True)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        plan = serializer.save()
        from rb.saas_razorpay import ensure_razorpay_plans_for_subscription_plan

        ensure_razorpay_plans_for_subscription_plan(plan)
        plan.refresh_from_db()
        return success_response(SubscriptionPlanSerializer(plan).data)

    def delete(self, request, pk):
        plan = get_object_or_404(SubscriptionPlan, pk=pk)
        plan.is_active = False
        plan.save(update_fields=['is_active', 'updated_at'])
        return success_response(None, message='Plan deactivated.')


class AdminAddonModuleListCreateView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def get(self, request):
        return success_list_response(AddonModuleSerializer(AddonModule.objects.all(), many=True).data)

    def post(self, request):
        serializer = AddonModuleSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        serializer.save()
        return success_response(serializer.data, status=status.HTTP_201_CREATED)


class AdminAddonModuleDetailView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def patch(self, request, pk):
        addon = get_object_or_404(AddonModule, pk=pk)
        serializer = AddonModuleSerializer(addon, data=request.data, partial=True)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        serializer.save()
        return success_response(serializer.data)

    def delete(self, request, pk):
        addon = get_object_or_404(AddonModule, pk=pk)
        addon.is_active = False
        addon.save(update_fields=['is_active', 'updated_at'])
        return success_response(None, message='Addon deactivated.')


class AdminPricingOfferListCreateView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def get(self, request):
        return success_list_response(PricingOfferSerializer(PricingOffer.objects.all(), many=True).data)

    def post(self, request):
        serializer = PricingOfferSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        serializer.save()
        return success_response(serializer.data, status=status.HTTP_201_CREATED)


class AdminPricingOfferDetailView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def patch(self, request, pk):
        offer = get_object_or_404(PricingOffer, pk=pk)
        serializer = PricingOfferSerializer(offer, data=request.data, partial=True)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        serializer.save()
        return success_response(serializer.data)

    def delete(self, request, pk):
        offer = get_object_or_404(PricingOffer, pk=pk)
        offer.is_active = False
        offer.save(update_fields=['is_active', 'updated_at'])
        return success_response(None, message='Offer deactivated.')


class AdminSaasInvoiceListView(APIView):
    """Platform-wide SaaS invoice history (read-only)."""

    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def get(self, request):
        invoices = (
            Invoice.objects.select_related('restaurant')
            .prefetch_related('line_items', 'line_items__branch')
            .order_by('-generated_at')[:200]
        )
        rows = []
        for inv in invoices:
            rows.append(
                {
                    **InvoiceSerializer(inv).data,
                    'restaurant_name': inv.restaurant.name,
                }
            )
        return success_list_response(rows)


class AdminSaasBillingConfigView(APIView):
    """GET/PUT singleton SaaSBillingConfig (trial length, etc.)."""

    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def get(self, request):
        config = SaaSBillingConfig.objects.select_related('manual_offline_billing_enabled_by').get(
            pk=SaaSBillingConfig.get_solo().pk,
        )
        return success_response(SaaSBillingConfigSerializer(config).data)

    def put(self, request):
        import logging

        from django.utils import timezone

        logger = logging.getLogger(__name__)
        config = SaaSBillingConfig.objects.select_related('manual_offline_billing_enabled_by').get(
            pk=SaaSBillingConfig.get_solo().pk,
        )
        was_enabled = bool(config.manual_offline_billing)
        serializer = SaaSBillingConfigSerializer(config, data=request.data, partial=True)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        enabling = bool(serializer.validated_data.get('manual_offline_billing', was_enabled))
        if enabling and not was_enabled:
            reason = (serializer.validated_data.get('manual_offline_billing_reason') or '').strip()
            serializer.save(
                manual_offline_billing_enabled_at=timezone.now(),
                manual_offline_billing_enabled_by=request.user,
            )
            logger.warning(
                'Manual offline billing enabled by admin user_id=%s: %s',
                request.user.id,
                reason,
            )
        elif was_enabled and not enabling:
            serializer.save(
                manual_offline_billing_reason='',
                manual_offline_billing_enabled_at=None,
                manual_offline_billing_enabled_by=None,
            )
            logger.warning(
                'Manual offline billing disabled by admin user_id=%s',
                request.user.id,
            )
        else:
            serializer.save()
        config.refresh_from_db()
        return success_response(
            SaaSBillingConfigSerializer(config).data,
            message='SaaS billing settings saved.',
        )
