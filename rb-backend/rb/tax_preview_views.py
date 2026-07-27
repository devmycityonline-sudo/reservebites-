"""Public / authenticated read-only GST tax preview (display only)."""

from __future__ import annotations

from decimal import Decimal, InvalidOperation

from rest_framework.permissions import AllowAny
from rest_framework.views import APIView

from rb.models import Branch
from rb.tax_engine import MissingTaxCategoryError
from rb.tax_preview_services import (
    preview_order_tax,
    resolve_preview_line_dicts,
    serialize_tax_unavailable,
)
from rb.utils import error_response, success_response, validation_error_response


def _dec(value, default=None):
    if value is None or value == '':
        return default
    try:
        return Decimal(str(value))
    except (InvalidOperation, TypeError, ValueError):
        return default if default is not None else Decimal('0')


class TaxPreviewView(APIView):
    """
    POST /api/tax/preview/

    Body: branch_id, items[{menu_item_id, variant_id?, quantity, addon_ids?}],
          optional fees/discounts/customer_state.
    Returns engine totals identical to checkout (compute_order_tax).
    """

    permission_classes = [AllowAny]

    def post(self, request):
        branch_id = request.data.get('branch_id')
        if not branch_id:
            return validation_error_response({'branch_id': 'Required'})
        branch = (
            Branch.objects.filter(pk=branch_id, is_active=True)
            .select_related('restaurant')
            .first()
        )
        if branch is None:
            return error_response('Branch not found', 404)

        items = request.data.get('items') or []
        try:
            line_dicts = resolve_preview_line_dicts(branch_id=branch.id, items=items)
        except Exception as exc:
            from django.core.exceptions import ValidationError as DjangoValidationError

            if isinstance(exc, DjangoValidationError):
                return validation_error_response(exc.message_dict if hasattr(exc, 'message_dict') else {'detail': list(exc.messages)})
            return validation_error_response({'items': str(exc)})

        try:
            data = preview_order_tax(
                branch=branch,
                line_dicts=line_dicts,
                restaurant_funded_discount=_dec(request.data.get('restaurant_funded_discount')),
                platform_funded_discount=_dec(request.data.get('platform_funded_discount')),
                discount_amount=_dec(request.data.get('discount_amount'), Decimal('0')) or Decimal('0'),
                delivery_fee=_dec(request.data.get('delivery_fee'), Decimal('0')) or Decimal('0'),
                packaging_fee=_dec(request.data.get('packaging_fee'), Decimal('0')) or Decimal('0'),
                platform_fee=_dec(request.data.get('platform_fee'), Decimal('0')) or Decimal('0'),
                customer_state=(request.data.get('customer_state') or None),
            )
        except MissingTaxCategoryError as exc:
            return success_response(
                {
                    **serialize_tax_unavailable(str(exc)),
                    'subtotal': str(
                        sum((d['item_total'] for d in line_dicts), Decimal('0'))
                    ),
                },
                status=200,
            )

        return success_response(data)
