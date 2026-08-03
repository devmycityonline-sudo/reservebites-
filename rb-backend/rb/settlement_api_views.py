from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import NotFound
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from rb.permissions import IsSuperAdmin
from rb.restaurant_permissions import IsRestaurantOwner, get_owner_branch_or_404, get_owner_restaurant_or_404
from rb.settlement_models import PayoutBankDetail, RestaurantSettlement, SettlementOrderLink, week_bounds_for
from rb.services.settlement_service import (
    generate_weekly_settlements_for_all,
    mask_account_number,
    sync_branch_settlements,
)
from rb.utils import error_response, success_list_response, success_response


def _normalize_status(status_value: str) -> str:
    if status_value == RestaurantSettlement.Status.HELD:
        return RestaurantSettlement.Status.ON_HOLD
    return status_value


def _resolve_owner_restaurant(user, restaurant_id=None):
    if restaurant_id is not None:
        try:
            rid = int(restaurant_id)
        except (TypeError, ValueError):
            raise NotFound('Invalid restaurant_id.')
        return get_owner_restaurant_or_404(user, rid)
    restaurant = user.owned_restaurants.filter(is_active=True).order_by('id').first()
    if restaurant is None:
        raise NotFound('No restaurant found for this owner.')
    return restaurant


def _serialize_order_link(link: SettlementOrderLink) -> dict:
    order = link.order
    return {
        'order_id': order.id,
        'order_number': order.order_number,
        'service_type': order.service_type,
        'total_amount': str(order.total_amount),
        'status': order.status,
        'completed_at': (
            order.delivered_at.isoformat()
            if order.delivered_at
            else order.picked_up_at.isoformat() if order.picked_up_at else order.updated_at.isoformat()
        ),
    }


def serialize_settlement(settlement, *, include_restaurant=False, include_orders=False):
    status_value = _normalize_status(settlement.status)
    data = {
        'id': settlement.id,
        'week_start': settlement.week_start.isoformat(),
        'week_end': settlement.week_end.isoformat(),
        'total_orders': settlement.order_count,
        'gross_amount': str(settlement.gross_revenue),
        'commission_rate': str(settlement.commission_rate),
        'commission_amount': str(settlement.commission_amount),
        'net_payout': str(settlement.net_payout),
        'status': status_value,
        'bank_account_snapshot': settlement.bank_account_snapshot or {},
        'transaction_id': settlement.payment_reference,
        'paid_at': settlement.paid_at.isoformat() if settlement.paid_at else None,
        'created_at': settlement.created_at.isoformat() if settlement.created_at else None,
        'updated_at': settlement.updated_at.isoformat() if settlement.updated_at else None,
        # legacy fields for existing clients
        'order_count': settlement.order_count,
        'gross_revenue': str(settlement.gross_revenue),
        'payment_reference': settlement.payment_reference,
        'hold_reason': settlement.hold_reason,
        'branch_id': settlement.branch_id,
    }
    if include_restaurant:
        data['restaurant_id'] = settlement.restaurant_id
        data['restaurant_name'] = settlement.restaurant.name
    if include_orders:
        links = settlement.order_links.select_related('order').order_by('order__id')
        data['orders'] = [_serialize_order_link(link) for link in links]
    return data


def serialize_payout_bank(payout: PayoutBankDetail) -> dict:
    return {
        'account_holder_name': payout.account_holder_name,
        'account_number_masked': mask_account_number(payout.account_number),
        'ifsc_code': payout.ifsc_code,
        'bank_name': payout.bank_name,
        'branch_name': payout.branch_name,
        'upi_id': payout.upi_id,
        'is_verified': payout.is_verified,
        'verified_at': payout.verified_at.isoformat() if payout.verified_at else None,
    }


def get_or_create_payout_bank(restaurant):
    payout, created = PayoutBankDetail.objects.get_or_create(
        restaurant=restaurant,
        defaults={
            'account_holder_name': restaurant.account_holder_name or '',
            'account_number': restaurant.bank_account_number or '',
            'ifsc_code': restaurant.ifsc_code or '',
            'bank_name': restaurant.bank_name or '',
        },
    )
    return payout


