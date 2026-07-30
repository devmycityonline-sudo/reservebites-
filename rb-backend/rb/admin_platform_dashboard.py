from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.db.models import Count, Sum
from django.db.models.functions import ExtractHour, TruncDate
from django.utils import timezone
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from rb.admin_platform_views import COMPLETED_STATUSES, _parse_date_range, _ui_order_status
from rb.admin_permissions import HasAdminPermission
from rb.admin_scope import orders_queryset_for_admin, restaurant_ids_for_admin
from rb.business_timezone import (
    BUSINESS_TZ,
    business_localdate,
    filter_on_business_date,
    filter_on_business_date_range,
)
from rb.models import Restaurant
from rb.order_models import Order, OrderItem
from rb.permissions import IsAdminOrAreaAdmin, IsSuperAdmin, get_restaurant_queryset_for_admin
from rb.platform_models import PlatformSettings
from rb.platform_serializers import PlatformSettingsSerializer
from rb.platform_utils import get_user_admin_permissions_payload

User = get_user_model()


class AdminDashboardView(APIView):
    permission_classes = [IsSuperAdmin]

    def get(self, request):
        # IST calendar day — not timezone.localdate() / created_at__date (UTC cutoff at 18:30 IST)
        today = business_localdate()
        thirty_days_ago = today - timedelta(days=29)

        kpis = {
            'total_restaurants': Restaurant.objects.filter(
                approval_status=Restaurant.ApprovalStatus.APPROVED,
            ).count(),
            'total_users': User.objects.filter(role=User.Role.CUSTOMER).count(),
            'orders_today': filter_on_business_date(Order.objects.all(), 'created_at', today).count(),
            'revenue_today': str(
                filter_on_business_date(
                    Order.objects.filter(status__in=COMPLETED_STATUSES),
                    'created_at',
                    today,
                ).aggregate(total=Sum('total_amount'))['total']
                or Decimal('0')
            ),
        }

        daily = (
            filter_on_business_date_range(
                Order.objects.filter(status__in=COMPLETED_STATUSES),
                'created_at',
                date_from=thirty_days_ago,
                date_to=today,
            )
            .annotate(day=TruncDate('created_at', tzinfo=BUSINESS_TZ))
            .values('day')
            .annotate(revenue=Sum('total_amount'))
            .order_by('day')
        )
        revenue_by_day = {row['day']: row['revenue'] for row in daily}
        revenue_trend = []
        cursor = thirty_days_ago
        while cursor <= today:
            revenue_trend.append({
                'date': cursor.isoformat(),
                'revenue': str(revenue_by_day.get(cursor, Decimal('0'))),
            })
            cursor += timedelta(days=1)

        top_restaurants = (
            Order.objects.filter(status__in=COMPLETED_STATUSES)
            .values('restaurant__name')
            .annotate(
                orders=Count('id'),
                revenue=Sum('total_amount'),
            )
            .order_by('-revenue')[:5]
        )
        top = [
            {
                'name': row['restaurant__name'],
                'orders': row['orders'],
                'revenue': str(row['revenue'] or Decimal('0')),
            }
            for row in top_restaurants
        ]

        recent = (
            Order.objects.select_related('restaurant', 'branch')
            .order_by('-created_at')[:10]
        )
        recent_orders = [
            {
                'order_number': o.order_number,
                'restaurant': o.restaurant.name,
                'amount': str(o.total_amount),
                'status': _ui_order_status(o.status),
            }
            for o in recent
        ]

        return Response({
            'kpis': kpis,
            'revenue_trend': revenue_trend,
            'top_restaurants': top,
            'recent_orders': recent_orders,
        })


