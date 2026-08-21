from datetime import date, timedelta
from decimal import Decimal
import csv
from io import StringIO

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.db.models import Count, Q, Sum
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from rb.admin_scope import (
    orders_for_user_in_admin_scope,
    orders_queryset_for_admin,
    restaurant_ids_for_admin,
    users_queryset_for_admin,
)
from rb.loyalty_services import serialize_customer_loyalty_summary
from rb.models import Restaurant, RestaurantStaff, User
from rb.order_models import DeliveryAgent, Order, OrderStatusLog
from rb.permissions import IsAdminOrAreaAdmin, IsSuperAdmin, get_restaurant_queryset_for_admin
from rb.admin_permissions import HasAdminPermission
from rb.platform_models import PlatformSettings
from rb.platform_utils import commission_rate_for_service

User = get_user_model()

PLATFORM_COMMISSION_RATE = Decimal('0.15')
COMPLETED_STATUSES = [Order.Status.DELIVERED, Order.Status.COMPLETED]
TERMINAL_BAD = [Order.Status.CANCELLED, Order.Status.REJECTED]
IN_PROGRESS_STATUSES = [
    Order.Status.ACCEPTED,
    Order.Status.CONFIRMED,
    Order.Status.PREPARING,
    Order.Status.READY,
    Order.Status.READY_FOR_PICKUP,
    Order.Status.PICKED_UP,
    Order.Status.OUT_FOR_DELIVERY,
]


def _paginate(request, queryset, default_size=20):
    try:
        page = max(1, int(request.query_params.get('page', 1)))
    except (TypeError, ValueError):
        page = 1
    try:
        page_size = min(100, max(1, int(request.query_params.get('page_size', default_size))))
    except (TypeError, ValueError):
        page_size = default_size
    total = queryset.count()
    start = (page - 1) * page_size
    end = start + page_size
    return queryset[start:end], page, page_size, total


def _restaurant_ids_for_admin(user):
    return restaurant_ids_for_admin(user)


def _users_queryset_for_admin(user):
    return users_queryset_for_admin(user)


def _orders_queryset_for_admin(user):
    return orders_queryset_for_admin(user)


def _orders_for_user_in_admin_scope(admin_user, target_user):
    return orders_for_user_in_admin_scope(admin_user, target_user)


def _ui_role(role):
    mapping = {
        User.Role.SUPER_ADMIN: 'admin',
        User.Role.AREA_ADMIN: 'admin',
        User.Role.RESTAURANT_OWNER: 'owner',
        User.Role.RESTAURANT_STAFF: 'staff',
        User.Role.KITCHEN_STAFF: 'staff',
        User.Role.DELIVERY_AGENT: 'delivery',
        User.Role.CUSTOMER: 'customer',
    }
    return mapping.get(role, role)


def _role_label(role):
    labels = dict(User.Role.choices)
    return labels.get(role, role.replace('_', ' ').title())


def _auth_provider_label(provider):
    labels = dict(User.AuthProvider.choices)
    return labels.get(provider, provider)


def _user_affiliation(user):
    if user.role == User.Role.RESTAURANT_OWNER:
        restaurant = user.owned_restaurants.first()
        return restaurant.name if restaurant else ''
    if user.role in (User.Role.RESTAURANT_STAFF, User.Role.KITCHEN_STAFF):
        profile = user.staff_profiles.filter(is_active=True).select_related('restaurant').first()
        if profile:
            return profile.restaurant.name
        return ''
    if user.role == User.Role.DELIVERY_AGENT:
        agent = DeliveryAgent.objects.filter(user=user).only('city', 'status').first()
        if agent:
            return agent.city or ''
        return ''
    if user.role == User.Role.AREA_ADMIN:
        profile = getattr(user, 'area_admin_profile', None)
        if profile and profile.cities:
            return ', '.join(profile.cities[:3])
    return ''



def _serialize_admin_user(user, *, total_orders=None):
    if total_orders is None:
        total_orders = user.total_orders if hasattr(user, 'total_orders') else user.orders.count()

    delivery_status = ''
    if user.role == User.Role.DELIVERY_AGENT:
        agent = DeliveryAgent.objects.filter(user=user).only('status').first()
        delivery_status = agent.status if agent else ''

    return {
        'id': user.id,
        'name': user.full_name,
        'email': user.email or '',
        'phone': user.phone or '',
        'username': user.username,
        'role': _ui_role(user.role),
        'role_raw': user.role,
        'role_label': _role_label(user.role),
        'auth_provider': user.auth_provider,
        'auth_provider_label': _auth_provider_label(user.auth_provider),
        'panel': user.panel,
        'affiliation': _user_affiliation(user),
        'delivery_status': delivery_status,
        'joined': user.created_at,
        'total_orders': total_orders,
        'status': 'active' if user.is_active else 'blocked',
    }


