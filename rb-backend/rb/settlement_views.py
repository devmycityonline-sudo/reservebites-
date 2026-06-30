from django.http import HttpResponse
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from rb.permissions import IsSuperAdmin
from rb.restaurant_permissions import IsRestaurantOwner, get_owner_restaurant_or_404
from rb.settlement_api_views import serialize_settlement
from rb.settlement_models import RestaurantSettlement, week_bounds_for
from rb.services.settlement_service import sync_branch_settlements
from rb.utils import error_response, success_response


class OwnerSettlementListView(APIView):
    """Legacy: GET /api/restaurants/my/<restaurant_id>/settlements/"""

    permission_classes = [IsAuthenticated, IsRestaurantOwner]

    def get(self, request, restaurant_id):
        restaurant = get_owner_restaurant_or_404(request.user, restaurant_id)
        branch_id = request.query_params.get('branch_id')
        if branch_id is None:
            return error_response('branch_id is required.', status.HTTP_400_BAD_REQUEST)
        from rb.restaurant_permissions import get_owner_branch_or_404

        branch = get_owner_branch_or_404(request.user, restaurant_id, branch_id)
        settlements = sync_branch_settlements(restaurant, branch)
        current_start, _ = week_bounds_for(timezone.localdate())
        current = next((row for row in settlements if row.week_start == current_start), None)
        rows = [serialize_settlement(row) for row in settlements]

        if request.query_params.get('export') == 'csv':
            import csv
            from io import StringIO

            buffer = StringIO()
            writer = csv.writer(buffer)
            writer.writerow(
                [
                    'Week start',
                    'Week end',
                    'Orders',
                    'Gross amount',
                    'Commission',
                    'Net payout',
                    'Status',
                    'Paid at',
                    'Transaction ID',
                ]
            )
            for row in rows:
                writer.writerow(
                    [
                        row['week_start'],
                        row['week_end'],
                        row['total_orders'],
                        row['gross_amount'],
                        row['commission_amount'],
                        row['net_payout'],
                        row['status'],
                        row['paid_at'] or '',
                        row['transaction_id'] or '',
                    ]
                )
            response = HttpResponse(buffer.getvalue(), content_type='text/csv')
            response['Content-Disposition'] = f'attachment; filename="settlements-{restaurant_id}.csv"'
            return response

        return success_response(
            {
                'current_week': serialize_settlement(current) if current else None,
                'results': rows,
            },
            message='Settlements fetched successfully',
        )


class AdminRestaurantSettlementListView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def get(self, request):
        from rb.models import Restaurant

        week_start = request.query_params.get('week_start')
        qs = RestaurantSettlement.objects.select_related('restaurant').order_by('-week_start')
        if week_start:
            qs = qs.filter(week_start=week_start)

        if request.query_params.get('sync') == '1':
            from rb.models import Branch, Restaurant

            for restaurant in Restaurant.objects.filter(
                approval_status='approved',
                is_active=True,
            ):
                for branch in Branch.objects.filter(restaurant=restaurant, is_active=True):
                    sync_branch_settlements(restaurant, branch, weeks_back=4)

        rows = [serialize_settlement(row, include_restaurant=True) for row in qs[:200]]
        gross = sum(float(row['gross_amount']) for row in rows)
        commission = sum(float(row['commission_amount']) for row in rows)
        payouts = sum(float(row['net_payout']) for row in rows)
        return success_response(
            {
                'summary': {
                    'gross_revenue': f'{gross:.2f}',
                    'commission_amount': f'{commission:.2f}',
                    'net_payout': f'{payouts:.2f}',
                },
                'results': rows,
            }
        )


class AdminRestaurantSettlementApproveView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def post(self, request, pk):
        settlement = RestaurantSettlement.objects.filter(pk=pk).first()
        if not settlement:
            return error_response('Settlement not found.', status=status.HTTP_404_NOT_FOUND)
        settlement.status = RestaurantSettlement.Status.PAID
        settlement.paid_at = timezone.now()
        settlement.payment_reference = str(
            request.data.get('transaction_id') or request.data.get('payment_reference', ''),
        ).strip()
        settlement.hold_reason = ''
        settlement.save(update_fields=['status', 'paid_at', 'payment_reference', 'hold_reason', 'updated_at'])
        return success_response(
            serialize_settlement(settlement, include_restaurant=True),
            message='Settlement marked as paid',
        )


class AdminRestaurantSettlementHoldView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def post(self, request, pk):
        settlement = RestaurantSettlement.objects.filter(pk=pk).first()
        if not settlement:
            return error_response('Settlement not found.', status=status.HTTP_404_NOT_FOUND)
        reason = str(request.data.get('reason', '')).strip()
        if not reason:
            return error_response('Hold reason is required.', status=status.HTTP_400_BAD_REQUEST)
        settlement.status = RestaurantSettlement.Status.ON_HOLD
        settlement.hold_reason = reason
        settlement.save(update_fields=['status', 'hold_reason', 'updated_at'])
        return success_response(
            serialize_settlement(settlement, include_restaurant=True),
            message='Settlement placed on hold',
        )

