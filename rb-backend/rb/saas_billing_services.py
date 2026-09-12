"""SaaS billing services — invoice calculation, trial, prorations.

Does not import or modify device_provisioning_services.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import timedelta
from decimal import Decimal, ROUND_HALF_UP
from typing import Any

from django.db import transaction
from django.utils import timezone

from rb.platform_models import PlatformSettings
from rb.saas_billing_models import (
    AddonModule,
    BranchAddonSubscription,
    Invoice,
    InvoiceLineItem,
    PendingAddonProration,
    PendingBillingAdjustment,
    PricingOffer,
    RedeemedOffer,
    RestaurantSubscription,
    SubscriptionPlan,
    default_trial_ends_at,
    get_past_due_grace_days,
)
from rb.saas_device_entitlements import (
    billable_units_for_branch_addon,
    get_plan_included_units,
    is_device_addon_code,
    provision_branch_device_addons,
)

TWOPLACES = Decimal('0.01')


def _q(value: Decimal | int | float | str) -> Decimal:
    return Decimal(str(value)).quantize(TWOPLACES, rounding=ROUND_HALF_UP)


@dataclass
class CalculatedLineItem:
    branch_id: int | None
    item_type: str
    description: str
    quantity: int
    unit_price: Decimal
    discount_applied: Decimal
    line_total: Decimal


@dataclass
class InvoiceCalculation:
    subtotal: Decimal
    discount_total: Decimal
    gst_percent: Decimal
    gst_amount: Decimal
    grand_total: Decimal
    billing_cycle: str
    line_items: list[CalculatedLineItem] = field(default_factory=list)
    plan_portion: Decimal = Decimal('0.00')
    addon_portion: Decimal = Decimal('0.00')


def get_platform_gst_percent() -> Decimal:
    return PlatformSettings.get_solo().gst_percent


def create_trial_subscription(restaurant) -> RestaurantSubscription:
    """Create initial subscription row (trial or pending_activation when trial is disabled)."""
    from rb.saas_billing_models import get_trial_enabled

    trial_enabled = get_trial_enabled()
    defaults = {
        'plan': None,
        'status': (
            RestaurantSubscription.Status.TRIAL
            if trial_enabled
            else RestaurantSubscription.Status.PENDING_ACTIVATION
        ),
        'trial_ends_at': default_trial_ends_at() if trial_enabled else None,
        'billing_cycle': RestaurantSubscription.BillingCycle.MONTHLY,
        'auto_renew': True,
    }
    sub, created = RestaurantSubscription.objects.get_or_create(
        restaurant=restaurant,
        defaults=defaults,
    )
    if (
        not created
        and trial_enabled
        and sub.status == RestaurantSubscription.Status.TRIAL
        and not sub.trial_ends_at
    ):
        sub.trial_ends_at = default_trial_ends_at()
        sub.save(update_fields=['trial_ends_at', 'updated_at'])
    return sub


def restaurant_saas_live_ops_allowed(restaurant) -> bool:
    """Live Orders / POS / KDS allowed only with an active (or in-window trial) subscription.

    Missing subscription row → denied (fail closed). Expired trial is denied at
    read-time via RestaurantSubscription.live_ops_allowed even before cron runs.
    """
    try:
        sub = restaurant.saas_subscription
    except RestaurantSubscription.DoesNotExist:
        return False
    return sub.live_ops_allowed


def restaurant_saas_write_allowed(restaurant) -> bool:
    """Follow approval-style gating: trial/active may write; past_due/cancelled are read-only."""
    try:
        sub = restaurant.saas_subscription
    except RestaurantSubscription.DoesNotExist:
        return True  # legacy restaurants without subscription row yet
    return sub.is_write_allowed


def get_subscription_access_payload(restaurant, branch=None) -> dict[str, Any]:
    from rb.saas_billing_models import get_trial_period_days
    from rb.saas_device_entitlements import get_branch_features

    try:
        sub = restaurant.saas_subscription
    except RestaurantSubscription.DoesNotExist:
        # Fail closed for live ops — no subscription row means no Live Orders/POS/KDS.
        features = (
            get_branch_features(branch)
            if branch is not None
            else {
                'pos': False,
                'kds': False,
                'kiosk': False,
                'captain_app': True,
                'delivery': True,
            }
        )
        return {
            'status': None,
            'write_allowed': True,
            'live_ops_allowed': False,
            'needs_plan_selection': True,
            'cancel_at_period_end': False,
            'trial_days_remaining': None,
            'trial_ends_at': None,
            'trial_period_days': get_trial_period_days(),
            'past_due_grace_active': False,
            'payment_failed_at': None,
            'plan_id': None,
            'billing_cycle': None,
            'features': features,
            'branch_id': getattr(branch, 'id', None),
        }
    features = None
    if branch is not None:
        features = get_branch_features(branch)
    else:
        primary = restaurant.branches.filter(is_active=True).order_by('id').first()
        if primary is not None:
            features = get_branch_features(primary)
        else:
            features = {
                'pos': False,
                'kds': False,
                'kiosk': False,
                'captain_app': True,
                'delivery': True,
            }
            if sub.status == RestaurantSubscription.Status.TRIAL:
                features = {**features, 'pos': True, 'kds': True, 'kiosk': True}
    return {
        'status': sub.status,
        'write_allowed': sub.is_write_allowed,
        'live_ops_allowed': sub.live_ops_allowed,
        'needs_plan_selection': sub.needs_plan_selection,
        'trial_days_remaining': sub.trial_days_remaining,
        'trial_ends_at': sub.trial_ends_at.isoformat() if sub.trial_ends_at else None,
        'trial_period_days': get_trial_period_days(),
        'past_due_grace_active': sub.is_within_past_due_grace,
        'payment_failed_at': sub.payment_failed_at.isoformat() if sub.payment_failed_at else None,
        'plan_id': sub.plan_id,
        'billing_cycle': sub.billing_cycle,
        'cancel_at_period_end': sub.cancel_at_period_end,
        'next_billing_date': sub.next_billing_date.isoformat() if sub.next_billing_date else None,
        'features': features,
        'branch_id': getattr(branch, 'id', None) if branch is not None else (
            restaurant.branches.filter(is_active=True).order_by('id').values_list('id', flat=True).first()
        ),
    }


def _active_offers_for_restaurant(restaurant, at=None) -> list[PricingOffer]:
    at = at or timezone.now()
    offers = list(
        PricingOffer.objects.filter(is_active=True, valid_from__lte=at, valid_to__gte=at)
    )
    redeemed_ids = set(
        RedeemedOffer.objects.filter(restaurant=restaurant).values_list('offer_id', flat=True)
    )
    valid = []
    for offer in offers:
        if not offer.is_valid_now(at):
            continue
        # Coupon offers must be redeemed by the restaurant first (unless no coupon)
        if offer.coupon_code and offer.id not in redeemed_ids:
            continue
        # Non-coupon auto offers always apply if valid
        if not offer.coupon_code or offer.id in redeemed_ids:
            valid.append(offer)
    return valid


def _apply_discount(
    amount: Decimal,
    offers: list[PricingOffer],
    *,
    applies_plan: bool = False,
    addon: AddonModule | None = None,
    plan: SubscriptionPlan | None = None,
) -> tuple[Decimal, Decimal]:
    """Return (discount_amount, amount_after_discount)."""
    best = Decimal('0.00')
    for offer in offers:
        if offer.applies_to == PricingOffer.AppliesTo.PLAN and not applies_plan:
            continue
        if offer.applies_to == PricingOffer.AppliesTo.ADDON:
            if addon is None or (offer.addon_id and offer.addon_id != addon.id):
                continue
        if offer.applies_to == PricingOffer.AppliesTo.PLAN:
            if plan is None or (offer.plan_id and offer.plan_id != plan.id):
                continue
        if offer.applies_to == PricingOffer.AppliesTo.ALL:
            pass
        elif offer.applies_to == PricingOffer.AppliesTo.PLAN and applies_plan:
            pass
        elif offer.applies_to == PricingOffer.AppliesTo.ADDON and addon is not None:
            pass
        else:
            continue

        if offer.discount_type == PricingOffer.DiscountType.FREE:
            discount = amount
        elif offer.discount_type == PricingOffer.DiscountType.PERCENTAGE:
            discount = _q(amount * offer.discount_value / Decimal('100'))
        else:
            discount = min(amount, _q(offer.discount_value))
        if discount > best:
            best = discount
    return best, _q(amount - best)


def _offer_applies_to_plan(offer: PricingOffer, plan: SubscriptionPlan) -> bool:
    if offer.applies_to == PricingOffer.AppliesTo.ADDON:
        return False
    if offer.applies_to == PricingOffer.AppliesTo.PLAN and offer.plan_id and offer.plan_id != plan.id:
        return False
    return True


def _offer_applies_to_addon(offer: PricingOffer, addon: AddonModule) -> bool:
    if offer.applies_to == PricingOffer.AppliesTo.ADDON:
        return not offer.addon_id or offer.addon_id == addon.id
    if offer.applies_to == PricingOffer.AppliesTo.ALL:
        return True
    return False


def _free_period_start_for_offer(
    restaurant,
    offer: PricingOffer,
    *,
    subscription: RestaurantSubscription | None = None,
    branch_sub: BranchAddonSubscription | None = None,
):
    redemption = (
        RedeemedOffer.objects.filter(restaurant=restaurant, offer=offer)
        .order_by('redeemed_at')
        .values_list('redeemed_at', flat=True)
        .first()
    )
    if redemption:
        return redemption
    if branch_sub is not None and branch_sub.activated_at:
        return branch_sub.activated_at
    if subscription is not None and subscription.current_period_start:
        return subscription.current_period_start
    return None


def _in_timed_free_period(
    restaurant,
    offer: PricingOffer,
    at,
    *,
    subscription: RestaurantSubscription | None = None,
    branch_sub: BranchAddonSubscription | None = None,
    plan: SubscriptionPlan | None = None,
    addon: AddonModule | None = None,
) -> bool:
    duration = offer.timed_free_duration()
    if duration is None:
        return False
    if addon is not None:
        if not _offer_applies_to_addon(offer, addon):
            return False
    elif plan is not None:
        if not _offer_applies_to_plan(offer, plan):
            return False
    else:
        return False
    start = _free_period_start_for_offer(
        restaurant,
        offer,
        subscription=subscription,
        branch_sub=branch_sub,
    )
    if start is None:
        return False
    return at < start + duration


def _plan_in_timed_free_period(
    restaurant,
    offers: list[PricingOffer],
    plan: SubscriptionPlan,
    subscription: RestaurantSubscription | None,
    at,
) -> bool:
    for offer in offers:
        if _in_timed_free_period(
            restaurant,
            offer,
            at,
            subscription=subscription,
            plan=plan,
        ):
            return True
    return False


def _addon_in_free_window(
    restaurant,
    branch_sub: BranchAddonSubscription,
    offers: list[PricingOffer],
    subscription: RestaurantSubscription | None,
    at=None,
) -> bool:
    at = at or timezone.now()
    addon = branch_sub.addon
    for offer in offers:
        if _in_timed_free_period(
            restaurant,
            offer,
            at,
            subscription=subscription,
            branch_sub=branch_sub,
            addon=addon,
        ):
            return True
    return False


def _offer_label(offer: PricingOffer) -> str:
    free_label = offer.timed_free_period_label()
    if offer.discount_type == PricingOffer.DiscountType.FREE:
        base = f'{offer.name} — free'
        return f'{base} for {free_label}' if free_label else base
    if free_label and offer.discount_type == PricingOffer.DiscountType.PERCENTAGE and not offer.discount_value:
        return f'{offer.name} — {free_label} free'
    if free_label and offer.discount_type == PricingOffer.DiscountType.FLAT and not offer.discount_value:
        return f'{offer.name} — {free_label} free'
    if offer.discount_type == PricingOffer.DiscountType.PERCENTAGE:
        base = f'{offer.name} — {offer.discount_value:g}% off'
    else:
        base = f'{offer.name} — ₹{offer.discount_value} off'
    if free_label:
        return f'{base} · includes {free_label} free'
    return base


def _offer_marketing_label(offer: PricingOffer) -> str | None:
    """Label for owners who have not activated yet (timed free starts at activation)."""
    free_label = offer.timed_free_period_label()
    if not free_label:
        return None
    if offer.discount_type == PricingOffer.DiscountType.FREE:
        return f'{offer.name} — {free_label} free after activation'
    if offer.discount_type == PricingOffer.DiscountType.PERCENTAGE:
        return f'{offer.name} — {offer.discount_value:g}% off · {free_label} free after activation'
    if offer.discount_type == PricingOffer.DiscountType.FLAT:
        return f'{offer.name} — ₹{offer.discount_value} off · {free_label} free after activation'
    return f'{offer.name} — {free_label} free after activation'


def get_plan_quotes_for_restaurant(restaurant, billing_cycle: str = 'monthly') -> dict:
    """Per-plan prices with active offer discounts for the owner plans page."""
    from rb.saas_billing_models import RedeemedOffer

    now = timezone.now()
    try:
        subscription = restaurant.saas_subscription
    except RestaurantSubscription.DoesNotExist:
        subscription = None
    branches = list(restaurant.branches.filter(is_active=True).order_by('id'))
    if not branches:
        branches = list(restaurant.branches.all().order_by('id'))
    branch_count = len(branches) or 1
    offers = _active_offers_for_restaurant(restaurant, at=now)

    quotes = []
    for plan in SubscriptionPlan.objects.filter(is_active=True).order_by('sort_order', 'id'):
        unit = _q(plan.price_for_cycle(billing_cycle))
        raw = _q(unit * branch_count)
        if _plan_in_timed_free_period(restaurant, offers, plan, subscription, now):
            disc = raw
            after = Decimal('0.00')
        else:
            disc, after = _apply_discount(raw, offers, applies_plan=True, plan=plan)
        per_branch_disc = _q(disc / branch_count) if branch_count else Decimal('0.00')
        per_branch_after = _q(after / branch_count) if branch_count else unit
        labels = []
        for offer in offers:
            if not _offer_applies_to_plan(offer, plan):
                continue
            if _in_timed_free_period(
                restaurant,
                offer,
                now,
                subscription=None,
                plan=plan,
            ) or (
                subscription
                and _in_timed_free_period(
                    restaurant,
                    offer,
                    now,
                    subscription=subscription,
                    plan=plan,
                )
            ):
                labels.append(_offer_label(offer))
            elif offer.timed_free_duration():
                marketing = _offer_marketing_label(offer)
                if marketing:
                    labels.append(marketing)
            else:
                labels.append(_offer_label(offer))
        quotes.append(
            {
                'plan_id': plan.id,
                'unit_price': str(unit),
                'unit_price_after_discount': str(per_branch_after),
                'discount_per_branch': str(per_branch_disc),
                'has_discount': disc > Decimal('0.00'),
                'offer_labels': labels,
            }
        )

    auto_offers = []
    for offer in PricingOffer.objects.filter(
        is_active=True,
        valid_from__lte=now,
        valid_to__gte=now,
    ).order_by('-valid_from'):
        if not offer.is_valid_now(now):
            continue
        if (offer.coupon_code or '').strip():
            continue
        auto_offers.append(
            {
                'id': offer.id,
                'name': offer.name,
                'label': _offer_label(offer) if offer.timed_free_duration() or offer.discount_type != PricingOffer.DiscountType.FREE else _offer_marketing_label(offer) or _offer_label(offer),
                'applies_to': offer.applies_to,
                'plan_id': offer.plan_id,
                'free_period_label': offer.timed_free_period_label(),
            }
        )

    redeemed_coupons = []
    for row in RedeemedOffer.objects.filter(restaurant=restaurant).select_related('offer'):
        offer = row.offer
        if offer.is_valid_now(now):
            redeemed_coupons.append(
                {
                    'offer_id': offer.id,
                    'name': offer.name,
                    'label': _offer_label(offer),
                    'coupon_code': row.coupon_code or offer.coupon_code,
                }
            )

    return {
        'billing_cycle': billing_cycle,
        'branch_count': branch_count,
        'quotes': quotes,
        'auto_offers': auto_offers,
        'redeemed_coupons': redeemed_coupons,
    }


def calculate_invoice_for_restaurant(
    restaurant,
    period_start,
    period_end,
    *,
    billing_cycle: str | None = None,
    plan_override=None,
    omit_plan: bool = False,
) -> InvoiceCalculation:
    """
    Pure calculation (does not save). GST from PlatformSettings.gst_percent.
    Optional plan_override lets checkout preview a plan before it is activated.
    Set omit_plan=True for add-ons-only checkout (ignore any trial/base plan).
    """
    try:
        subscription = restaurant.saas_subscription
    except RestaurantSubscription.DoesNotExist:
        subscription = None

    cycle = billing_cycle or (
        subscription.billing_cycle if subscription else RestaurantSubscription.BillingCycle.MONTHLY
    )
    if omit_plan:
        plan = None
    elif plan_override is not None:
        plan = plan_override
    else:
        plan = subscription.plan if subscription else None
    gst_percent = get_platform_gst_percent()
    offers = _active_offers_for_restaurant(restaurant, at=period_start)

    branches = list(restaurant.branches.filter(is_active=True).order_by('id'))
    if not branches:
        branches = list(restaurant.branches.all().order_by('id'))

    line_items: list[CalculatedLineItem] = []
    subtotal = Decimal('0.00')
    discount_total = Decimal('0.00')
    plan_portion = Decimal('0.00')
    addon_portion = Decimal('0.00')

    # 1) Plan cost = price × active branch count
    if plan is not None and branches:
        unit = _q(plan.price_for_cycle(cycle))
        branch_count = len(branches)
        raw = _q(unit * branch_count)
        plan_desc_suffix = ''
        if _plan_in_timed_free_period(restaurant, offers, plan, subscription, period_start):
            disc = raw
            after = Decimal('0.00')
            plan_desc_suffix = ' (free promotional period)'
        else:
            disc, after = _apply_discount(raw, offers, applies_plan=True, plan=plan)
        subtotal += raw
        discount_total += disc
        plan_portion += after
        per_branch_after_share = _q(after / branch_count) if branch_count else Decimal('0.00')
        per_branch_disc_share = _q(disc / branch_count) if branch_count else Decimal('0.00')
        for branch in branches:
            line_items.append(
                CalculatedLineItem(
                    branch_id=branch.id,
                    item_type=InvoiceLineItem.ItemType.PLAN,
                    description=f'{plan.name} plan — {cycle} (per branch){plan_desc_suffix}',
                    quantity=1,
                    unit_price=unit,
                    discount_applied=per_branch_disc_share,
                    line_total=per_branch_after_share,
                )
            )

    # 2) Addon cost per branch (device addons bill only units above plan includes)
    plan_for_addons = plan
    for branch in branches:
        for bas in BranchAddonSubscription.objects.filter(
            branch=branch,
            is_active=True,
        ).select_related('addon'):
            addon = bas.addon
            if not addon.is_active:
                continue
            # Delivery stays free. Extra branches are billed as plan lines, not this add-on.
            if addon.code in ('delivery', 'branch'):
                continue
            unit = _q(addon.price_for_cycle(cycle))
            total_qty = int(bas.quantity)

            if addon.code == 'captain_app':
                included_captain = int(getattr(plan_for_addons, 'included_captain_app', 0) or 0) if plan_for_addons else 0
                bill_qty = 0 if included_captain > 0 else (1 if total_qty > 0 else 0)
            elif addon.billing_unit == AddonModule.BillingUnit.FLAT_PER_BRANCH:
                bill_qty = 1 if total_qty > 0 else 0
            elif is_device_addon_code(addon.code):
                bill_qty = billable_units_for_branch_addon(
                    branch,
                    addon.code,
                    total_qty,
                    plan=plan_for_addons,
                )
            else:
                bill_qty = max(1, total_qty) if total_qty > 0 else 0

            if bill_qty <= 0:
                continue

            raw = _q(unit * bill_qty)

            if _addon_in_free_window(restaurant, bas, offers, subscription, at=period_start):
                disc = raw
                after = Decimal('0.00')
                desc_suffix = ' (free promotional period)'
            else:
                disc, after = _apply_discount(raw, offers, addon=addon)
                desc_suffix = ''

            if is_device_addon_code(addon.code) and plan_for_addons is not None:
                included = get_plan_included_units(plan_for_addons, addon.code)
                desc = (
                    f'{addon.name} × {bill_qty} extra '
                    f'({total_qty} total, {included} included in plan){desc_suffix} — {branch.name}'
                )
            elif addon.billing_unit == AddonModule.BillingUnit.PER_DEVICE:
                unit_label = 'per device'
                desc = f'{addon.name} × {bill_qty} ({unit_label}){desc_suffix} — {branch.name}'
            else:
                desc = f'{addon.name} × {bill_qty} (per branch){desc_suffix} — {branch.name}'

            subtotal += raw
            discount_total += disc
            addon_portion += after
            line_items.append(
                CalculatedLineItem(
                    branch_id=branch.id,
                    item_type=InvoiceLineItem.ItemType.ADDON,
                    description=desc,
                    quantity=bill_qty,
                    unit_price=unit,
                    discount_applied=disc,
                    line_total=after,
                )
            )

    # 3) Pending prorations from mid-cycle activations
    pending = PendingAddonProration.objects.filter(
        restaurant=restaurant,
        applied_to_invoice__isnull=True,
    ).select_related('branch', 'addon')
    for row in pending:
        subtotal += row.amount
        addon_portion += row.amount
        line_items.append(
            CalculatedLineItem(
                branch_id=row.branch_id,
                item_type=InvoiceLineItem.ItemType.PRORATION,
                description=row.description,
                quantity=row.quantity,
                unit_price=_q(row.amount / max(1, row.quantity)),
                discount_applied=Decimal('0.00'),
                line_total=_q(row.amount),
            )
        )

    # 4) Pending plan-change adjustments (charge or credit)
    for adj in PendingBillingAdjustment.objects.filter(
        restaurant=restaurant,
        applied_to_invoice__isnull=True,
    ):
        subtotal += adj.amount
        if adj.amount > 0:
            plan_portion += adj.amount
        line_items.append(
            CalculatedLineItem(
                branch_id=None,
                item_type=InvoiceLineItem.ItemType.PRORATION,
                description=adj.description,
                quantity=1,
                unit_price=_q(adj.amount),
                discount_applied=Decimal('0.00'),
                line_total=_q(adj.amount),
            )
        )

    taxable = _q(subtotal - discount_total)
    if taxable < 0:
        taxable = Decimal('0.00')
    gst_amount = _q(taxable * gst_percent / Decimal('100'))
    grand_total = _q(taxable + gst_amount)

    return InvoiceCalculation(
        subtotal=_q(subtotal),
        discount_total=_q(discount_total),
        gst_percent=_q(gst_percent),
        gst_amount=gst_amount,
        grand_total=grand_total,
        billing_cycle=cycle,
        line_items=line_items,
        plan_portion=_q(plan_portion),
        addon_portion=_q(addon_portion),
    )


def get_invoice_for_period(restaurant, period_start, period_end) -> Invoice | None:
    return (
        Invoice.objects.filter(
            restaurant=restaurant,
            period_start=period_start,
            period_end=period_end,
        )
        .exclude(status=Invoice.Status.VOID)
        .order_by('-generated_at')
        .first()
    )


@transaction.atomic
def persist_invoice_from_calculation(
    restaurant,
    subscription: RestaurantSubscription | None,
    period_start,
    period_end,
    calc: InvoiceCalculation,
) -> Invoice:
    existing = get_invoice_for_period(restaurant, period_start, period_end)
    if existing is not None and existing.status != Invoice.Status.PAID:
        return existing
    invoice = Invoice.objects.create(
        restaurant=restaurant,
        subscription=subscription,
        period_start=period_start,
        period_end=period_end,
        billing_cycle=calc.billing_cycle,
        subtotal=calc.subtotal,
        discount_total=calc.discount_total,
        gst_amount=calc.gst_amount,
        grand_total=calc.grand_total,
        status=Invoice.Status.OPEN,
    )
    for item in calc.line_items:
        InvoiceLineItem.objects.create(
            invoice=invoice,
            branch_id=item.branch_id,
            item_type=item.item_type,
            description=item.description,
            quantity=item.quantity,
            unit_price=item.unit_price,
            discount_applied=item.discount_applied,
            line_total=item.line_total,
        )
    PendingAddonProration.objects.filter(
        restaurant=restaurant,
        applied_to_invoice__isnull=True,
    ).update(applied_to_invoice=invoice)
    from rb.saas_billing_models import PendingBillingAdjustment

    PendingBillingAdjustment.objects.filter(
        restaurant=restaurant,
        applied_to_invoice__isnull=True,
    ).update(applied_to_invoice=invoice)
    return invoice


def compute_mid_cycle_proration(
    *,
    unit_price: Decimal,
    quantity: int,
    period_start,
    period_end,
    activated_at=None,
) -> Decimal:
    """(remaining_days / total_days) × addon price — for NEXT invoice."""
    activated_at = activated_at or timezone.now()
    total_days = max(1, (period_end.date() - period_start.date()).days)
    remaining_days = max(0, (period_end.date() - activated_at.date()).days)
    full = _q(unit_price * quantity)
    return _q(full * Decimal(remaining_days) / Decimal(total_days))


def queue_addon_proration(
    *,
    restaurant,
    branch,
    addon: AddonModule,
    quantity: int,
    billing_cycle: str,
    period_start,
    period_end,
) -> PendingAddonProration:
    unit = addon.price_for_cycle(billing_cycle)
    amount = compute_mid_cycle_proration(
        unit_price=unit,
        quantity=quantity,
        period_start=period_start,
        period_end=period_end,
    )
    unit_label = 'per device' if addon.billing_unit == AddonModule.BillingUnit.PER_DEVICE else 'per branch'
    return PendingAddonProration.objects.create(
        restaurant=restaurant,
        branch=branch,
        addon=addon,
        quantity=quantity,
        amount=amount,
        description=(
            f'Prorated {addon.name} × {quantity} ({unit_label}) — {branch.name} '
            f'({remaining_label(period_start, period_end)} remaining)'
        ),
    )


def remaining_label(period_start, period_end) -> str:
    total = max(1, (period_end.date() - period_start.date()).days)
    remaining = max(0, (period_end.date() - timezone.now().date()).days)
    return f'{remaining}/{total} days'


def schedule_cancel_at_period_end(subscription: RestaurantSubscription) -> RestaurantSubscription:
    if subscription.status != RestaurantSubscription.Status.ACTIVE:
        raise ValueError('Only an active subscription can be cancelled.')
    if not subscription.plan_id:
        raise ValueError('Select a plan before cancelling.')
    if not subscription.current_period_end and subscription.next_billing_date:
        subscription.current_period_end = subscription.next_billing_date
    subscription.cancel_at_period_end = True
    subscription.auto_renew = False
    subscription.save(
        update_fields=['cancel_at_period_end', 'auto_renew', 'current_period_end', 'updated_at']
    )
    return subscription


def reactivate_scheduled_cancellation(subscription: RestaurantSubscription) -> RestaurantSubscription:
    if not subscription.cancel_at_period_end:
        raise ValueError('Subscription is not scheduled for cancellation.')
    if subscription.status != RestaurantSubscription.Status.ACTIVE:
        raise ValueError('Only an active subscription can be reactivated.')
    subscription.cancel_at_period_end = False
    subscription.auto_renew = True
    subscription.save(update_fields=['cancel_at_period_end', 'auto_renew', 'updated_at'])
    return subscription


def finalize_pending_cancellations(now=None) -> int:
    """Flip active+cancel_at_period_end subscriptions to cancelled once the period ends."""
    now = now or timezone.now()
    qs = RestaurantSubscription.objects.filter(
        status=RestaurantSubscription.Status.ACTIVE,
        cancel_at_period_end=True,
        current_period_end__lte=now,
    )
    return qs.update(
        status=RestaurantSubscription.Status.CANCELLED,
        cancel_at_period_end=False,
        auto_renew=False,
    )


def advance_billing_period(subscription: RestaurantSubscription):
    now = timezone.now()
    if subscription.billing_cycle == RestaurantSubscription.BillingCycle.ANNUAL:
        delta = timedelta(days=365)
    else:
        delta = timedelta(days=30)
    start = subscription.current_period_end or now
    subscription.current_period_start = start
    subscription.current_period_end = start + delta
    subscription.next_billing_date = subscription.current_period_end
    subscription.save(
        update_fields=[
            'current_period_start',
            'current_period_end',
            'next_billing_date',
            'updated_at',
        ]
    )


def expire_trials_past_due() -> int:
    now = timezone.now()
    qs = RestaurantSubscription.objects.filter(
        status=RestaurantSubscription.Status.TRIAL,
        trial_ends_at__lte=now,
    )
    return qs.update(
        status=RestaurantSubscription.Status.PAST_DUE,
        payment_failed_at=now,
    )


def mark_subscription_payment_failed(subscription: RestaurantSubscription) -> None:
    """Record a billing failure. Write lock applies only after grace days elapse."""
    now = timezone.now()
    subscription.status = RestaurantSubscription.Status.PAST_DUE
    subscription.payment_failed_at = now
    subscription.save(update_fields=['status', 'payment_failed_at', 'updated_at'])


def invoice_has_plan_portion(invoice: Invoice) -> bool:
    from rb.saas_billing_models import InvoiceLineItem

    return invoice.line_items.filter(item_type=InvoiceLineItem.ItemType.PLAN).exists()


def invoice_has_addon_portion(invoice: Invoice) -> bool:
    from rb.saas_billing_models import InvoiceLineItem

    return invoice.line_items.filter(item_type=InvoiceLineItem.ItemType.ADDON).exists()


def confirm_saas_invoice_base_charge(invoice: Invoice, *, payment_id: str = '') -> None:
    """Record a verified Razorpay subscription charge against an OPEN invoice."""
    fields: list[str] = []
    if payment_id and not invoice.razorpay_subscription_charge_id:
        invoice.razorpay_subscription_charge_id = payment_id[:100]
        fields.append('razorpay_subscription_charge_id')
    if fields:
        invoice.save(update_fields=fields)


def try_complete_saas_billing_cycle(invoice: Invoice, *, payment_id: str = '') -> bool:
    """
    Mark invoice paid and advance the billing period only when every required
    portion (base subscription + add-on payment link) is confirmed.
    A full-invoice payment link covers both portions.
    """
    if invoice.status == Invoice.Status.PAID:
        return True
    from rb.saas_razorpay import payment_link_covers_full_invoice, payment_link_is_paid

    link_id = (invoice.razorpay_addon_order_id or '').strip()
    link_paid = bool(link_id) and payment_link_is_paid(link_id)
    full_link_paid = link_paid and payment_link_covers_full_invoice(invoice, link_id)
    if full_link_paid and invoice_has_plan_portion(invoice) and not invoice.razorpay_subscription_charge_id:
        confirm_saas_invoice_base_charge(invoice, payment_id=payment_id or 'payment_link')
        invoice.refresh_from_db()
    if invoice_has_plan_portion(invoice) and not invoice.razorpay_subscription_charge_id:
        return False
    if invoice_has_addon_portion(invoice):
        if link_id and not link_paid:
            return False
    mark_saas_invoice_paid_from_gateway(invoice, payment_id=payment_id, advance_period=True)
    return True


def ensure_outstanding_invoice_payment_link(invoice: Invoice) -> Invoice:
    """
    Put a restaurant-billing Razorpay link on an unpaid invoice.

    Auto-renew uses a Razorpay subscription that is often never authorized
    (first cycle is a one-shot order, e.g. Netbanking). Without this link the
    owner has nowhere in the restaurant panel to pay, and Razorpay emails the
    charge as a customer invoice instead.
    """
    if invoice.status == Invoice.Status.PAID or invoice.grand_total <= 0:
        return invoice
    existing = (invoice.razorpay_addon_payment_link or '').strip()
    if existing and (invoice.razorpay_addon_order_id or '').strip():
        return invoice
    from rb.saas_razorpay import create_addon_payment_link

    kind = 'saas_invoice' if invoice_has_plan_portion(invoice) else 'saas_addons'
    description = (
        f'ReserveBites invoice #{invoice.id}'
        if kind == 'saas_invoice'
        else f'ReserveBites add-ons invoice #{invoice.id}'
    )
    link = create_addon_payment_link(
        amount=invoice.grand_total,
        restaurant_id=invoice.restaurant_id,
        invoice_id=invoice.id,
        description=description,
        kind=kind,
    )
    if not link or link.get('skipped') or not link.get('id'):
        return invoice
    invoice.razorpay_addon_order_id = link.get('id') or link.get('order_id') or ''
    invoice.razorpay_addon_payment_link = link.get('short_url') or ''
    invoice.save(update_fields=['razorpay_addon_order_id', 'razorpay_addon_payment_link'])
    return invoice


def mark_saas_invoice_paid_from_gateway(
    invoice: Invoice,
    *,
    payment_id: str = '',
    advance_period: bool = False,
) -> None:
    """Mark invoice paid only when gateway confirms payment."""
    now = timezone.now()
    invoice.status = Invoice.Status.PAID
    invoice.paid_at = now
    fields = ['status', 'paid_at']
    if payment_id and not invoice.razorpay_subscription_charge_id:
        invoice.razorpay_subscription_charge_id = payment_id[:100]
        fields.append('razorpay_subscription_charge_id')
    invoice.save(update_fields=fields)
    if invoice.subscription_id:
        recover_subscription_after_payment(invoice.subscription)
        if advance_period:
            advance_billing_period(invoice.subscription)


def saas_online_billing_required() -> bool:
    from rb.saas_billing_models import get_manual_offline_billing
    from rb.kiosk_razorpay import razorpay_configured

    return razorpay_configured() or get_manual_offline_billing()


def saas_razorpay_payments_enabled() -> bool:
    from rb.kiosk_razorpay import razorpay_configured

    return razorpay_configured()


def recover_subscription_after_payment(subscription: RestaurantSubscription) -> None:
    subscription.status = RestaurantSubscription.Status.ACTIVE
    subscription.payment_failed_at = None
    subscription.save(update_fields=['status', 'payment_failed_at', 'updated_at'])


@transaction.atomic
def finalize_subscription_activation(
    subscription: RestaurantSubscription,
    *,
    razorpay_mandate_id: str = '',
    mark_first_invoice_paid: bool = True,
) -> tuple[RestaurantSubscription, Invoice | None]:
    """
    Activate subscription for the current period and create the first invoice.
    Supports base-plan activation or add-ons-only (plan_id may be None).
    Only marks the invoice PAID when mark_first_invoice_paid=True (after verified payment).
    """
    from rb.saas_device_entitlements import restaurant_has_any_addon_entitlement

    if not subscription.plan_id and not restaurant_has_any_addon_entitlement(subscription.restaurant):
        raise ValueError('Select a plan or enable at least one add-on before activating.')

    now = timezone.now()
    was_active = subscription.status == RestaurantSubscription.Status.ACTIVE
    mid_cycle = (
        was_active
        and subscription.current_period_start
        and subscription.current_period_end
    )

    update_fields = ['status', 'payment_failed_at', 'updated_at']
    subscription.status = RestaurantSubscription.Status.ACTIVE
    subscription.payment_failed_at = None
    if razorpay_mandate_id:
        subscription.razorpay_mandate_id = razorpay_mandate_id
        update_fields.append('razorpay_mandate_id')

    if mid_cycle:
        subscription.save(update_fields=update_fields)
        from rb.saas_device_entitlements import ensure_plan_included_device_floors

        ensure_plan_included_device_floors(subscription.restaurant)
        return subscription, None

    delta = timedelta(
        days=365 if subscription.billing_cycle == RestaurantSubscription.BillingCycle.ANNUAL else 30
    )
    subscription.current_period_start = now
    subscription.current_period_end = now + delta
    subscription.next_billing_date = subscription.current_period_end
    update_fields.extend(
        ['current_period_start', 'current_period_end', 'next_billing_date']
    )
    subscription.save(update_fields=update_fields)

    from rb.saas_device_entitlements import ensure_plan_included_device_floors

    ensure_plan_included_device_floors(subscription.restaurant)

    calc = calculate_invoice_for_restaurant(
        subscription.restaurant,
        subscription.current_period_start,
        subscription.current_period_end,
        billing_cycle=subscription.billing_cycle,
    )
    invoice = persist_invoice_from_calculation(
        subscription.restaurant,
        subscription,
        subscription.current_period_start,
        subscription.current_period_end,
        calc,
    )
    if mark_first_invoice_paid:
        invoice.status = Invoice.Status.PAID
        invoice.paid_at = now
        paid_fields = ['status', 'paid_at']
        if razorpay_mandate_id:
            invoice.razorpay_subscription_charge_id = razorpay_mandate_id
            paid_fields.append('razorpay_subscription_charge_id')
        invoice.save(update_fields=paid_fields)
    else:
        invoice.status = Invoice.Status.OPEN
        invoice.save(update_fields=['status'])
    return subscription, invoice


def queue_plan_change_proration(
    *,
    restaurant,
    old_plan: SubscriptionPlan,
    new_plan: SubscriptionPlan,
    billing_cycle: str,
    period_start,
    period_end,
    branch_count: int,
) -> PendingBillingAdjustment | None:
    """Charge/credit the plan price difference for remaining days of the current period."""
    if old_plan.id == new_plan.id or branch_count <= 0:
        return None
    old_unit = old_plan.price_for_cycle(billing_cycle)
    new_unit = new_plan.price_for_cycle(billing_cycle)
    delta_per_branch = new_unit - old_unit
    if delta_per_branch == 0:
        return None
    amount = compute_mid_cycle_proration(
        unit_price=abs(delta_per_branch),
        quantity=branch_count,
        period_start=period_start,
        period_end=period_end,
    )
    if delta_per_branch < 0:
        amount = -amount
    return PendingBillingAdjustment.objects.create(
        restaurant=restaurant,
        amount=amount,
        description=(
            f'Plan change: {old_plan.name} to {new_plan.name}, prorated '
            f'({remaining_label(period_start, period_end)} remaining)'
        ),
    )


def redeem_coupon(restaurant, coupon_code: str) -> PricingOffer:
    from django.db.models import F

    code = (coupon_code or '').strip()
    if not code:
        raise ValueError('Coupon code is required.')
    offer = (
        PricingOffer.objects.filter(coupon_code__iexact=code, is_active=True)
        .order_by('-valid_from')
        .first()
    )
    if offer is None or not offer.is_valid_now():
        raise ValueError('Invalid or expired coupon.')
    _, created = RedeemedOffer.objects.get_or_create(
        restaurant=restaurant,
        offer=offer,
        defaults={'coupon_code': code},
    )
    if created:
        PricingOffer.objects.filter(pk=offer.pk).update(times_redeemed=F('times_redeemed') + 1)
        offer.refresh_from_db(fields=['times_redeemed'])
    return offer