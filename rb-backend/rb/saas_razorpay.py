"""Razorpay helpers for SaaS subscription billing.

Separate from rb.kiosk_razorpay (customer order payments). Reuses the same
RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET env vars but different receipt prefixes.
"""

from __future__ import annotations

import os
from datetime import timedelta
from decimal import Decimal

import requests
from django.utils import timezone

from rb.kiosk_razorpay import razorpay_configured, verify_razorpay_payment_signature  # shared env check only

RAZORPAY_API = 'https://api.razorpay.com/v1'


def _auth():
    return (
        os.getenv('RAZORPAY_KEY_ID', ''),
        os.getenv('RAZORPAY_KEY_SECRET', ''),
    )


def normalize_saas_billing_contact(raw: str | None) -> str:
    """Normalize owner phone for Razorpay customer/prefill (E.164-ish +91 for 10-digit IN mobiles)."""
    digits = ''.join(ch for ch in (raw or '') if ch.isdigit())
    if digits.startswith('91') and len(digits) >= 12:
        digits = digits[-10:]
    if len(digits) == 10:
        return f'+91{digits}'
    return digits[:15]


def saas_checkout_prefill_for_owner(owner) -> dict[str, str]:
    """Contact shown in Razorpay checkout — always from the authenticated restaurant owner."""
    return {
        'name': ((getattr(owner, 'full_name', None) or getattr(owner, 'username', None) or '')[:120]),
        'email': (getattr(owner, 'email', None) or '')[:254],
        'contact': normalize_saas_billing_contact(getattr(owner, 'phone', None)),
    }


def create_saas_customer(*, name: str, email: str, contact: str, restaurant_id: int) -> str | None:
    if not razorpay_configured():
        return None
    payload = {
        'name': name[:120],
        'email': email,
        'fail_existing': '0',
        'notes': {'restaurant_id': str(restaurant_id)},
    }
    normalized = normalize_saas_billing_contact(contact)
    if normalized:
        payload['contact'] = normalized[:15]
    response = requests.post(
        f'{RAZORPAY_API}/customers',
        auth=_auth(),
        json=payload,
        timeout=20,
    )
    if response.status_code not in (200, 201):
        return None
    return response.json().get('id')


def create_saas_subscription(
    *,
    plan_id: str,
    customer_id: str,
    total_count: int,
    restaurant_id: int,
    quantity: int = 1,
    start_at: int | None = None,
) -> dict | None:
    """
    Create a Razorpay Subscription for the BASE PLAN only.
    `plan_id` is a Razorpay plan id configured for the selected SubscriptionPlan.
    Optional `start_at` (unix seconds) defers the first Razorpay charge — use when the
    first billing period is collected upfront via a separate order at activation.
    """
    if not razorpay_configured() or not plan_id:
        return None
    payload = {
        'plan_id': plan_id,
        'customer_id': customer_id,
        'total_count': total_count,
        'quantity': max(1, int(quantity)),
        'customer_notify': 1,
        'notes': {'restaurant_id': str(restaurant_id), 'kind': 'saas_base_plan'},
    }
    if start_at is not None:
        payload['start_at'] = int(start_at)
    response = requests.post(
        f'{RAZORPAY_API}/subscriptions',
        auth=_auth(),
        json=payload,
        timeout=20,
    )
    if response.status_code not in (200, 201):
        return None
    return response.json()


def create_razorpay_billing_plan(
    *,
    name: str,
    amount_rupees: Decimal,
    period: str,
    interval: int = 1,
) -> str | None:
    """Create a Razorpay Plan and return its id."""
    if not razorpay_configured():
        return None
    amount_paise = int(amount_rupees * 100)
    if amount_paise <= 0:
        return None
    response = requests.post(
        f'{RAZORPAY_API}/plans',
        auth=_auth(),
        json={
            'period': period,
            'interval': interval,
            'item': {
                'name': name[:250],
                'amount': amount_paise,
                'currency': 'INR',
            },
        },
        timeout=20,
    )
    if response.status_code not in (200, 201):
        return None
    return response.json().get('id')


def ensure_razorpay_plans_for_subscription_plan(plan) -> None:
    """Ensure Razorpay Plan ids exist for monthly and annual cycles."""
    from rb.saas_billing_models import RestaurantSubscription

    updates = []
    monthly_price = plan.price_monthly_per_branch
    if monthly_price > 0 and not plan.razorpay_plan_id_monthly:
        rz_id = create_razorpay_billing_plan(
            name=f'{plan.name} monthly / branch',
            amount_rupees=monthly_price,
            period='monthly',
        )
        if rz_id:
            plan.razorpay_plan_id_monthly = rz_id
            updates.append('razorpay_plan_id_monthly')
    annual_price = plan.price_annual_per_branch
    if annual_price > 0 and not plan.razorpay_plan_id_annual:
        rz_id = create_razorpay_billing_plan(
            name=f'{plan.name} annual / branch',
            amount_rupees=annual_price,
            period='yearly',
        )
        if rz_id:
            plan.razorpay_plan_id_annual = rz_id
            updates.append('razorpay_plan_id_annual')
    if updates:
        updates.append('updated_at')
        plan.save(update_fields=updates)