def _resolve_owner_branch(user, restaurant_id, branch_id):
    if branch_id is None:
        raise NotFound('branch_id query parameter is required.')
    try:
        bid = int(branch_id)
    except (TypeError, ValueError):
        raise NotFound('Invalid branch_id.')
    try:
        rid = int(restaurant_id)
    except (TypeError, ValueError):
        raise NotFound('Invalid restaurant_id.')
    return get_owner_branch_or_404(user, rid, bid)


class OwnerSettlementListView(APIView):
    """GET /api/owner/settlements/"""

    permission_classes = [IsAuthenticated, IsRestaurantOwner]

    def get(self, request):
        restaurant_id = request.query_params.get('restaurant_id')
        branch_id = request.query_params.get('branch_id')
        if restaurant_id is None:
            return error_response('restaurant_id is required.', status.HTTP_400_BAD_REQUEST)
        branch = _resolve_owner_branch(request.user, restaurant_id, branch_id)
        settlements = sync_branch_settlements(branch.restaurant, branch)
        # Exclude legacy empty rows; new zero-order weeks are no longer created.
        settlements = [
            row for row in settlements
            if not (row.order_count == 0 and row.gross_revenue == 0)
        ]
        current_start, _ = week_bounds_for(timezone.localdate())
        current = next((row for row in settlements if row.week_start == current_start), None)
        return success_response(
            {
                'current_week': serialize_settlement(current) if current else None,
                'results': [serialize_settlement(row) for row in settlements],
            },
            message='Settlements fetched successfully',
        )


class OwnerSettlementDetailView(APIView):
    """GET /api/owner/settlements/<id>/"""

    permission_classes = [IsAuthenticated, IsRestaurantOwner]

    def get(self, request, pk):
        restaurant_id = request.query_params.get('restaurant_id')
        branch_id = request.query_params.get('branch_id')
        if restaurant_id is None:
            return error_response('restaurant_id is required.', status.HTTP_400_BAD_REQUEST)
        branch = _resolve_owner_branch(request.user, restaurant_id, branch_id)
        settlement = RestaurantSettlement.objects.filter(
            pk=pk,
            restaurant=branch.restaurant,
            branch=branch,
        ).first()
        if settlement is None:
            return error_response('Settlement not found.', status=status.HTTP_404_NOT_FOUND)
        return success_response(
            serialize_settlement(settlement, include_orders=True),
            message='Settlement detail fetched successfully',
        )


class OwnerPayoutBankView(APIView):
    """GET/POST /api/owner/payout-bank/"""

    permission_classes = [IsAuthenticated, IsRestaurantOwner]

    def get(self, request):
        restaurant_id = request.query_params.get('restaurant_id')
        restaurant = _resolve_owner_restaurant(
            request.user,
            restaurant_id,
        )
        payout = get_or_create_payout_bank(restaurant)
        return success_response(serialize_payout_bank(payout), message='Payout bank details fetched')

    def post(self, request):
        restaurant_id = request.data.get('restaurant_id') or request.query_params.get('restaurant_id')
        restaurant = _resolve_owner_restaurant(
            request.user,
            restaurant_id,
        )
        payout = get_or_create_payout_bank(restaurant)

        fields = {
            'account_holder_name': str(request.data.get('account_holder_name', '')).strip(),
            'account_number': str(request.data.get('account_number', '')).strip(),
            'ifsc_code': str(request.data.get('ifsc_code', '')).strip().upper(),
            'bank_name': str(request.data.get('bank_name', '')).strip(),
            'branch_name': str(request.data.get('branch_name', '')).strip(),
            'upi_id': str(request.data.get('upi_id', '')).strip(),
        }
        if not fields['account_holder_name'] or not fields['ifsc_code']:
            return error_response(
                'Account holder name and IFSC are required.',
                status.HTTP_400_BAD_REQUEST,
            )
        if not fields['account_number']:
            fields['account_number'] = payout.account_number
        if not fields['account_number']:
            return error_response('Account number is required.', status.HTTP_400_BAD_REQUEST)

        changed = any(getattr(payout, key) != value for key, value in fields.items())
        for key, value in fields.items():
            setattr(payout, key, value)
        if changed:
            payout.is_verified = False
            payout.verified_at = None
            payout.verified_by = None
        payout.save()

        restaurant.account_holder_name = fields['account_holder_name']
        restaurant.bank_account_number = fields['account_number']
        restaurant.ifsc_code = fields['ifsc_code']
        restaurant.bank_name = fields['bank_name']
        restaurant.save(
            update_fields=['account_holder_name', 'bank_account_number', 'ifsc_code', 'bank_name'],
        )

        return success_response(serialize_payout_bank(payout), message='Payout bank details saved')


