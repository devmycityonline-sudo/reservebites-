from django.db.models import Q

from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from rb.order_models import Order
from rb.restaurant_permissions import IsBranchStaffOrOwnerForOrders, get_branch_for_user
from rb.takeaway_serializers import TakeawayOrderSerializer
from rb.utils import success_response


LIVE_SERVICE_TYPES = (
    Order.ServiceType.DELIVERY,
    Order.ServiceType.TAKEAWAY,
    Order.ServiceType.DRIVE_THROUGH,
    Order.ServiceType.DINE_IN,
)

COMPLETED_QUEUE_STATUSES = (
    Order.Status.OUT_FOR_DELIVERY,
    Order.Status.PICKED_UP,
    Order.Status.DELIVERED,
    Order.Status.COMPLETED,
    Order.Status.CANCELLED,
    Order.Status.REJECTED,
)


def _live_orders_for_branch(branch):
    return (
        Order.objects.filter(branch=branch, service_type__in=LIVE_SERVICE_TYPES)
        .select_related(
            'user',
            'restaurant',
            'branch',
            'delivery_address',
            'delivery_agent',
            'queue_entry',
        )
        .prefetch_related('items', 'status_logs')
        .order_by('-created_at')
    )


def _apply_live_queue_filter(qs, queue: str):
    if queue == 'new':
        return qs.filter(status=Order.Status.PENDING)
    if queue == 'preparing':
        return qs.filter(
            status__in=[
                Order.Status.CONFIRMED,
                Order.Status.ACCEPTED,
                Order.Status.PREPARING,
            ]
        )
    if queue == 'ready':
        return qs.filter(
            status__in=[Order.Status.READY, Order.Status.READY_FOR_PICKUP]
        )
    if queue == 'completed':
        return qs.filter(status__in=COMPLETED_QUEUE_STATUSES)
    return qs


class BranchLiveOrdersListView(APIView):
    """GET /api/restaurants/my/<rid>/branches/<bid>/live-orders/"""

    permission_classes = [IsAuthenticated, IsBranchStaffOrOwnerForOrders]

    def get(self, request, restaurant_id, branch_id):
        branch = get_branch_for_user(request.user, restaurant_id, branch_id)
        qs = _live_orders_for_branch(branch)

        if status_filter := request.query_params.get('status'):
            qs = qs.filter(status=status_filter)

        if queue := request.query_params.get('queue'):
            qs = _apply_live_queue_filter(qs, queue)

        if search := request.query_params.get('search', '').strip():
            qs = qs.filter(
                Q(order_number__icontains=search)
                | Q(user__full_name__icontains=search)
                | Q(user__phone__icontains=search)
                | Q(table_number__icontains=search)
            )

        page = max(int(request.query_params.get('page', 1)), 1)
        page_size = min(max(int(request.query_params.get('page_size', 50)), 1), 100)
        total = qs.count()
        start = (page - 1) * page_size
        page_qs = qs[start : start + page_size]

        return success_response(
            {
                'results': TakeawayOrderSerializer(page_qs, many=True).data,
                'count': total,
                'page': page,
                'page_size': page_size,
                'total_pages': (total + page_size - 1) // page_size if total else 1,
            }
        )