def _ui_order_status(status_value):
    if status_value == Order.Status.PENDING:
        return 'pending'
    if status_value in COMPLETED_STATUSES:
        return 'completed'
    if status_value in TERMINAL_BAD:
        return 'cancelled'
    if status_value in IN_PROGRESS_STATUSES:
        return 'in-progress'
    return status_value.replace('_', '-')


def _service_type_label(service_type):
    labels = {
        Order.ServiceType.DELIVERY: 'delivery',
        Order.ServiceType.DINE_IN: 'dine-in',
        Order.ServiceType.TAKEAWAY: 'takeaway',
        Order.ServiceType.DRIVE_THROUGH: 'drive-through',
    }
    return labels.get(service_type, service_type)


def _parse_date_range(request):
    from rb.business_timezone import business_localdate

    days = request.query_params.get('days')
    if days:
        try:
            days_int = int(days)
            end = business_localdate()
            start = end - timedelta(days=max(1, days_int) - 1)
            return start, end
        except (TypeError, ValueError):
            pass

    date_from = request.query_params.get('from')
    date_to = request.query_params.get('to')
    if date_from and date_to:
        try:
            from datetime import datetime

            start = datetime.strptime(date_from, '%Y-%m-%d').date()
            end = datetime.strptime(date_to, '%Y-%m-%d').date()
            return start, end
        except ValueError:
            pass

    end = business_localdate()
    start = end - timedelta(days=29)
    return start, end


def _filter_created_at_business_range(qs, start, end, *, field='created_at'):
    from rb.business_timezone import filter_on_business_date_range

    return filter_on_business_date_range(qs, field, date_from=start, date_to=end)