def create_addon_payment_link(
    *,
    amount: Decimal,
    restaurant_id: int,
    invoice_id: int,
    description: str,
    kind: str = 'saas_addons',
) -> dict | None:
    """Razorpay payment link for add-ons, or the full unpaid invoice (`saas_invoice`)."""
    if not razorpay_configured():
        return None
    amount_paise = int(amount * 100)
    if amount_paise <= 0:
        return {'id': '', 'short_url': '', 'skipped': True}
    kind = (kind or 'saas_addons').strip() or 'saas_addons'
    ref_prefix = 'saas-inv' if kind == 'saas_invoice' else 'saas-addon'
    response = requests.post(
        f'{RAZORPAY_API}/payment_links',
        auth=_auth(),
        json={
            'amount': amount_paise,
            'currency': 'INR',
            'accept_partial': False,
            'description': description[:200],
            'reference_id': f'{ref_prefix}-{invoice_id}'[:40],
            'notes': {
                'restaurant_id': str(restaurant_id),
                'invoice_id': str(invoice_id),
                'kind': kind,
            },
        },
        timeout=20,
    )
    if response.status_code not in (200, 201):
        return None
    data = response.json()
    return {
        'id': data.get('id', ''),
        'short_url': data.get('short_url', ''),
        'order_id': data.get('order_id', ''),
    }


def create_mandate_order(
    *,
    amount: Decimal,
    restaurant_id: int,
    customer_id: str | None = None,
) -> dict | None:
    """Razorpay order for SaaS activation checkout (first cycle or ₹1 card re-verify)."""
    if not razorpay_configured():
        return None
    amount_paise = max(100, int(amount * 100))  # Razorpay minimum ₹1
    payload: dict = {
        'amount': amount_paise,
        'currency': 'INR',
        'receipt': f'saas-mandate-{restaurant_id}'[:40],
        'notes': {'restaurant_id': str(restaurant_id), 'kind': 'saas_mandate'},
        'payment': {
            'capture': 'automatic',
        },
    }
    if customer_id:
        payload['customer_id'] = customer_id
    response = requests.post(
        f'{RAZORPAY_API}/orders',
        auth=_auth(),
        json=payload,
        timeout=20,
    )
    if response.status_code not in (200, 201):
        return None
    return response.json()


def fetch_razorpay_order(order_id: str) -> dict | None:
    if not razorpay_configured() or not order_id:
        return None
    response = requests.get(
        f'{RAZORPAY_API}/orders/{order_id}',
        auth=_auth(),
        timeout=15,
    )
    if response.status_code != 200:
        return None
    return response.json()


def fetch_subscription_status(subscription_id: str) -> str | None:
    if not razorpay_configured() or not subscription_id:
        return None
    response = requests.get(
        f'{RAZORPAY_API}/subscriptions/{subscription_id}',
        auth=_auth(),
        timeout=15,
    )
    if response.status_code != 200:
        return None
    return response.json().get('status')


def fetch_subscription_details(subscription_id: str) -> dict | None:
    if not razorpay_configured() or not subscription_id:
        return None
    response = requests.get(
        f'{RAZORPAY_API}/subscriptions/{subscription_id}',
        auth=_auth(),
        timeout=15,
    )
    if response.status_code != 200:
        return None
    return response.json()


def fetch_payment_link(link_id: str) -> dict | None:
    if not razorpay_configured() or not link_id:
        return None
    response = requests.get(
        f'{RAZORPAY_API}/payment_links/{link_id}',
        auth=_auth(),
        timeout=15,
    )
    if response.status_code != 200:
        return None
    return response.json()


def payment_link_is_paid(link_id: str) -> bool:
    data = fetch_payment_link(link_id)
    if not data:
        return False
    return (data.get('status') or '').lower() == 'paid'


def payment_link_covers_full_invoice(invoice, link_id: str = '') -> bool:
    """True when the stored Razorpay link is for the whole invoice, not add-ons only."""
    link_id = (link_id or invoice.razorpay_addon_order_id or '').strip()
    if not link_id:
        return False
    data = fetch_payment_link(link_id)
    if not data:
        return False
    notes = data.get('notes') or {}
    if (notes.get('kind') or '').strip() == 'saas_invoice':
        return True
    try:
        amount_paise = int(data.get('amount') or 0)
        due_paise = int(invoice.grand_total * 100)
    except (TypeError, ValueError):
        return False
    return amount_paise >= due_paise > 0


