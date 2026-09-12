"""
Daily SaaS billing job.

Crontab example (AlmaLinux VPS) — run at 01:15 Asia/Kolkata:

  15 1 * * * cd /opt/reservebites/rb-backend && /opt/reservebites/venv/bin/python manage.py run_daily_billing >> /var/log/reservebites/daily_billing.log 2>&1
  20 1 * * * cd /opt/reservebites/rb-backend && /opt/reservebites/venv/bin/python manage.py send_trial_reminders >> /var/log/reservebites/trial_reminders.log 2>&1

Not Celery — use system cron.

Renewal base-plan charges are confirmed primarily via the Razorpay subscription.charged
webhook (POST /api/saas/payments/razorpay/webhook/). This job creates OPEN invoices,
issues add-on payment links, and reconciles any missed webhook events.
"""

from datetime import timedelta
from decimal import Decimal

from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from rb.saas_billing_models import Invoice, RestaurantSubscription, get_manual_offline_billing
from rb.saas_billing_services import (
    advance_billing_period,
    calculate_invoice_for_restaurant,
    confirm_saas_invoice_base_charge,
    ensure_outstanding_invoice_payment_link,
    expire_trials_past_due,
    finalize_pending_cancellations,
    mark_subscription_payment_failed,
    persist_invoice_from_calculation,
    recover_subscription_after_payment,
    try_complete_saas_billing_cycle,
)
from rb.saas_razorpay import (
    create_addon_payment_link,
    payment_link_is_paid,
    reconcile_subscription_renewal_charge,
)


class Command(BaseCommand):
    help = (
        'Generate SaaS invoices for due subscriptions, reconcile base-plan Razorpay '
        'subscription charges (webhook-primary), create add-on payment links, update statuses.'
    )

    def handle(self, *args, **options):
        expired = expire_trials_past_due()
        self.stdout.write(f'Trials flipped to past_due: {expired}')

        from rb.premium_listing_services import expire_premium_listings

        premium_expired = expire_premium_listings()
        self.stdout.write(f'Premium listings expired: {premium_expired}')

        now = timezone.now()
        finalized = finalize_pending_cancellations(now)
        self.stdout.write(f'Subscriptions finalized to cancelled: {finalized}')

        due = RestaurantSubscription.objects.filter(
            status=RestaurantSubscription.Status.ACTIVE,
            cancel_at_period_end=False,
            next_billing_date__lte=now,
            plan__isnull=False,
        ).select_related('restaurant', 'plan')

        processed = 0
        for sub in due:
            try:
                with transaction.atomic():
                    self._bill_one(sub, now)
                processed += 1
            except Exception as exc:  # noqa: BLE001 — keep batch going
                self.stderr.write(f'Failed restaurant={sub.restaurant_id}: {exc}')

        links = 0
        unpaid = Invoice.objects.filter(
            status=Invoice.Status.OPEN,
            grand_total__gt=0,
        ).select_related('restaurant')
        for invoice in unpaid:
            try:
                before = invoice.razorpay_addon_payment_link
                ensure_outstanding_invoice_payment_link(invoice)
                invoice.refresh_from_db()
                if invoice.razorpay_addon_payment_link and invoice.razorpay_addon_payment_link != before:
                    links += 1
            except Exception as exc:  # noqa: BLE001 — keep batch going
                self.stderr.write(f'Pay-link restaurant={invoice.restaurant_id} invoice={invoice.id}: {exc}')

        self.stdout.write(self.style.SUCCESS(f'Done. billed={processed} pay_links={links}'))

    def _bill_one(self, sub: RestaurantSubscription, now):
        # Charge the upcoming cycle, not the period already collected at activation.
        if sub.billing_cycle == RestaurantSubscription.BillingCycle.ANNUAL:
            delta = timedelta(days=365)
        else:
            delta = timedelta(days=30)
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
        if invoice.status == Invoice.Status.PAID:
            recover_subscription_after_payment(sub)
            advance_billing_period(sub)
            return

        manual_offline = get_manual_offline_billing()

        if calc.grand_total <= 0:
            invoice.status = Invoice.Status.PAID
            invoice.paid_at = now
            invoice.save(update_fields=['status', 'paid_at'])
            recover_subscription_after_payment(sub)
            advance_billing_period(sub)
            return

        base_ok = calc.plan_portion <= 0
        if calc.plan_portion > 0:
            if manual_offline:
                base_ok = True
                confirm_saas_invoice_base_charge(invoice, payment_id='manual_offline')
            elif not sub.razorpay_subscription_id:
                base_ok = False
            else:
                invoice.refresh_from_db()
                if invoice.razorpay_subscription_charge_id:
                    base_ok = True
                else:
                    confirmed, payment_id = reconcile_subscription_renewal_charge(
                        sub.razorpay_subscription_id,
                        since=period_start,
                    )
                    if confirmed:
                        confirm_saas_invoice_base_charge(invoice, payment_id=payment_id)
                        base_ok = True
                    else:
                        base_ok = False

        addon_ok = calc.addon_portion <= 0
        if calc.addon_portion > 0 and not manual_offline:
            link = create_addon_payment_link(
                amount=calc.addon_portion
                + _gst_share(calc.addon_portion, calc.gst_percent, calc.plan_portion, calc.addon_portion),
                restaurant_id=sub.restaurant_id,
                invoice_id=invoice.id,
                description=f'ReserveBites add-ons invoice #{invoice.id}',
            )
            if link and link.get('skipped'):
                addon_ok = True
            elif link and link.get('id'):
                invoice.razorpay_addon_order_id = link.get('id') or link.get('order_id') or ''
                invoice.razorpay_addon_payment_link = link.get('short_url') or ''
                invoice.save(
                    update_fields=['razorpay_addon_order_id', 'razorpay_addon_payment_link']
                )
                addon_ok = payment_link_is_paid(invoice.razorpay_addon_order_id)
            else:
                addon_ok = False
        elif calc.addon_portion > 0 and manual_offline:
            addon_ok = True

        invoice.refresh_from_db()
        if base_ok and addon_ok and try_complete_saas_billing_cycle(invoice):
            return

        invoice.status = Invoice.Status.OPEN
        invoice.save(update_fields=['status'])
        if not base_ok:
            # Plan auto-charge failed — issue a restaurant-panel link for the full invoice
            # so the owner is not sent to a Razorpay customer ("user") invoice.
            invoice.razorpay_addon_order_id = ''
            invoice.razorpay_addon_payment_link = ''
            invoice.save(update_fields=['razorpay_addon_order_id', 'razorpay_addon_payment_link'])
            ensure_outstanding_invoice_payment_link(invoice)
        if not base_ok or not addon_ok:
            mark_subscription_payment_failed(sub)


def _gst_share(portion: Decimal, gst_percent: Decimal, plan_portion: Decimal, addon_portion: Decimal) -> Decimal:
    """Allocate GST proportionally onto the add-on payment link amount."""
    taxable = plan_portion + addon_portion
    if taxable <= 0 or portion <= 0:
        return Decimal('0.00')
    return (portion * gst_percent / Decimal('100')).quantize(Decimal('0.01'))
