"""Read-only GST preview helpers — never persist; matches checkout engine math."""

from __future__ import annotations

from decimal import Decimal

from django.core.exceptions import ValidationError

from rb.tax_engine import MissingTaxCategoryError, compute_order_tax, q2
from rb.tax_services import build_tax_lines_from_order_item_dicts

ZERO = Decimal('0.00')


def resolve_preview_line_dicts(*, branch_id: int, items: list[dict]) -> list[dict]:
    """Build line_dicts from menu_item_id / variant_id / quantity / addon_ids."""
    from menu.models import MenuItem, MenuItemVariant
    from rb.takeaway_services import compute_takeaway_line_item

    if not items:
        raise ValidationError({'items': 'At least one item is required.'})

    line_dicts: list[dict] = []
    for row in items:
        menu_item_id = row.get('menu_item_id')
        if not menu_item_id:
            raise ValidationError({'items': 'menu_item_id is required on each item.'})
        menu_item = (
            MenuItem.objects.filter(pk=menu_item_id, branch_id=branch_id, is_active=True)
            .select_related('tax_category')
            .first()
        )
        if menu_item is None:
            raise ValidationError({'items': f'Menu item {menu_item_id} not found for this branch.'})

        quantity = int(row.get('quantity') or 0)
        if quantity <= 0:
            raise ValidationError({'items': 'Quantity must be positive.'})

        variant = None
        variant_id = row.get('variant_id')
        if variant_id:
            variant = MenuItemVariant.objects.filter(
                pk=variant_id, item_id=menu_item.id, is_active=True
            ).first()
            if variant is None:
                raise ValidationError({'items': f'Variant {variant_id} not found.'})

        addon_ids = list(row.get('addon_ids') or row.get('selected_addons') or [])
        line = compute_takeaway_line_item(menu_item, variant, addon_ids, quantity)
        line_dicts.append(line)
    return line_dicts


def preview_order_tax(
    *,
    branch,
    line_dicts: list[dict],
    restaurant_funded_discount: Decimal | None = None,
    platform_funded_discount: Decimal | None = None,
    discount_amount: Decimal = ZERO,
    delivery_fee: Decimal = ZERO,
    packaging_fee: Decimal = ZERO,
    platform_fee: Decimal = ZERO,
    customer_state: str | None = None,
) -> dict:
    """
    Run compute_order_tax for display. Raises MissingTaxCategoryError on bad mapping.
    """
    restaurant = getattr(branch, 'restaurant', None)
    branch_state = getattr(branch, 'state', None) or getattr(restaurant, 'state', None)
    tax = compute_order_tax(
        lines=build_tax_lines_from_order_item_dicts(line_dicts),
        restaurant_funded_discount=restaurant_funded_discount,
        platform_funded_discount=platform_funded_discount,
        discount_amount=discount_amount,
        delivery_fee=delivery_fee,
        packaging_fee=packaging_fee,
        platform_fee=platform_fee,
        branch_state=branch_state,
        customer_state=customer_state,
        restaurant_gstin=getattr(restaurant, 'gst_number', '') or '',
    )
    return {
        'subtotal': str(tax.subtotal),
        'tax_amount': str(tax.tax_amount),
        'taxable_value': str(tax.taxable_value),
        'cgst_amount': str(tax.cgst_amount),
        'sgst_amount': str(tax.sgst_amount),
        'igst_amount': str(tax.igst_amount),
        'cess_amount': str(tax.cess_amount),
        'total_amount': str(tax.total_amount),
        'delivery_fee': str(tax.delivery_fee),
        'packaging_fee': str(tax.packaging_fee),
        'platform_fee': str(tax.platform_fee),
        'discount_amount': str(tax.discount_amount),
        'restaurant_funded_discount': str(tax.restaurant_funded_discount),
        'platform_funded_discount': str(tax.platform_funded_discount),
        'tax_unavailable': False,
        'tax_error': None,
    }


def serialize_tax_unavailable(message: str) -> dict:
    return {
        'subtotal': '0.00',
        'tax_amount': '0.00',
        'taxable_value': '0.00',
        'cgst_amount': '0.00',
        'sgst_amount': '0.00',
        'igst_amount': '0.00',
        'cess_amount': '0.00',
        'total_amount': '0.00',
        'delivery_fee': '0.00',
        'packaging_fee': '0.00',
        'platform_fee': '0.00',
        'discount_amount': '0.00',
        'restaurant_funded_discount': '0.00',
        'platform_funded_discount': '0.00',
        'tax_unavailable': True,
        'tax_error': message,
    }
