"""Apportioned GST tax lines for combo menu items (one line per component)."""

from __future__ import annotations

from decimal import Decimal

from menu.combo_services import (
    component_line_total,
    compute_combo_base_price,
    is_combo_item,
    resolve_combo_line_quantity,
)
from menu.models import MenuComboComponent
from rb.tax_engine import TaxableLineInput, TaxLineResult, q2
from rb.tax_resolution import get_effective_tax


def apportion_combo_item_total(
    combo_item,
    item_total: Decimal,
) -> list[tuple[MenuComboComponent, Decimal]]:
    """Split combo line total across components by standalone component weights.

    The last component absorbs any rounding remainder so apportioned amounts
    sum exactly to ``item_total``.
    """
    components = list(
        combo_item.combo_components.select_related('component_item', 'variant').order_by(
            'sort_order', 'id'
        )
    )
    if not components:
        raise ValueError('Combo has no components.')

    standalone_total = compute_combo_base_price(combo_item)
    if standalone_total <= 0:
        raise ValueError('Combo standalone total must be positive.')

    total = q2(Decimal(str(item_total)))
    apportioned: list[tuple[MenuComboComponent, Decimal]] = []
    remaining = total

    for index, component in enumerate(components):
        if index == len(components) - 1:
            amount = remaining
        else:
            weight = component_line_total(component)
            amount = q2(total * weight / standalone_total)
            remaining = q2(remaining - amount)
        apportioned.append((component, amount))

    return apportioned


def build_combo_taxable_lines(
    *,
    line_index: int,
    item_dict: dict,
) -> list[TaxableLineInput]:
    """Expand one combo order-item dict into per-component TaxableLineInput rows."""
    menu_item = item_dict.get('menu_item')
    if menu_item is None or not is_combo_item(menu_item):
        raise ValueError('Expected a combo menu item.')

    combo_name = item_dict.get('menu_item_name') or menu_item.name
    quantity = resolve_combo_line_quantity(item_dict, context=combo_name)
    item_total = q2(Decimal(str(item_dict['item_total'])))

    lines: list[TaxableLineInput] = []
    for comp_idx, (component, apportioned_amount) in enumerate(
        apportion_combo_item_total(menu_item, item_total)
    ):
        tax_category = get_effective_tax(
            component.component_item,
            variant=component.variant,
            include_platform_default=False,
        )
        tax_cat_id = tax_category.id if tax_category else None

        comp_name = component.component_item.name
        if component.variant_id and component.variant is not None:
            comp_name = f'{comp_name} ({component.variant.name})'

        lines.append(
            TaxableLineInput(
                key=f'line:{line_index}:comp:{comp_idx}',
                description=f'{combo_name} — {comp_name}',
                tax_category_id=tax_cat_id,
                amount=apportioned_amount,
                quantity=quantity,
                menu_item_id=component.component_item_id,
                liable_entity='restaurant',
            )
        )
    return lines


def _order_line_index_from_tax_key(key: str) -> int:
    parts = key.split(':')
    if len(parts) >= 2 and parts[0] == 'line' and parts[1].isdigit():
        return int(parts[1])
    raise ValueError(f'Unexpected tax line key: {key}')


def group_item_tax_lines(item_lines: list[TaxLineResult]) -> list[TaxLineResult]:
    """Collapse per-component combo tax lines back to one result per order item."""
    if not item_lines:
        return []

    from collections import defaultdict

    groups: dict[int, list[TaxLineResult]] = defaultdict(list)
    for line in item_lines:
        groups[_order_line_index_from_tax_key(line.key)].append(line)

    grouped: list[TaxLineResult] = []
    for index in sorted(groups.keys()):
        lines = groups[index]
        if len(lines) == 1:
            grouped.append(lines[0])
        else:
            grouped.append(merge_tax_line_results(lines))
    return grouped


