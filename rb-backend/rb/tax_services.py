"""Helpers to apply tax engine results onto Order / OrderItem and audit admin changes."""

from __future__ import annotations

from decimal import Decimal

from django.utils import timezone

from rb.tax_engine import (
    OrderTaxResult,
    TaxableLineInput,
    allocate_next_invoice_number,
    compute_order_tax,
    get_platform_gstin,
    mark_tax_versions_used,
    q2,
    resolve_item_tax_category_id,
)
from rb.tax_models import OrderFeeTaxLine, TaxCategoryAuditLog


def write_tax_audit(*, tax_category=None, action, old_value=None, new_value=None, admin=None):
    TaxCategoryAuditLog.objects.create(
        tax_category=tax_category,
        action=action,
        old_value=old_value,
        new_value=new_value,
        admin=admin,
    )


def build_tax_lines_from_cart_items(cart_items) -> list[TaxableLineInput]:
    from menu.combo_services import get_combo_unit_price, is_combo_item, money
    from menu.combo_tax_lines import build_combo_taxable_lines

    lines: list[TaxableLineInput] = []
    for index, ci in enumerate(cart_items):
        menu_item = ci.menu_item
        if is_combo_item(menu_item):
            unit_price = get_combo_unit_price(menu_item)
            item_total = money(unit_price * ci.quantity)
            lines.extend(
                build_combo_taxable_lines(
                    line_index=index,
                    item_dict={
                        'menu_item': menu_item,
                        'menu_item_name': menu_item.name,
                        'item_total': item_total,
                        'quantity': ci.quantity,
                    },
                )
            )
            continue

        variant = getattr(ci, 'variant', None)
        tax_cat_id = resolve_item_tax_category_id(menu_item=menu_item, variant=variant)
        name = menu_item.name
        if variant:
            name = f'{name} ({variant.name})'
        lines.append(
            TaxableLineInput(
                key=f'cart:{ci.id or index}',
                description=name,
                tax_category_id=tax_cat_id,
                amount=Decimal(str(ci.line_total if hasattr(ci, 'line_total') else _cart_line_total(ci))),
                quantity=ci.quantity,
                menu_item_id=menu_item.id,
                liable_entity='restaurant',
            )
        )
    return lines


def _cart_line_total(ci) -> Decimal:
    unit = Decimal(str(ci.unit_price if hasattr(ci, 'unit_price') else ci.menu_item.discounted_price))
    addons = Decimal(str(getattr(ci, 'addons_total', 0) or 0))
    return (unit + addons) * ci.quantity


def build_tax_lines_from_order_item_dicts(line_dicts) -> list[TaxableLineInput]:
    """line_dicts: list with menu_item, variant?, item_total, quantity, menu_item_name."""
    from menu.combo_services import is_combo_item
    from menu.combo_tax_lines import build_combo_taxable_lines

    lines: list[TaxableLineInput] = []
    for index, item in enumerate(line_dicts):
        menu_item = item.get('menu_item')
        if menu_item is not None and is_combo_item(menu_item):
            lines.extend(build_combo_taxable_lines(line_index=index, item_dict=item))
            continue

        variant = item.get('variant')
        tax_cat_id = None
        if menu_item is not None:
            tax_cat_id = resolve_item_tax_category_id(menu_item=menu_item, variant=variant)
        lines.append(
            TaxableLineInput(
                key=f'line:{index}',
                description=item.get('menu_item_name') or getattr(menu_item, 'name', f'Item {index}'),
                tax_category_id=tax_cat_id,
                amount=Decimal(str(item['item_total'])),
                quantity=int(item.get('quantity') or 1),
                menu_item_id=getattr(menu_item, 'id', None),
                liable_entity='restaurant',
            )
        )
    return lines


def apply_tax_result_to_order(order, tax_result: OrderTaxResult, *, assign_invoice: bool = True) -> None:
    order.subtotal = tax_result.subtotal
    order.discount_amount = tax_result.discount_amount
    order.restaurant_funded_discount = tax_result.restaurant_funded_discount
    order.platform_funded_discount = tax_result.platform_funded_discount
    order.delivery_fee = tax_result.delivery_fee
    order.packaging_fee = tax_result.packaging_fee
    order.platform_fee = tax_result.platform_fee
    # Payment convenience total (both entities) — invoice UI must use restaurant/platform splits
    order.tax_amount = tax_result.tax_amount
    order.taxable_value = tax_result.taxable_value
    order.cgst_amount = tax_result.cgst_amount
    order.sgst_amount = tax_result.sgst_amount
    order.igst_amount = tax_result.igst_amount
    order.cess_amount = tax_result.cess_amount
    order.is_inter_state_tax = tax_result.is_inter_state
    order.tax_computed_at = tax_result.as_of
    order.total_amount = tax_result.total_amount

    restaurant = order.restaurant
    order.restaurant_gstin_snapshot = (
        tax_result.restaurant.gstin
        or getattr(restaurant, 'gst_number', '')
        or ''
    )
    order.platform_gstin_snapshot = tax_result.platform.gstin or get_platform_gstin()

    order.restaurant_taxable_value = tax_result.restaurant.taxable_value
    order.restaurant_cgst_amount = tax_result.restaurant.cgst_amount
    order.restaurant_sgst_amount = tax_result.restaurant.sgst_amount
    order.restaurant_igst_amount = tax_result.restaurant.igst_amount
    order.restaurant_cess_amount = tax_result.restaurant.cess_amount
    order.restaurant_tax_amount = tax_result.restaurant.tax_amount

    order.platform_taxable_value = tax_result.platform.taxable_value
    order.platform_cgst_amount = tax_result.platform.cgst_amount
    order.platform_sgst_amount = tax_result.platform.sgst_amount
    order.platform_igst_amount = tax_result.platform.igst_amount
    order.platform_cess_amount = tax_result.platform.cess_amount
    order.platform_tax_amount = tax_result.platform.tax_amount

    # Restaurant settlement base: restaurant-liable taxable + restaurant GST
    # (excludes platform fee / platform GST).
    order.restaurant_revenue = q2(
        tax_result.restaurant.taxable_value + tax_result.restaurant.tax_amount
    )

    if assign_invoice and not order.invoice_number:
        order.invoice_number = allocate_next_invoice_number(order.branch, when=tax_result.as_of)
        from rb.tax_engine import indian_financial_year

        order.invoice_financial_year = indian_financial_year(tax_result.as_of)

    _persist_fee_tax_lines(order, tax_result)


