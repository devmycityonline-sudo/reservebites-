"""Admin tax refund / reverse endpoints for Financials."""

from __future__ import annotations

from decimal import Decimal

from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from rb.tax_admin_views import TaxAdminPermission
from rb.utils import error_response, success_response, validation_error_response


class AdminOrderTaxRefundView(APIView):
    """Admin full/partial tax refund using snapshotted amounts (Financials)."""

    permission_classes = [IsAuthenticated, TaxAdminPermission]

    def post(self, request, order_id):
        from rb.order_models import Order, OrderItem
        from rb.tax_refund_services import (
            cancel_order_preserving_invoice,
            record_tax_refund_after_cancel,
            refund_order_tax_snapshot,
            remove_order_item_using_snapshot,
        )
        from rb.takeaway_services import log_order_status_change

        order = (
            Order.objects.select_related('branch', 'restaurant')
            .prefetch_related('items')
            .filter(pk=order_id)
            .first()
        )
        if not order:
            return error_response('Order not found', 404)

        mode = (request.data.get('mode') or 'full').strip().lower()
        invoice_before = order.invoice_number or ''

        if mode == 'partial':
            item_ids = request.data.get('order_item_ids') or []
            if not item_ids:
                return validation_error_response(
                    {'order_item_ids': 'Required for partial refund'}
                )
            reversed_total = {
                'taxable_value': Decimal('0'),
                'cgst_amount': Decimal('0'),
                'sgst_amount': Decimal('0'),
                'igst_amount': Decimal('0'),
                'cess_amount': Decimal('0'),
                'tax_amount': Decimal('0'),
            }
            for raw_id in item_ids:
                item = OrderItem.objects.filter(
                    pk=int(raw_id),
                    order_id=order.pk,
                    item_status=OrderItem.ItemStatus.ACTIVE,
                ).first()
                if not item:
                    return validation_error_response(
                        {'order_item_ids': f'Active item {raw_id} not found on order'}
                    )
                before = {
                    'taxable_value': item.taxable_value or Decimal('0'),
                    'cgst_amount': item.cgst_amount or Decimal('0'),
                    'sgst_amount': item.sgst_amount or Decimal('0'),
                    'igst_amount': item.igst_amount or Decimal('0'),
                    'cess_amount': item.cess_amount or Decimal('0'),
                    'tax_amount': item.tax_amount or Decimal('0'),
                }
                remove_order_item_using_snapshot(item)
                for key in reversed_total:
                    reversed_total[key] = Decimal(str(reversed_total[key])) + Decimal(
                        str(before[key])
                    )
            order.refresh_from_db()
            return success_response(
                {
                    'mode': 'partial',
                    'order_id': order.id,
                    'invoice_number': order.invoice_number or invoice_before,
                    'invoice_preserved': bool(invoice_before)
                    and (order.invoice_number or invoice_before) == invoice_before,
                    'reversed_tax': {k: str(v) for k, v in reversed_total.items()},
                    'order_tax_amount': str(order.tax_amount),
                }
            )

        if order.status == Order.Status.CANCELLED:
            reversed_tax = record_tax_refund_after_cancel(
                order, reason=request.data.get('reason') or 'Admin refund'
            )
        else:
            reason = (request.data.get('reason') or 'Admin full tax refund').strip()
            old_status = order.status
            cancel_order_preserving_invoice(order, reason=reason, user=request.user)
            log_order_status_change(
                order, old_status, Order.Status.CANCELLED, changed_by=request.user
            )
            order.refresh_from_db()
            reversed_tax = refund_order_tax_snapshot(order)

        order.refresh_from_db()
        return success_response(
            {
                'mode': 'full',
                'order_id': order.id,
                'status': order.status,
                'invoice_number': order.invoice_number or invoice_before,
                'invoice_preserved': bool(invoice_before)
                and (order.invoice_number or '') == invoice_before,
                'reversed_tax': {k: str(v) for k, v in reversed_tax.items()},
            }
        )
