from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.db.models import Count, Q, Sum
from django.utils import timezone
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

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
    return list(get_restaurant_queryset_for_admin(user).values_list('id', flat=True))


def _users_queryset_for_admin(user):
    if user.role == User.Role.SUPER_ADMIN:
        return User.objects.all().order_by('-created_at')

    restaurant_ids = _restaurant_ids_for_admin(user)
    if not restaurant_ids:
        return User.objects.none()

    owner_ids = Restaurant.objects.filter(id__in=restaurant_ids).values_list('owner_id', flat=True)
    staff_ids = RestaurantStaff.objects.filter(restaurant_id__in=restaurant_ids).values_list(
        'user_id', flat=True
    )
    customer_ids = (
        Order.objects.filter(restaurant_id__in=restaurant_ids)
        .values_list('user_id', flat=True)
        .distinct()
    )
    delivery_agent_ids = (
        Order.objects.filter(
            restaurant_id__in=restaurant_ids,
            delivery_agent_id__isnull=False,
        )
        .values_list('delivery_agent_id', flat=True)
        .distinct()
    )
    return (
        User.objects.filter(
            Q(id__in=owner_ids)
            | Q(id__in=staff_ids)
            | Q(id__in=customer_ids)
            | Q(id__in=delivery_agent_ids)
        )
        .distinct()
        .order_by('-created_at')
    )


def _orders_queryset_for_admin(user):
    restaurant_ids = _restaurant_ids_for_admin(user)
    return (
        Order.objects.filter(restaurant_id__in=restaurant_ids)
        .select_related('restaurant', 'branch', 'user', 'delivery_agent')
        .order_by('-created_at')
    )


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


def _orders_for_user_in_admin_scope(admin_user, target_user):
    if admin_user.role == User.Role.SUPER_ADMIN:
        return Order.objects.filter(user=target_user)
    restaurant_ids = _restaurant_ids_for_admin(admin_user)
    return Order.objects.filter(user=target_user, restaurant_id__in=restaurant_ids)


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
    days = request.query_params.get('days')
    if days:
        try:
            days_int = int(days)
            end = timezone.localdate()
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

    end = timezone.localdate()
    start = end - timedelta(days=29)
    return start, end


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

        page_qs, page, page_size, total = _paginate(request, qs)

        results = [
            _serialize_admin_user(user, total_orders=user.total_orders)
            for user in page_qs
        ]
        return Response(
            {
                'results': results,
                'page': page,
                'page_size': page_size,
                'total': total,
                'total_pages': max(1, (total + page_size - 1) // page_size),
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
    permission_classes = [HasAdminPermission('users.manage')]

    def patch(self, request, pk):
        user = User.objects.filter(pk=pk).first()
        if not user:
            return Response({'detail': 'User not found.'}, status=status.HTTP_404_NOT_FOUND)

        if user.role == User.Role.SUPER_ADMIN and user.id != request.user.id:
            return Response(
                {'detail': 'Cannot modify another super admin.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        update_fields = []
        if 'is_active' in request.data:
            user.is_active = bool(request.data['is_active'])
            update_fields.append('is_active')

        role = request.data.get('role')
        if role:
            valid_roles = {c[0] for c in User.Role.choices}
            if role not in valid_roles:
                return Response({'role': 'Invalid role.'}, status=status.HTTP_400_BAD_REQUEST)
            user.role = role
            update_fields.append('role')

        if update_fields:
            user.save(update_fields=update_fields)

        return Response({'status': 'updated', 'id': user.id})


class AdminOrderListView(APIView):
    permission_classes = [IsAdminOrAreaAdmin]

    def get(self, request):
        qs = _orders_queryset_for_admin(request.user)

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

                day = datetime.strptime(date_str, '%Y-%m-%d').date()
                qs = qs.filter(created_at__date=day)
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
            qs = qs.filter(
                Q(branch__city__iexact=city) | Q(restaurant__city__iexact=city)
            )

        page_qs, page, page_size, total = _paginate(request, qs)

        results = [
            {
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
                'created_at': order.created_at,
            }
            for order in page_qs
        ]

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

        completed_filter = Q(
            restaurant_id__in=restaurant_ids,
            status__in=COMPLETED_STATUSES,
            created_at__date__gte=start,
            created_at__date__lte=end,
        )

        completed_orders = Order.objects.filter(completed_filter).only(
            'total_amount', 'service_type', 'restaurant_id'
        )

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