class AdminAreaDashboardView(APIView):
    """Regional dashboard for area admins — scoped KPIs only."""

    permission_classes = [IsAdminOrAreaAdmin]

    def get(self, request):
        if request.user.role == User.Role.SUPER_ADMIN:
            return Response({'detail': 'Use /api/admin/dashboard/ for platform-wide metrics.'}, status=403)

        # IST calendar day — not timezone.localdate() / created_at__date (UTC cutoff at 18:30 IST)
        today = business_localdate()
        thirty_days_ago = today - timedelta(days=29)
        restaurants = get_restaurant_queryset_for_admin(request.user)
        restaurant_ids = restaurant_ids_for_admin(request.user)
        orders = orders_queryset_for_admin(request.user)

        kpis = {
            'restaurants_in_area': restaurants.filter(
                approval_status=Restaurant.ApprovalStatus.APPROVED,
            ).count(),
            'pending_applications': restaurants.filter(
                approval_status=Restaurant.ApprovalStatus.PENDING,
            ).count(),
            'orders_today': filter_on_business_date(orders, 'created_at', today).count(),
            'revenue_today': str(
                filter_on_business_date(
                    orders.filter(status__in=COMPLETED_STATUSES),
                    'created_at',
                    today,
                ).aggregate(total=Sum('total_amount'))['total']
                or Decimal('0')
            ),
        }

        daily = (
            filter_on_business_date_range(
                orders.filter(status__in=COMPLETED_STATUSES),
                'created_at',
                date_from=thirty_days_ago,
                date_to=today,
            )
            .annotate(day=TruncDate('created_at', tzinfo=BUSINESS_TZ))
            .values('day')
            .annotate(revenue=Sum('total_amount'))
            .order_by('day')
        )
        revenue_by_day = {row['day']: row['revenue'] for row in daily}
        revenue_trend = []
        cursor = thirty_days_ago
        while cursor <= today:
            revenue_trend.append({
                'date': cursor.isoformat(),
                'revenue': str(revenue_by_day.get(cursor, Decimal('0'))),
            })
            cursor += timedelta(days=1)

        top_restaurants = (
            orders.filter(status__in=COMPLETED_STATUSES)
            .values('restaurant__name')
            .annotate(orders=Count('id'), revenue=Sum('total_amount'))
            .order_by('-revenue')[:5]
        )
        top = [
            {
                'name': row['restaurant__name'],
                'orders': row['orders'],
                'revenue': str(row['revenue'] or Decimal('0')),
            }
            for row in top_restaurants
        ]

        recent = orders.select_related('restaurant', 'branch').order_by('-created_at')[:8]
        recent_orders = [
            {
                'id': o.id,
                'order_number': o.order_number,
                'restaurant': o.restaurant.name,
                'amount': str(o.total_amount),
                'status': _ui_order_status(o.status),
            }
            for o in recent
        ]

        return Response({
            'area_cities': list(
                getattr(getattr(request.user, 'area_admin_profile', None), 'cities', []) or []
            ),
            'kpis': kpis,
            'revenue_trend': revenue_trend,
            'top_restaurants': top,
            'recent_orders': recent_orders,
        })


class AdminAnalyticsView(APIView):
    permission_classes = [HasAdminPermission('analytics.view')]

    def get(self, request):
        from rb.business_timezone import BUSINESS_TZ, filter_on_business_date_range

        start, end = _parse_date_range(request)
        restaurant_ids = restaurant_ids_for_admin(request.user)
        completed_qs = filter_on_business_date_range(
            Order.objects.filter(
                restaurant_id__in=restaurant_ids,
                status__in=COMPLETED_STATUSES,
            ),
            'created_at',
            date_from=start,
            date_to=end,
        )

        city_counts = {}
        for order in completed_qs.select_related('restaurant', 'branch'):
            city = (order.branch.city if order.branch_id else '') or order.restaurant.city or 'Unknown'
            city_counts[city] = city_counts.get(city, 0) + 1
        city_wise_orders = [
            {'city': city, 'orders': count}
            for city, count in sorted(city_counts.items(), key=lambda x: -x[1])[:20]
        ]

        category_item_qs = filter_on_business_date_range(
            OrderItem.objects.filter(
                order__restaurant_id__in=restaurant_ids,
                order__status__in=COMPLETED_STATUSES,
                menu_item__isnull=False,
            ),
            'order__created_at',
            date_from=start,
            date_to=end,
        )
        category_counts = (
            category_item_qs.values('menu_item__category__name')
            .annotate(orders=Sum('quantity'))
            .order_by('-orders')[:15]
        )
        category_popularity = [
            {
                'category': row['menu_item__category__name'] or 'Uncategorized',
                'orders': int(row['orders'] or 0),
            }
            for row in category_counts
        ]

        user_base = filter_on_business_date_range(
            User.objects.filter(
                role=User.Role.CUSTOMER,
                orders__restaurant_id__in=restaurant_ids,
            ).distinct(),
            'created_at',
            date_from=start,
            date_to=end,
        )
        user_growth_qs = (
            user_base.annotate(day=TruncDate('created_at', tzinfo=BUSINESS_TZ))
            .values('day')
            .annotate(new_users=Count('id'))
            .order_by('day')
        )
        user_growth = [
            {'date': row['day'].isoformat(), 'new_users': row['new_users']}
            for row in user_growth_qs
            if row['day'] is not None
        ]

        peak_qs = (
            completed_qs.annotate(hour=ExtractHour('created_at', tzinfo=BUSINESS_TZ))
            .values('hour')
            .annotate(orders=Count('id'))
            .order_by('hour')
        )
        peak_map = {int(row['hour']): row['orders'] for row in peak_qs}
        peak_hours = [
            {'hour': h, 'orders': peak_map.get(h, 0)}
            for h in range(24)
        ]

        return Response({
            'city_wise_orders': city_wise_orders,
            'category_popularity': category_popularity,
            'user_growth': user_growth,
            'peak_hours': peak_hours,
        })