def verify_saas_mandate_payment(
    *,
    order_id: str,
    payment_id: str,
    signature: str = '',
) -> tuple[bool, str]:
    """
    Server-side verification for activation mandate payments.
    Returns (ok, error_message).
    """
    if not razorpay_configured():
        return False, 'Razorpay is not configured.'
    if not order_id or not payment_id:
        return False, 'Payment details are required.'
    if signature and not verify_razorpay_payment_signature(
        order_id=order_id,
        payment_id=payment_id,
        signature=signature,
    ):
        return False, 'Invalid payment signature.'
    payment = fetch_razorpay_payment(payment_id)
    if not payment:
        return False, 'Could not verify payment with Razorpay.'
    if (payment.get('status') or '').lower() not in ('captured', 'authorized'):
        return False, 'Payment was not successful.'
    if (payment.get('order_id') or '') != order_id:
        return False, 'Payment does not match the mandate order.'
    order = fetch_razorpay_order(order_id)
    if not order:
        return False, 'Could not verify mandate order.'
    notes = order.get('notes') or {}
    if notes.get('kind') != 'saas_mandate':
        return False, 'Not a SaaS mandate payment.'
    order_amount = int(order.get('amount') or 0)
    paid_amount = int(payment.get('amount') or 0)
    if order_amount > 0 and paid_amount != order_amount:
        return False, 'Payment amount does not match the checkout total.'
    return True, ''


def subscription_base_charge_ok(subscription_id: str) -> bool:
    """
    Reconciliation fallback only — checks Razorpay for a paid subscription invoice
    since the current billing period. Do not use subscription status GET alone.
    """
    confirmed, _payment_id = reconcile_subscription_renewal_charge(
        subscription_id,
        since=timezone.now() - timedelta(days=45),
    )
    return confirmed


def fetch_razorpay_subscription_invoices(subscription_id: str, count: int = 10) -> list[dict]:
    if not razorpay_configured() or not subscription_id:
        return []
    response = requests.get(
        f'{RAZORPAY_API}/invoices',
        params={'subscription_id': subscription_id, 'count': count},
        auth=_auth(),
        timeout=15,
    )
    if response.status_code != 200:
        return []
    payload = response.json()
    return payload.get('items') or []


def reconcile_subscription_renewal_charge(
    subscription_id: str,
    *,
    since,
) -> tuple[bool, str]:
    """
    Reconciliation fallback when subscription.charged webhook has not yet confirmed
    the renewal. Returns (confirmed, razorpay_payment_id).
    """
    since_ts = int(since.timestamp())
    for inv in fetch_razorpay_subscription_invoices(subscription_id):
        if (inv.get('status') or '').lower() != 'paid':
            continue
        paid_at = inv.get('paid_at') or 0
        if paid_at and paid_at < since_ts:
            continue
        payment_id = ''
        payments = inv.get('payments') or []
        if payments:
            payment_id = str(payments[0])
        return True, payment_id
    return False, ''


def fetch_razorpay_payment(payment_id: str) -> dict | None:
    if not razorpay_configured() or not payment_id:
        return None
    response = requests.get(
        f'{RAZORPAY_API}/payments/{payment_id}',
        auth=_auth(),
        timeout=15,
    )
    if response.status_code != 200:
        return None
    return response.json()


def _mask_vpa(vpa: str) -> str:
    if not vpa or '@' not in vpa:
        return vpa or '••••'
    local, domain = vpa.split('@', 1)
    if len(local) <= 2:
        return f'{local}•••@{domain}'
    return f'{local[:2]}•••@{domain}'


def format_saas_payment_method_summary(payment: dict) -> dict[str, str]:
    method = (payment.get('method') or '').lower()
    if method == 'card':
        card = payment.get('card') or {}
        network = card.get('network') or 'Card'
        last4 = card.get('last4') or '****'
        return {
            'type': 'card',
            'method': method,
            'label': f'{network} •••• {last4}',
        }
    if method == 'upi':
        vpa = payment.get('vpa') or payment.get('upi', {}).get('vpa') or ''
        return {
            'type': 'upi',
            'method': method,
            'label': f'UPI {_mask_vpa(vpa)}' if vpa else 'UPI',
        }
    if method:
        return {'type': method, 'method': method, 'label': method.replace('_', ' ').title()}
    return {'type': 'unknown', 'method': '', 'label': 'Payment method on file'}


