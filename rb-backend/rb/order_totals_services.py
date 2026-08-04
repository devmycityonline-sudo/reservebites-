"""Single source of truth for POS order/bill totals (subtotal → service charge → GST)."""

from dataclasses import dataclass
from decimal import Decimal

from rb.order_models import Order, OrderItem

DEFAULT_GST_PERCENT = Decimal('5')


@dataclass(frozen=True)
class OrderTotals:
    subtotal: Decimal
    service_charge_percent: Decimal
    service_charge_amount: Decimal
    gst_percent: Decimal
    gst_amount: Decimal
    discount_amount: Decimal
    delivery_fee: Decimal
    platform_fee: Decimal
    total: Decimal
    gst_percent_is_default: bool


def _quantize(value: Decimal) -> Decimal:
    return value.quantize(Decimal('0.01'))


def _resolve_gst_percent(branch) -> tuple[Decimal, bool]:
    raw = getattr(branch, 'pos_gst_percent', None)
    if raw is None or raw == '':
        return DEFAULT_GST_PERCENT, True
    return Decimal(str(raw)), False


def compute_pos_order_totals(
    *,
    branch,
    subtotal: Decimal,
    discount_amount: Decimal = Decimal('0'),
    delivery_fee: Decimal = Decimal('0'),
    platform_fee: Decimal = Decimal('0'),
) -> OrderTotals:
    """Branch-configured totals with post-tax discount (product decision).

    Calculation order: subtotal → service charge → GST on (subtotal + service
    charge) → subtract discount → add delivery/platform fees. Discount is
    applied after tax, not before — do not move discount ahead of GST.
    """
    service_charge_percent = Decimal(str(getattr(branch, 'pos_service_charge_percent', None) or 0))
    gst_percent, gst_percent_is_default = _resolve_gst_percent(branch)

    subtotal = _quantize(subtotal)
    service_charge_amount = _quantize(subtotal * service_charge_percent / Decimal('100'))
    taxable = subtotal + service_charge_amount
    gst_amount = _quantize(taxable * gst_percent / Decimal('100'))
    discount_amount = _quantize(discount_amount)
    delivery_fee = _quantize(delivery_fee)
    platform_fee = _quantize(platform_fee)
    extras = delivery_fee + platform_fee
    total = _quantize(
        subtotal + service_charge_amount + gst_amount + extras - discount_amount,
    )
    if total < Decimal('0'):
        total = Decimal('0')

    return OrderTotals(
        subtotal=subtotal,
        service_charge_percent=service_charge_percent,
        service_charge_amount=service_charge_amount,
        gst_percent=gst_percent,
        gst_amount=gst_amount,
        discount_amount=discount_amount,
        delivery_fee=delivery_fee,
        platform_fee=platform_fee,
        total=total,
        gst_percent_is_default=gst_percent_is_default,
    )


def subtotal_from_line_items(line_items) -> Decimal:
    return _quantize(sum((Decimal(str(item['item_total'])) for item in line_items), Decimal('0')))


def compute_pos_order_totals_from_line_items(
    branch,
    line_items,
    *,
    discount_amount: Decimal = Decimal('0'),
    restaurant_funded_discount=None,
    platform_funded_discount=None,
    delivery_fee: Decimal = Decimal('0'),
    platform_fee: Decimal = Decimal('0'),
    packaging_fee: Decimal = Decimal('0'),
    customer_state: str | None = None,
) -> OrderTotals:
    """POS line-item totals via shared category GST engine (+ branch service charge)."""
    from rb.tax_engine import TaxableLineInput, compute_order_tax, q2
    from rb.tax_models import TaxCategory
    from rb.tax_services import build_tax_lines_from_order_item_dicts

    service_charge_percent = Decimal(str(getattr(branch, 'pos_service_charge_percent', None) or 0))
    subtotal = subtotal_from_line_items(line_items)
    service_charge_amount = q2(subtotal * service_charge_percent / Decimal('100'))

    lines = build_tax_lines_from_order_item_dicts(line_items)
    if service_charge_amount > 0:
        food = TaxCategory.objects.filter(applies_to='food', is_active=True).order_by('id').first()
        lines.append(
            TaxableLineInput(
                key='fee:service',
                description='Service charge',
                tax_category_id=food.id if food else None,
                amount=service_charge_amount,
                quantity=1,
                is_fee=True,
                fee_type='service',
            )
        )

    branch_state = getattr(branch, 'state', None) or getattr(
        getattr(branch, 'restaurant', None), 'state', None
    )
    if customer_state is None and getattr(branch, 'pos_gst_mode', '') == 'inter_state':
        customer_state = '__other__'

    tax = compute_order_tax(
        lines=lines,
        discount_amount=discount_amount,
        restaurant_funded_discount=restaurant_funded_discount,
        platform_funded_discount=platform_funded_discount,
        delivery_fee=delivery_fee,
        packaging_fee=packaging_fee,
        platform_fee=platform_fee,
        branch_state=branch_state,
        customer_state=customer_state,
        restaurant_gstin=getattr(getattr(branch, 'restaurant', None), 'gst_number', '') or '',
    )
    return OrderTotals(
        subtotal=tax.subtotal,
        service_charge_percent=service_charge_percent,
        service_charge_amount=service_charge_amount,
        gst_percent=Decimal('0'),
        gst_amount=tax.tax_amount,
        discount_amount=tax.discount_amount,
        delivery_fee=tax.delivery_fee,
        platform_fee=tax.platform_fee,
        total=tax.total_amount,
        gst_percent_is_default=False,
    )


def order_active_subtotal(order: Order) -> Decimal:
    items = OrderItem.objects.filter(
        order_id=order.pk,
        item_status=OrderItem.ItemStatus.ACTIVE,
    )
    return _quantize(sum((item.item_total for item in items), Decimal('0')))


def compute_pos_order_totals_from_order(order: Order) -> OrderTotals:
    return compute_pos_order_totals(
        branch=order.branch,
        subtotal=order_active_subtotal(order),
        discount_amount=order.discount_amount or Decimal('0'),
        delivery_fee=order.delivery_fee or Decimal('0'),
        platform_fee=order.platform_fee or Decimal('0'),
    )