class AdminSettingsView(APIView):
    permission_classes = [IsSuperAdmin]

    def get(self, request):
        settings = PlatformSettings.get_solo()
        return Response(PlatformSettingsSerializer(settings).data)

    def patch(self, request):
        settings = PlatformSettings.get_solo()
        serializer = PlatformSettingsSerializer(settings, data=request.data, partial=True)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        serializer.save()
        return Response(serializer.data)


class AdminPermissionsMeView(APIView):
    """Return current admin user's permission codenames."""

    def get(self, request):
        if request.user.role not in (User.Role.SUPER_ADMIN, User.Role.AREA_ADMIN):
            return Response({'detail': 'Forbidden.'}, status=status.HTTP_403_FORBIDDEN)
        return Response(get_user_admin_permissions_payload(request.user))


ADMIN_ROLE_LABELS = {
    User.Role.SUPER_ADMIN: 'Super Admin',
    User.Role.AREA_ADMIN: 'Area Admin',
}

ADMIN_AUTH_PROVIDER_LABELS = {
    User.AuthProvider.EMAIL_OTP: 'Email OTP',
    User.AuthProvider.GOOGLE: 'Google',
    User.AuthProvider.USERNAME_PASSWORD: 'Username & Password',
}


def serialize_admin_profile(user):
    payload = {
        'id': user.id,
        'full_name': user.full_name,
        'email': user.email or '',
        'phone': user.phone or '',
        'username': user.username,
        'role': user.role,
        'role_label': ADMIN_ROLE_LABELS.get(user.role, user.role),
        'auth_provider': user.auth_provider,
        'auth_provider_label': ADMIN_AUTH_PROVIDER_LABELS.get(
            user.auth_provider,
            user.auth_provider,
        ),
        'created_at': user.created_at.isoformat() if user.created_at else None,
        'is_active': user.is_active,
    }
    payload.update(get_user_admin_permissions_payload(user))

    profile = getattr(user, 'area_admin_profile', None)
    if profile is not None:
        payload['area_coverage'] = {
            'states': profile.states or [],
            'cities': profile.cities or [],
            'areas': profile.areas or [],
        }

    return payload


class AdminProfileMeView(APIView):
    """Current super/area admin profile."""

    def get(self, request):
        if request.user.role not in (User.Role.SUPER_ADMIN, User.Role.AREA_ADMIN):
            return Response({'detail': 'Forbidden.'}, status=status.HTTP_403_FORBIDDEN)
        return Response(serialize_admin_profile(request.user))

    def patch(self, request):
        if request.user.role not in (User.Role.SUPER_ADMIN, User.Role.AREA_ADMIN):
            return Response({'detail': 'Forbidden.'}, status=status.HTTP_403_FORBIDDEN)

        user = request.user
        updates = {}

        if 'full_name' in request.data:
            full_name = str(request.data['full_name']).strip()
            if not full_name:
                return Response(
                    {'full_name': ['This field may not be blank.']},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            updates['full_name'] = full_name

        if 'phone' in request.data:
            phone = str(request.data['phone']).strip()
            updates['phone'] = phone or None

        if not updates:
            return Response(
                {'detail': 'No valid fields to update.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        for field, value in updates.items():
            setattr(user, field, value)
        user.save(update_fields=list(updates.keys()))
        return Response(serialize_admin_profile(user))