def handle_saas_razorpay_webhook_event(event: dict) -> bool:
    """
    Activate pending SaaS subscriptions when a mandate verification payment is captured.
    Separate from kiosk/customer checkout webhooks.
    """
    if event.get('event') != 'payment.captured':
        return False

    payment = event.get('payload', {}).get('payment', {}).get('entity', {})
    order_id = payment.get('order_id')
    payment_id = payment.get('id') or ''
    if not order_id:
        return False

    order = fetch_razorpay_order(order_id)
    if not order:
        return False

    notes = order.get('notes') or {}
    if notes.get('kind') != 'saas_mandate':
        return False

    restaurant_id_raw = notes.get('restaurant_id')
    if not restaurant_id_raw:
        return False

    try:
        restaurant_id = int(restaurant_id_raw)
    except (TypeError, ValueError):
        return False

    from rb.saas_billing_models import RestaurantSubscription
    from rb.saas_billing_services import finalize_subscription_activation

    try:
        sub = RestaurantSubscription.objects.select_related('restaurant', 'plan').get(
            restaurant_id=restaurant_id,
        )
    except RestaurantSubscription.DoesNotExist:
        return False

    if sub.status != RestaurantSubscription.Status.PENDING_ACTIVATION or not sub.plan_id:
        return False

    try:
        finalize_subscription_activation(
            sub,
            razorpay_mandate_id=payment_id,
            mark_first_invoice_paid=True,
        )
    except ValueError:
        return False
    return True


def handle_saas_subscription_webhook_event(event: dict) -> bool:
    """Mark SaaS invoices paid when Razorpay subscription charges succeed."""
    event_name = event.get('event') or ''
    if event_name not in ('subscription.charged', 'invoice.paid'):
        return False

    entity = (
        event.get('payload', {})
        .get('subscription', {})
        .get('entity')
    ) or (
        event.get('payload', {})
        .get('invoice', {})
        .get('entity')
    )
    if not entity:
        return False

    notes = entity.get('notes') or {}
    restaurant_id_raw = notes.get('restaurant_id')
    if not restaurant_id_raw:
        subscription_id = entity.get('subscription_id') or entity.get('id')
        if not subscription_id:
            return False
        from rb.saas_billing_models import RestaurantSubscription

        sub = RestaurantSubscription.objects.filter(
            razorpay_subscription_id=subscription_id,
        ).first()
        if sub is None:
            return False
        restaurant_id = sub.restaurant_id
    else:
        try:
            restaurant_id = int(restaurant_id_raw)
        except (TypeError, ValueError):
            return False

    from rb.saas_billing_models import Invoice
    from rb.saas_billing_services import confirm_saas_invoice_base_charge, try_complete_saas_billing_cycle

    invoice = (
        Invoice.objects.filter(
            restaurant_id=restaurant_id,
            status=Invoice.Status.OPEN,
        )
        .order_by('-generated_at')
        .first()
    )
    if invoice is None:
        from rb.saas_billing_models import RestaurantSubscription
        from rb.saas_billing_services import (
            calculate_invoice_for_restaurant,
            persist_invoice_from_calculation,
        )

        sub = RestaurantSubscription.objects.filter(restaurant_id=restaurant_id).first()
        if sub is None:
            return False
        now = timezone.now()
        delta = timedelta(
            days=365 if sub.billing_cycle == RestaurantSubscription.BillingCycle.ANNUAL else 30
        )
        period_start = sub.current_period_end or now
        period_end = period_start + delta
        calc = calculate_invoice_for_restaurant(
            sub.restaurant,
            period_start,
            period_end,
            billing_cycle=sub.billing_cycle,
        )
        invoice = persist_invoice_from_calculation(
            sub.restaurant,
            sub,
            period_start,
            period_end,
            calc,
        )
    payment_entity = event.get('payload', {}).get('payment', {}).get('entity', {})
    payment_id = payment_entity.get('id') or ''
    confirm_saas_invoice_base_charge(invoice, payment_id=payment_id)
    try_complete_saas_billing_cycle(invoice, payment_id=payment_id)
    return True


def handle_saas_addon_payment_link_webhook(event: dict) -> bool:
    if event.get('event') != 'payment_link.paid':
        return False
    link = event.get('payload', {}).get('payment_link', {}).get('entity', {})
    link_id = link.get('id') or ''
    if not link_id:
        return False
    from rb.saas_billing_models import Invoice
    from rb.saas_billing_services import try_complete_saas_billing_cycle

    invoice = Invoice.objects.filter(razorpay_addon_order_id=link_id).first()
    if invoice is None:
        notes = link.get('notes') or {}
        invoice_id = notes.get('invoice_id')
        if invoice_id:
            invoice = Invoice.objects.filter(pk=invoice_id).first()
    if invoice is None:
        return False
    from rb.saas_billing_services import confirm_saas_invoice_base_charge

    payment_entity = event.get('payload', {}).get('payment', {}).get('entity', {})
    payment_id = payment_entity.get('id') or ''
    if payment_link_covers_full_invoice(invoice, link_id):
        confirm_saas_invoice_base_charge(invoice, payment_id=payment_id)
    try_complete_saas_billing_cycle(invoice, payment_id=payment_id)
    return True