class AdminSettlementListView(APIView):
    """GET /api/admin/settlements/"""

    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def get(self, request):
        qs = RestaurantSettlement.objects.select_related('restaurant').order_by('-week_start')
        status_filter = request.query_params.get('status')
        restaurant_id = request.query_params.get('restaurant_id')
        week_start = request.query_params.get('week_start')

        if status_filter and status_filter != 'all':
            if status_filter == 'on_hold':
                qs = qs.filter(status__in=[RestaurantSettlement.Status.ON_HOLD, RestaurantSettlement.Status.HELD])
            else:
                qs = qs.filter(status=status_filter)
        if restaurant_id:
            qs = qs.filter(restaurant_id=restaurant_id)
        if week_start:
            qs = qs.filter(week_start=week_start)

        rows = [serialize_settlement(row, include_restaurant=True) for row in qs[:300]]
        return success_list_response(rows)


class AdminSettlementGenerateView(APIView):
    """POST /api/admin/settlements/generate/"""

    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def post(self, request):
        week_start_raw = request.data.get('week_start')
        week_start = None
        if week_start_raw:
            from datetime import date

            week_start = date.fromisoformat(str(week_start_raw))
        settlements = generate_weekly_settlements_for_all(week_start=week_start)
        return success_response(
            {'generated_count': len(settlements)},
            message=f'Generated {len(settlements)} settlement records',
        )


class AdminSettlementMarkPaidView(APIView):
    """POST /api/admin/settlements/<id>/mark-paid/"""

    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def post(self, request, pk):
        settlement = RestaurantSettlement.objects.filter(pk=pk).select_related('restaurant').first()
        if settlement is None:
            return error_response('Settlement not found.', status=status.HTTP_404_NOT_FOUND)
        if settlement.status != RestaurantSettlement.Status.PENDING:
            return error_response(
                'Only pending settlements can be marked paid '
                f'(current status: {settlement.status}).',
                status=status.HTTP_400_BAD_REQUEST,
            )
        bank = getattr(settlement.restaurant, 'payout_bank_detail', None)
        if not bank or not bank.is_verified:
            return error_response(
                'Cannot mark paid — restaurant bank details are missing or not verified.',
                status=status.HTTP_400_BAD_REQUEST,
            )
        transaction_id = str(request.data.get('transaction_id', '')).strip()
        if not transaction_id:
            return error_response('transaction_id is required.', status.HTTP_400_BAD_REQUEST)

        settlement.status = RestaurantSettlement.Status.PAID
        settlement.payment_reference = transaction_id
        settlement.paid_at = timezone.now()
        settlement.hold_reason = ''
        settlement.save(
            update_fields=['status', 'payment_reference', 'paid_at', 'hold_reason', 'updated_at'],
        )
        return success_response(
            serialize_settlement(settlement, include_restaurant=True),
            message='Settlement marked as paid',
        )


class AdminPayoutBankVerifyView(APIView):
    """POST /api/admin/payout-bank/<restaurant_id>/verify/"""

    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def post(self, request, restaurant_id):
        payout = PayoutBankDetail.objects.filter(restaurant_id=restaurant_id).first()
        if payout is None:
            return error_response('Payout bank details not found.', status.HTTP_404_NOT_FOUND)
        payout.is_verified = True
        payout.verified_at = timezone.now()
        payout.verified_by = request.user
        payout.save(update_fields=['is_verified', 'verified_at', 'verified_by', 'updated_at'])
        return success_response(serialize_payout_bank(payout), message='Bank details verified')
