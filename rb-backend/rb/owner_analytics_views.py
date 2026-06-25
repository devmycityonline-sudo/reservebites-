import csv
from datetime import timedelta
from decimal import Decimal
from io import StringIO

from django.db.models import Count, Sum
from django.db.models.functions import ExtractHour, ExtractWeekDay, TruncDate
from django.http import HttpResponse
from django.utils import timezone
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from rb.order_models import Order, OrderItem
from rb.restaurant_permissions import IsRestaurantOwner, get_owner_branch_or_404, get_owner_restaurant_or_404
from rb.utils import error_response, success_response
COMPLETED_STATUSES = (
    Order.Status.COMPLETED,
    Order.Status.DELIVERED,
    Order.Status.PICKED_UP,
)

SERVICE_TYPE_LABELS = {
    Order.ServiceType.DELIVERY: 'Delivery',
    Order.ServiceType.DINE_IN: 'Dine-in',
    Order.ServiceType.TAKEAWAY: 'Takeaway',
    Order.ServiceType.DRIVE_THROUGH: 'Drive-through',
}

WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']


def _django_weekday_to_row(weekday):
    """Django ExtractWeekDay: 1=Sunday … 7=Saturday → Mon=0 … Sun=6."""
    return (int(weekday) + 5) % 7


def build_owner_analytics(restaurant, branch_id=None, period='week'):
    days = 30 if period == 'month' else 7
    since = timezone.now() - timedelta(days=days - 1)

    base_qs = Order.objects.filter(restaurant=restaurant, created_at__gte=since)
    if branch_id:
        base_qs = base_qs.filter(branch_id=branch_id)

    revenue_qs = base_qs.filter(status__in=COMPLETED_STATUSES)

    totals = revenue_qs.aggregate(
        total_revenue=Sum('total_amount'),
        total_orders=Count('id'),
    )
    total_revenue = totals['total_revenue'] or Decimal('0')
    total_orders = totals['total_orders'] or 0
    avg_order_value = (total_revenue / total_orders) if total_orders else Decimal('0')

    revenue_rows = (
        revenue_qs.annotate(day=TruncDate('created_at'))
        .values('day')
        .annotate(revenue=Sum('total_amount'), orders=Count('id'))
        .order_by('day')
    )
    revenue_by_day = [
        {
            'label': row['day'].strftime('%a') if row['day'] else '',
            'date': row['day'].isoformat() if row['day'] else '',
            'value': float(row['revenue'] or 0),
            'orders': row['orders'],
        }
        for row in revenue_rows
    ]

    breakdown_rows = (
        base_qs.values('service_type')
        .annotate(count=Count('id'))
        .order_by('-count')
    )
    order_type_breakdown = [
        {
            'name': SERVICE_TYPE_LABELS.get(row['service_type'], row['service_type']),
            'value': row['count'],
        }
        for row in breakdown_rows
        if row['count']
    ]

    peak_grid = [[0 for _ in range(7)] for _ in range(7)]
    peak_rows = (
        base_qs.annotate(weekday=ExtractWeekDay('created_at'), hour=ExtractHour('created_at'))
        .values('weekday', 'hour')
        .annotate(count=Count('id'))
    )
    for row in peak_rows:
        day_row = _django_weekday_to_row(row['weekday'])
        hour = int(row['hour'])
        slot = min((hour * 7) // 24, 6)
        peak_grid[day_row][slot] += row['count']

    best_rows = (
        OrderItem.objects.filter(order__in=revenue_qs)
        .values('menu_item_name')
        .annotate(sold=Sum('quantity'))
        .order_by('-sold')[:5]
    )
    best_selling_items = [
        {'name': row['menu_item_name'], 'sold': int(row['sold'] or 0)}
        for row in best_rows
    ]

    customer_counts = (
        revenue_qs.values('user_id')
        .annotate(order_count=Count('id'))
    )
    unique_customers = customer_counts.count()
    repeat_customers = customer_counts.filter(order_count__gt=1).count()
    repeat_rate = (
        round((repeat_customers / unique_customers) * 100, 1) if unique_customers else 0.0
    )

    return {
        'period': period,
        'summary': {
            'total_revenue': str(total_revenue),
            'total_orders': total_orders,
            'avg_order_value': str(avg_order_value.quantize(Decimal('0.01'))),
            'repeat_customer_rate': repeat_rate,
        },
        'revenue_by_day': revenue_by_day,
        'order_type_breakdown': order_type_breakdown,
        'peak_hours': peak_grid,
        'best_selling_items': best_selling_items,
    }


class OwnerAnalyticsView(APIView):
    permission_classes = [IsAuthenticated, IsRestaurantOwner]

    def get(self, request, restaurant_id):
        restaurant = get_owner_restaurant_or_404(request.user, restaurant_id)
        period = request.query_params.get('period', 'week')
        if period not in ('week', 'month'):
            return error_response('period must be week or month', status=400)

        branch_id = request.query_params.get('branch_id')
        branch_pk = None
        if branch_id:
            try:
                branch_pk = int(branch_id)
            except (TypeError, ValueError):
                return error_response('branch_id must be an integer', status=400)
            get_owner_branch_or_404(request.user, restaurant_id, branch_pk)

        data = build_owner_analytics(restaurant, branch_pk, period)

        if request.query_params.get('export') == 'csv':
            buffer = StringIO()
            writer = csv.writer(buffer)
            writer.writerow(['Metric', 'Value'])
            writer.writerow(['Period', period])
            writer.writerow(['Total revenue', data['summary']['total_revenue']])
            writer.writerow(['Total orders', data['summary']['total_orders']])
            writer.writerow(['Avg order value', data['summary']['avg_order_value']])
            writer.writerow(['Repeat customer rate %', data['summary']['repeat_customer_rate']])
            writer.writerow([])
            writer.writerow(['Date', 'Revenue', 'Orders'])
            for row in data['revenue_by_day']:
                writer.writerow([row.get('date', ''), row.get('value', 0), row.get('orders', 0)])
            writer.writerow([])
            writer.writerow(['Service type', 'Orders'])
            for row in data['order_type_breakdown']:
                writer.writerow([row['name'], row['value']])
            writer.writerow([])
            writer.writerow(['Best seller', 'Quantity sold'])
            for row in data['best_selling_items']:
                writer.writerow([row['name'], row['sold']])
            response = HttpResponse(buffer.getvalue(), content_type='text/csv')
            response['Content-Disposition'] = f'attachment; filename="analytics-{restaurant_id}.csv"'
            return response

        return success_response(data, message='Analytics fetched successfully')