class AdminUserListView(APIView):
    permission_classes = [IsAdminOrAreaAdmin]

    def get(self, request):
        qs = _users_queryset_for_admin(request.user).annotate(
            total_orders=Count('orders', distinct=True),
        )

        search = (request.query_params.get('search') or '').strip()
        if search:
            qs = qs.filter(
                Q(full_name__icontains=search)
                | Q(email__icontains=search)
                | Q(username__icontains=search)
                | Q(phone__icontains=search)
            )

        role_filter = (request.query_params.get('role') or '').strip().lower()
        if role_filter and role_filter != 'all':
            valid_raw_roles = {choice[0] for choice in User.Role.choices}
            if role_filter in valid_raw_roles:
                qs = qs.filter(role=role_filter)
            else:
                role_map = {
                    'admin': [User.Role.SUPER_ADMIN, User.Role.AREA_ADMIN],
                    'owner': [User.Role.RESTAURANT_OWNER],
                    'customer': [User.Role.CUSTOMER],
                    'delivery': [User.Role.DELIVERY_AGENT],
                    'staff': [User.Role.RESTAURANT_STAFF, User.Role.KITCHEN_STAFF],
                }
                roles = role_map.get(role_filter)
                if roles:
                    qs = qs.filter(role__in=roles)

        status_filter = (request.query_params.get('status') or '').strip().lower()
        if status_filter == 'active':
            qs = qs.filter(is_active=True)
        elif status_filter == 'blocked':
            qs = qs.filter(is_active=False)

        sort = (request.query_params.get('sort') or 'joined').strip().lower()
        sort_dir = (request.query_params.get('sort_dir') or 'desc').strip().lower()
        if sort_dir not in ('asc', 'desc'):
            sort_dir = 'desc'
        sort_fields = {
            'name': 'full_name',
            'joined': 'created_at',
            'orders': 'total_orders',
        }
        order_field = sort_fields.get(sort, 'created_at')
        order_prefix = '' if sort_dir == 'asc' else '-'
        qs = qs.order_by(f'{order_prefix}{order_field}')

        page_qs, page, page_size, total = _paginate(request, qs)

        results = [
            _serialize_admin_user(user, total_orders=user.total_orders)
            for user in page_qs
        ]
        super_admin_ids = list(
            User.objects.filter(role=User.Role.SUPER_ADMIN).values_list('id', flat=True)
        )
        sole_super_admin_id = super_admin_ids[0] if len(super_admin_ids) == 1 else None
        return Response(
            {
                'results': results,
                'page': page,
                'page_size': page_size,
                'total': total,
                'total_pages': max(1, (total + page_size - 1) // page_size),
                'super_admin_exists': bool(super_admin_ids),
                'sole_super_admin_id': sole_super_admin_id,
            }
        )


class AdminUserDetailView(APIView):
    permission_classes = [IsAdminOrAreaAdmin]

    def get(self, request, pk):
        user = _users_queryset_for_admin(request.user).filter(pk=pk).first()
        if not user:
            return Response({'detail': 'User not found.'}, status=status.HTTP_404_NOT_FOUND)

        order_scope = _orders_for_user_in_admin_scope(request.user, user)
        recent_orders = (
            order_scope.select_related('restaurant').order_by('-created_at')[:10]
        )

        payload = _serialize_admin_user(user, total_orders=order_scope.count())
        super_admin_ids = list(
            User.objects.filter(role=User.Role.SUPER_ADMIN).values_list('id', flat=True)
        )
        payload['super_admin_exists'] = bool(super_admin_ids)
        payload['sole_super_admin_id'] = super_admin_ids[0] if len(super_admin_ids) == 1 else None
        if user.role == User.Role.CUSTOMER:
            payload['loyalty'] = serialize_customer_loyalty_summary(user)
        payload['recent_orders'] = [
            {
                'id': order.id,
                'order_number': order.order_number,
                'restaurant_name': order.restaurant.name,
                'status': order.status,
                'total_amount': str(order.total_amount),
                'created_at': order.created_at,
            }
            for order in recent_orders
        ]
        return Response(payload)


class AdminUserUpdateView(APIView):
    """PATCH /api/admin/users/<pk>/update/ — activate/deactivate only.

    Arbitrary role changes from the Users admin page are disabled.
    Legitimate role assignment (area admins, approvals) uses other endpoints.
    """

    permission_classes = [HasAdminPermission('users.manage')]

    def patch(self, request, pk):
        if 'role' in request.data:
            return Response(
                {
                    'role': (
                        'Changing user roles from the Users admin API is disabled. '
                        'Use Area Admins or approval flows for role assignment.'
                    ),
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        user = _users_queryset_for_admin(request.user).filter(pk=pk).first()
        if not user:
            return Response({'detail': 'User not found.'}, status=status.HTTP_404_NOT_FOUND)

        if user.role == User.Role.SUPER_ADMIN and user.id != request.user.id:
            return Response(
                {'detail': 'Cannot modify another super admin.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if (
            user.id == request.user.id
            and user.role == User.Role.SUPER_ADMIN
            and 'is_active' in request.data
            and not bool(request.data['is_active'])
        ):
            return Response(
                {'is_active': 'Sole Super Admin cannot suspend themselves.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        update_fields = []
        if 'is_active' in request.data:
            user.is_active = bool(request.data['is_active'])
            update_fields.append('is_active')

        if update_fields:
            try:
                user.save(update_fields=update_fields)
            except ValidationError as exc:
                return Response(exc.message_dict, status=status.HTTP_400_BAD_REQUEST)

        return Response({'status': 'updated', 'id': user.id})


def _apply_admin_order_list_filters(request, qs):
    search = (request.query_params.get('search') or '').strip()
    if search:
        qs = qs.filter(
            Q(order_number__icontains=search)
            | Q(restaurant__name__icontains=search)
            | Q(user__full_name__icontains=search)
        )

    date_str = (request.query_params.get('date') or '').strip()
    if date_str:
        try:
            from datetime import datetime

            from rb.business_timezone import filter_on_business_date

            day = datetime.strptime(date_str, '%Y-%m-%d').date()
            qs = filter_on_business_date(qs, 'created_at', day)
        except ValueError:
            pass

    service_type = (request.query_params.get('type') or '').strip().lower()
    type_map = {
        'delivery': Order.ServiceType.DELIVERY,
        'dine-in': Order.ServiceType.DINE_IN,
        'takeaway': Order.ServiceType.TAKEAWAY,
        'drive-through': Order.ServiceType.DRIVE_THROUGH,
    }
    if service_type and service_type != 'all' and service_type in type_map:
        qs = qs.filter(service_type=type_map[service_type])

    status_filter = (request.query_params.get('status') or '').strip().lower()
    if status_filter == 'pending':
        qs = qs.filter(status=Order.Status.PENDING)
    elif status_filter == 'completed':
        qs = qs.filter(status__in=COMPLETED_STATUSES)
    elif status_filter == 'cancelled':
        qs = qs.filter(status__in=TERMINAL_BAD)
    elif status_filter == 'in-progress':
        qs = qs.filter(status__in=IN_PROGRESS_STATUSES)

    restaurant_id = request.query_params.get('restaurant')
    if restaurant_id and restaurant_id != 'all':
        try:
            qs = qs.filter(restaurant_id=int(restaurant_id))
        except (TypeError, ValueError):
            pass

    city = (request.query_params.get('city') or '').strip()
    if city and city.lower() != 'all':
        qs = qs.filter(Q(branch__city__iexact=city) | Q(restaurant__city__iexact=city))

    return qs


def _serialize_admin_order_list_item(order):
    return {
        'id': order.id,
        'order_number': order.order_number,
        'restaurant_id': order.restaurant_id,
        'restaurant_name': order.restaurant.name,
        'customer_name': order.user.full_name,
        'city': order.branch.city or order.restaurant.city or '',
        'order_type': _service_type_label(order.service_type),
        'status': _ui_order_status(order.status),
        'status_raw': order.status,
        'amount': str(order.total_amount),
        'tax_amount': str(order.tax_amount or 0),
        'cgst_amount': str(order.cgst_amount or 0),
        'sgst_amount': str(order.sgst_amount or 0),
        'igst_amount': str(order.igst_amount or 0),
        'is_inter_state_tax': bool(order.is_inter_state_tax),
        'invoice_number': order.invoice_number or '',
        'created_at': order.created_at,
    }


class AdminOrderListView(APIView):
    permission_classes = [IsAdminOrAreaAdmin]
    MAX_CSV_EXPORT_ROWS = 5000

    def _csv_response(self, orders):
        buffer = StringIO()
        writer = csv.writer(buffer)
        writer.writerow(
            [
                'Order',
                'Customer',
                'Customer phone',
                'Restaurant',
                'Branch',
                'City',
                'Type',
                'Status',
                'Status raw',
                'Amount',
                'Payment method',
                'Payment status',
                'Created at',
            ]
        )
        for order in orders:
            writer.writerow(
                [
                    order.order_number,
                    order.user.full_name,
                    order.user.phone or '',
                    order.restaurant.name,
                    order.branch.name,
                    order.branch.city or order.restaurant.city or '',
                    _service_type_label(order.service_type),
                    _ui_order_status(order.status),
                    order.status,
                    str(order.total_amount),
                    order.payment_method or '',
                    order.payment_status or '',
                    order.created_at.isoformat() if order.created_at else '',
                ]
            )

        filename = f'admin-orders-{date.today().isoformat()}.csv'
        response = HttpResponse(buffer.getvalue(), content_type='text/csv')
        response['Content-Disposition'] = f'attachment; filename="{filename}"'
        return response

    def get(self, request):
        qs = _apply_admin_order_list_filters(request, _orders_queryset_for_admin(request.user))

        if request.query_params.get('export') == 'csv':
            total = qs.count()
            if total > self.MAX_CSV_EXPORT_ROWS:
                return Response(
                    {
                        'detail': (
                            f'Export limit exceeded: {total} orders match your filters '
                            f'(maximum {self.MAX_CSV_EXPORT_ROWS:,}). '
                            'Narrow your filters and try again.'
                        )
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )
            return self._csv_response(list(qs))

        page_qs, page, page_size, total = _paginate(request, qs)

        results = [_serialize_admin_order_list_item(order) for order in page_qs]

        restaurants = list(
            get_restaurant_queryset_for_admin(request.user)
            .order_by('name')
            .values('id', 'name', 'city')
        )
        cities = sorted(
            {
                c
                for c in get_restaurant_queryset_for_admin(request.user)
                .exclude(city='')
                .values_list('city', flat=True)
                .distinct()
            }
        )

        return Response(
            {
                'results': results,
                'page': page,
                'page_size': page_size,
                'total': total,
                'total_pages': max(1, (total + page_size - 1) // page_size),
                'restaurants': restaurants,
                'cities': cities,
            }
        )


class AdminOrderDetailView(APIView):
    permission_classes = [IsAdminOrAreaAdmin]

    def get(self, request, pk):
        restaurant_ids = _restaurant_ids_for_admin(request.user)
        order = (
            Order.objects.filter(pk=pk, restaurant_id__in=restaurant_ids)
            .select_related('restaurant', 'branch', 'user', 'delivery_agent')
            .prefetch_related('items', 'status_logs')
            .first()
        )
        if not order:
            return Response({'detail': 'Order not found.'}, status=status.HTTP_404_NOT_FOUND)

        logs = [
            {
                'old_status': log.old_status,
                'new_status': log.new_status,
                'changed_at': log.changed_at,
            }
            for log in order.status_logs.all().order_by('changed_at')
        ]

        return Response(
            {
                'id': order.id,
                'order_number': order.order_number,
                'restaurant_name': order.restaurant.name,
                'branch_name': order.branch.name,
                'customer_name': order.user.full_name,
                'customer_phone': order.user.phone or '',
                'city': order.branch.city or order.restaurant.city or '',
                'order_type': _service_type_label(order.service_type),
                'status': order.status,
                'status_label': _ui_order_status(order.status),
                'amount': str(order.total_amount),
                'subtotal': str(order.subtotal),
                'delivery_fee': str(order.delivery_fee),
                'tax_amount': str(order.tax_amount),
                'cgst_amount': str(order.cgst_amount or 0),
                'sgst_amount': str(order.sgst_amount or 0),
                'igst_amount': str(order.igst_amount or 0),
                'is_inter_state_tax': bool(order.is_inter_state_tax),
                'invoice_number': order.invoice_number or '',
                'restaurant_gstin': order.restaurant_gstin_snapshot or '',
                'platform_gstin': order.platform_gstin_snapshot or '',
                'payment_method': order.payment_method,
                'payment_status': order.payment_status,
                'created_at': order.created_at,
                'delivery_agent_name': (
                    order.delivery_agent.full_name if order.delivery_agent else None
                ),
                'delivery_agent_phone': (
                    order.delivery_agent.phone if order.delivery_agent else None
                ),
                'items': [
                    {
                        'id': item.id,
                        'name': item.menu_item_name,
                        'quantity': item.quantity,
                        'item_total': str(item.item_total),
                    }
                    for item in order.items.all()
                ],
                'status_logs': logs,
            }
        )


class AdminFinancialsView(APIView):
    permission_classes = [HasAdminPermission('financials.view')]

    def get(self, request):
        start, end = _parse_date_range(request)
        restaurant_ids = _restaurant_ids_for_admin(request.user)
        settings = PlatformSettings.get_solo()

        completed_orders = _filter_created_at_business_range(
            Order.objects.filter(
                restaurant_id__in=restaurant_ids,
                status__in=COMPLETED_STATUSES,
            ),
            start,
            end,
        ).only('total_amount', 'service_type', 'restaurant_id')

        gross = Decimal('0')
        commission = Decimal('0')
        order_count = 0
        restaurant_stats = {}

        for order in completed_orders.iterator():
            order_count += 1
            amount = order.total_amount or Decimal('0')
            rate = commission_rate_for_service(settings, order.service_type)
            order_commission = (amount * rate).quantize(Decimal('0.01'))
            gross += amount
            commission += order_commission

            stats = restaurant_stats.setdefault(
                order.restaurant_id,
                {'orders': 0, 'revenue': Decimal('0'), 'commission': Decimal('0')},
            )
            stats['orders'] += 1
            stats['revenue'] += amount
            stats['commission'] += order_commission

        net_payout = gross - commission

        restaurant_names = dict(
            Restaurant.objects.filter(id__in=restaurant_stats.keys()).values_list('id', 'name')
        )
        rows = []
        for restaurant_id, stats in sorted(
            restaurant_stats.items(), key=lambda x: x[1]['revenue'], reverse=True
        ):
            revenue = stats['revenue']
            row_commission = stats['commission']
            rows.append(
                {
                    'restaurant_id': restaurant_id,
                    'restaurant': restaurant_names.get(restaurant_id, 'Unknown'),
                    'orders': stats['orders'],
                    'revenue': str(revenue),
                    'commission': str(row_commission.quantize(Decimal('0.01'))),
                    'net_payout': str((revenue - row_commission).quantize(Decimal('0.01'))),
                    'payout': 'pending',
                }
            )

        avg_rate = (
            (commission / gross).quantize(Decimal('0.0001')) if gross else Decimal('0')
        )

        return Response(
            {
                'period': {'from': start.isoformat(), 'to': end.isoformat()},
                'summary': {
                    'gross_revenue': str(gross),
                    'commission': str(commission.quantize(Decimal('0.01'))),
                    'net_payout': str(net_payout.quantize(Decimal('0.01'))),
                    'order_count': order_count,
                    'commission_rate': str(avg_rate),
                },
                'rows': rows,
            }
        )