def _persist_fee_tax_lines(order, tax_result: OrderTaxResult) -> None:
    """Replace fee tax line snapshots (delivery / packaging / platform)."""
    if not getattr(order, 'pk', None):
        return
    OrderFeeTaxLine.objects.filter(order_id=order.pk).delete()
    fee_lines = [line for line in tax_result.lines if line.is_fee]
    for line in fee_lines:
        OrderFeeTaxLine.objects.create(
            order=order,
            line_key=line.key,
            description=line.description,
            fee_type=line.fee_type or '',
            tax_liable_entity=line.liable_entity,
            gstin_snapshot=line.gstin,
            tax_category_id=line.tax_category_id,
            tax_category_version_id=line.tax_version_id,
            hsn_sac_code=line.hsn_sac_code,
            taxable_value=line.taxable_value,
            cgst_percent=line.cgst_percent,
            sgst_percent=line.sgst_percent,
            igst_percent=line.igst_percent,
            cess_percent=line.cess_percent,
            cgst_amount=line.cgst_amount,
            sgst_amount=line.sgst_amount,
            igst_amount=line.igst_amount,
            cess_amount=line.cess_amount,
            tax_amount=line.tax_amount,
            is_inter_state=line.is_inter_state,
        )


def apply_tax_line_to_order_item(order_item, line_result) -> None:
    order_item.tax_category_id = line_result.tax_category_id
    order_item.tax_category_version_id = line_result.tax_version_id
    order_item.hsn_sac_code = line_result.hsn_sac_code
    order_item.undiscounted_taxable_value = line_result.undiscounted_taxable_value
    order_item.taxable_value = line_result.taxable_value
    order_item.line_discount_amount = line_result.discount_share
    order_item.tax_reducing_discount = line_result.restaurant_discount_share
    order_item.discount_funded_by = line_result.discount_funded_by or ''
    order_item.cgst_percent = line_result.cgst_percent
    order_item.sgst_percent = line_result.sgst_percent
    order_item.igst_percent = line_result.igst_percent
    order_item.cess_percent = line_result.cess_percent
    order_item.cgst_amount = line_result.cgst_amount
    order_item.sgst_amount = line_result.sgst_amount
    order_item.igst_amount = line_result.igst_amount
    order_item.cess_amount = line_result.cess_amount
    order_item.tax_amount = line_result.tax_amount
    order_item.tax_liable_entity = line_result.liable_entity


def compute_and_apply_order_tax(
    *,
    order,
    line_dicts,
    discount_amount=Decimal('0'),
    restaurant_funded_discount=None,
    platform_funded_discount=None,
    discount_funded_by=None,
    delivery_fee=Decimal('0'),
    packaging_fee=Decimal('0'),
    platform_fee=Decimal('0'),
    service_charge_amount=Decimal('0'),
    customer_state: str | None = None,
    as_of=None,
    assign_invoice: bool = True,
) -> OrderTaxResult:
    from rb.tax_models import TaxCategory

    branch = order.branch
    restaurant = order.restaurant
    branch_state = getattr(branch, 'state', None) or getattr(restaurant, 'state', None)
    if customer_state is None and order.delivery_address_id:
        customer_state = getattr(order.delivery_address, 'state', None)

    lines = build_tax_lines_from_order_item_dicts(line_dicts)
    service_charge = Decimal(str(service_charge_amount or 0))
    if service_charge > 0:
        food = TaxCategory.objects.filter(applies_to='food', is_active=True).order_by('id').first()
        lines.append(
            TaxableLineInput(
                key='fee:service',
                description='Service charge',
                tax_category_id=food.id if food else None,
                amount=service_charge,
                quantity=1,
                is_fee=True,
                fee_type='service',
            )
        )

    tax_result = compute_order_tax(
        lines=lines,
        discount_amount=Decimal(str(discount_amount or 0)),
        restaurant_funded_discount=restaurant_funded_discount,
        platform_funded_discount=platform_funded_discount,
        discount_funded_by=discount_funded_by,
        delivery_fee=Decimal(str(delivery_fee or 0)),
        packaging_fee=Decimal(str(packaging_fee or 0)),
        platform_fee=Decimal(str(platform_fee or 0)),
        branch_state=branch_state,
        customer_state=customer_state,
        restaurant_gstin=getattr(restaurant, 'gst_number', '') or '',
        as_of=as_of or timezone.now(),
    )
    apply_tax_result_to_order(order, tax_result, assign_invoice=assign_invoice)
    mark_tax_versions_used([line.tax_version_id for line in tax_result.lines], when=tax_result.as_of)
    return tax_result