def merge_tax_line_results(lines: list[TaxLineResult]) -> TaxLineResult:
    """Sum component tax lines into one OrderItem-level snapshot."""
    if len(lines) == 1:
        return lines[0]

    first = lines[0]
    taxable = q2(sum((line.taxable_value for line in lines), Decimal('0')))
    undiscounted = q2(sum((line.undiscounted_taxable_value for line in lines), Decimal('0')))
    gross = q2(sum((line.gross_amount for line in lines), Decimal('0')))
    rest_disc = q2(sum((line.restaurant_discount_share for line in lines), Decimal('0')))
    plat_disc = q2(sum((line.platform_discount_share for line in lines), Decimal('0')))
    disc_share = q2(sum((line.discount_share for line in lines), Decimal('0')))
    cgst_amt = q2(sum((line.cgst_amount for line in lines), Decimal('0')))
    sgst_amt = q2(sum((line.sgst_amount for line in lines), Decimal('0')))
    igst_amt = q2(sum((line.igst_amount for line in lines), Decimal('0')))
    cess_amt = q2(sum((line.cess_amount for line in lines), Decimal('0')))
    tax_amt = q2(sum((line.tax_amount for line in lines), Decimal('0')))

    cgst_p = q2(cgst_amt / taxable * Decimal('100')) if taxable > 0 else Decimal('0')
    sgst_p = q2(sgst_amt / taxable * Decimal('100')) if taxable > 0 else Decimal('0')
    igst_p = q2(igst_amt / taxable * Decimal('100')) if taxable > 0 else Decimal('0')
    cess_p = q2(cess_amt / taxable * Decimal('100')) if taxable > 0 else Decimal('0')

    combo_key = first.key.split(':comp:', 1)[0]
    combo_description = first.description.split(' — ', 1)[0]

    funded = first.discount_funded_by
    if any(line.discount_funded_by != funded for line in lines):
        funded = 'mixed'

    return TaxLineResult(
        key=combo_key,
        description=combo_description,
        tax_category_id=first.tax_category_id,
        tax_category_name=first.tax_category_name,
        hsn_sac_code=first.hsn_sac_code,
        tax_version_id=first.tax_version_id,
        quantity=first.quantity,
        gross_amount=gross,
        undiscounted_taxable_value=undiscounted,
        restaurant_discount_share=rest_disc,
        platform_discount_share=plat_disc,
        discount_share=disc_share,
        discount_funded_by=funded,
        taxable_value=taxable,
        cgst_percent=cgst_p,
        sgst_percent=sgst_p,
        igst_percent=igst_p,
        cess_percent=cess_p,
        cgst_amount=cgst_amt,
        sgst_amount=sgst_amt,
        igst_amount=igst_amt,
        cess_amount=cess_amt,
        tax_amount=tax_amt,
        is_inter_state=first.is_inter_state,
        liable_entity=first.liable_entity,
        gstin=first.gstin,
        is_fee=False,
        fee_type=None,
    )


def component_tax_lines_for_order_index(
    item_lines: list[TaxLineResult],
    order_index: int,
) -> list[TaxLineResult]:
    prefix = f'line:{order_index}:comp:'
    return [line for line in item_lines if line.key.startswith(prefix)]


def enrich_components_snapshot_with_tax(
    components_snapshot: list[dict] | None,
    component_tax_lines: list[TaxLineResult],
) -> list[dict]:
    if not components_snapshot:
        return []
    if len(components_snapshot) != len(component_tax_lines):
        return list(components_snapshot)

    enriched: list[dict] = []
    for snap, tax_line in zip(components_snapshot, component_tax_lines):
        row = dict(snap)
        row.update(
            {
                'tax_category_id': tax_line.tax_category_id,
                'tax_category_name': tax_line.tax_category_name,
                'hsn_sac_code': tax_line.hsn_sac_code,
                'cgst_percent': str(tax_line.cgst_percent),
                'sgst_percent': str(tax_line.sgst_percent),
                'igst_percent': str(tax_line.igst_percent),
                'taxable_value': str(tax_line.taxable_value),
                'tax_amount': str(tax_line.tax_amount),
            }
        )
        enriched.append(row)
    return enriched
