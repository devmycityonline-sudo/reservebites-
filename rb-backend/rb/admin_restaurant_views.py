from decimal import Decimal

from django.contrib.auth import get_user_model
from django.db.models import Count, Q, Sum
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from rb.email_service import send_branded_email
from rb.admin_restaurant_create import AdminRestaurantCreateSerializer
from rb.business_timezone import business_localdate, filter_on_business_date, q_on_business_date
from rb.models import Branch, Restaurant, RestaurantDraft, RestaurantStaff
from rb.order_models import Order
from rb.owner_views import restaurant_cover_url
from rb.area_admin_utils import get_area_admin_for_restaurant
from rb.permissions import IsAdminOrAreaAdmin, get_draft_queryset_for_admin, get_restaurant_queryset_for_admin

User = get_user_model()


class IsSuperAdmin(IsAuthenticated):
    def has_permission(self, request, view):
        return (
            super().has_permission(request, view)
            and request.user.role == User.Role.SUPER_ADMIN
        )


def _resolve_area_admin(restaurant):
    if restaurant.assigned_area_admin_id:
        aa = restaurant.assigned_area_admin
        return {
            'id': aa.id,
            'email': aa.user.email,
            'full_name': aa.user.full_name,
        }
    match = get_area_admin_for_restaurant(restaurant)
    if match:
        return {
            'id': match.id,
            'email': match.user.email,
            'full_name': match.user.full_name,
        }
    return None

class AdminPendingRestaurantsView(APIView):
    permission_classes = [IsAdminOrAreaAdmin]

    def get(self, request):
        restaurants = (
            get_restaurant_queryset_for_admin(request.user)
            .filter(approval_status=Restaurant.ApprovalStatus.PENDING)
            .select_related('owner', 'assigned_area_admin', 'assigned_area_admin__user')
            .order_by('-submitted_at', '-created_at')
        )
        data = [
            {
                'id': restaurant.id,
                'name': restaurant.name,
                'owner_name': restaurant.owner.full_name,
                'owner_email': restaurant.owner.email,
                'submitted_at': restaurant.submitted_at,
                'fssai_number': restaurant.fssai_number,
                'phone': restaurant.owner.phone or '',
                'cover_image_url': restaurant_cover_url(request, restaurant),
                'city': restaurant.city,
                'state': restaurant.state,
                'assigned_area_admin': _resolve_area_admin(restaurant),
            }
            for restaurant in restaurants
        ]
        return Response(data)


class AdminIncompleteDraftsView(APIView):
    permission_classes = [IsAdminOrAreaAdmin]

    def get(self, request):
        drafts = (
            get_draft_queryset_for_admin(request.user)
            .select_related('owner')
            .defer('data')
            .order_by('-updated_at')
        )
        result = []
        for d in drafts:
            result.append({
                'id': d.id,
                'owner_name': d.owner.full_name,
                'owner_email': d.owner.email,
                'owner_phone': getattr(d.owner, 'phone', '') or '',
                'restaurant_name': d.restaurant_name or 'Untitled',
                'current_step': d.current_step,
                'total_steps': 3,
                'progress_percent': round((d.current_step / 3) * 100),
                'started_at': d.created_at.isoformat(),
                'last_updated': d.updated_at.isoformat(),
            })
        return Response({'success': True, 'data': result, 'message': ''})


class AdminIncompleteDraftDetailView(APIView):
    permission_classes = [IsAdminOrAreaAdmin]

    def get(self, request, pk):
        d = (
            get_draft_queryset_for_admin(request.user)
            .select_related('owner')
            .filter(pk=pk)
            .first()
        )
        if d is None:
            return Response({'detail': 'Draft not found.'}, status=status.HTTP_404_NOT_FOUND)

        return Response({
            'id': d.id,
            'owner_name': d.owner.full_name,
            'owner_email': d.owner.email,
            'owner_phone': getattr(d.owner, 'phone', '') or '',
            'restaurant_name': d.restaurant_name or 'Untitled',
            'current_step': d.current_step,
            'total_steps': 3,
            'progress_percent': round((d.current_step / 3) * 100),
            'started_at': d.created_at.isoformat(),
            'last_updated': d.updated_at.isoformat(),
            'data': d.data,
        })


class AdminApproveRestaurantView(APIView):
    permission_classes = [IsAdminOrAreaAdmin]

    def post(self, request, pk):
        restaurant = (
            get_restaurant_queryset_for_admin(request.user)
            .filter(pk=pk, approval_status=Restaurant.ApprovalStatus.PENDING)
            .select_related('owner')
            .first()
        )
        if not restaurant:
            return Response({'detail': 'Restaurant not found.'}, status=status.HTTP_404_NOT_FOUND)

        from rb.branch_coords import branches_missing_coordinates

        missing = branches_missing_coordinates(restaurant)
        if missing:
            return Response(
                {
                    'detail': (
                        'Cannot approve until every customer-facing branch has map coordinates. '
                        'Ask the owner to drop a pin on each branch, or geocode existing addresses.'
                    ),
                    'branches_missing_coordinates': missing,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        restaurant.approval_status = Restaurant.ApprovalStatus.APPROVED
        restaurant.is_active = True
        restaurant.approved_at = timezone.now()
        restaurant.approved_by = request.user
        restaurant.rejection_reason = None
        restaurant.save(
            update_fields=[
                'approval_status',
                'is_active',
                'approved_at',
                'approved_by',
                'rejection_reason',
            ]
        )
        restaurant.branches.update(is_active=True)

        from rb.premium_listing_services import activate_premium_listing_on_approval

        premium_activated = activate_premium_listing_on_approval(restaurant)

        from rb.models import Notification
        Notification.objects.create(
            user=restaurant.owner,
            type=Notification.NotificationType.APPLICATION_APPROVED,
            title='Your application was approved!',
            message=f'{restaurant.name} is now live on ReserveBites.',
            redirect_url='/restaurant/application',
        )

        owner_email = restaurant.owner.email
        if owner_email:
            try:
                from django.conf import settings

                login_url = f'{settings.FRONTEND_URL.rstrip("/")}/restaurant/login'
                send_branded_email(
                    subject=f'Your restaurant {restaurant.name} has been approved',
                    template_name='restaurant_approved',
                    context={
                        'recipient_name': restaurant.owner.full_name,
                        'restaurant_name': restaurant.name,
                        'login_url': login_url,
                    },
                    recipient_list=[owner_email],
                )
            except Exception:
                pass

        payload = {'status': 'approved'}
        if premium_activated:
            payload['premium_listing_activated'] = True
        return Response(payload)


class AdminRejectRestaurantView(APIView):
    permission_classes = [IsAdminOrAreaAdmin]

    def post(self, request, pk):
        reason = (request.data.get('reason') or '').strip()
        if not reason:
            return Response({'reason': 'Rejection reason is required.'}, status=status.HTTP_400_BAD_REQUEST)

        restaurant = (
            get_restaurant_queryset_for_admin(request.user)
            .filter(pk=pk, approval_status=Restaurant.ApprovalStatus.PENDING)
            .select_related('owner')
            .first()
        )
        if not restaurant:
            return Response({'detail': 'Restaurant not found.'}, status=status.HTTP_404_NOT_FOUND)

        restaurant.approval_status = Restaurant.ApprovalStatus.REJECTED
        restaurant.is_active = False
        restaurant.rejection_reason = reason
        restaurant.save(update_fields=['approval_status', 'is_active', 'rejection_reason'])
        restaurant.branches.update(is_active=False)

        from rb.models import Notification
        Notification.objects.create(
            user=restaurant.owner,
            type=Notification.NotificationType.APPLICATION_REJECTED,
            title='Application not approved',
            message=f'Reason: {reason}',
            redirect_url='/restaurant/application',
        )

        owner_email = restaurant.owner.email
        if owner_email:
            try:
                from django.conf import settings

                send_branded_email(
                    subject=f'Update on your ReserveBites application — {restaurant.name}',
                    template_name='restaurant_rejected',
                    context={
                        'recipient_name': restaurant.owner.full_name,
                        'restaurant_name': restaurant.name,
                        'rejection_reason': reason,
                        'support_email': settings.DEFAULT_FROM_EMAIL,
                    },
                    recipient_list=[owner_email],
                )
            except Exception:
                pass

        return Response({'status': 'rejected'})


class AdminApplicationDetailView(APIView):
    permission_classes = [IsAdminOrAreaAdmin]

    def get(self, request, pk):
        restaurant = (
            get_restaurant_queryset_for_admin(request.user)
            .filter(pk=pk)
            .prefetch_related('branches')
            .first()
        )
        if not restaurant:
            return Response({'detail': 'Restaurant not found.'}, status=status.HTTP_404_NOT_FOUND)

        from rb.owner_views import build_owner_registration_detail
        return Response(build_owner_registration_detail(restaurant, request))


def _ui_status(restaurant):
    if restaurant.approval_status == Restaurant.ApprovalStatus.PENDING:
        return 'pending'
    if restaurant.approval_status == Restaurant.ApprovalStatus.REJECTED:
        return 'rejected'
    if not restaurant.is_active:
        return 'suspended'
    return 'active'


def _owner_display_name(user):
    name = (user.full_name or '').strip()
    if name:
        return name
    email = (user.email or '').strip()
    if email:
        return email
    return (user.username or '').strip()


def _restaurant_list_queryset(user):
    # IST calendar day — not timezone.localdate() / created_at__date (UTC cutoff at 18:30 IST)
    today = business_localdate()
    terminal = [Order.Status.CANCELLED, Order.Status.REJECTED]
    today_orders = q_on_business_date('orders__created_at', today) & ~Q(orders__status__in=terminal)
    return (
        get_restaurant_queryset_for_admin(user)
        .select_related('owner', 'assigned_area_admin', 'assigned_area_admin__user')
        .annotate(
            branch_count=Count('branches', distinct=True),
            orders_today=Count('orders', filter=today_orders, distinct=True),
            revenue_today=Sum('orders__total_amount', filter=today_orders),
        )
    )


def _serialize_restaurant_list_item(request, restaurant):
    revenue = restaurant.revenue_today or Decimal('0')
    return {
        'id': restaurant.id,
        'name': restaurant.name,
        'owner_name': _owner_display_name(restaurant.owner),
        'owner_email': restaurant.owner.email,
        'city': restaurant.city or '',
        'status': _ui_status(restaurant),
        'approval_status': restaurant.approval_status,
        'is_active': restaurant.is_active,
        'branch_count': restaurant.branch_count,
        'orders_today': restaurant.orders_today,
        'revenue_today': str(revenue),
        'cover_image_url': restaurant_cover_url(request, restaurant),
        'submitted_at': restaurant.submitted_at,
        'approved_at': restaurant.approved_at,
        'created_at': restaurant.created_at,
        'assigned_area_admin': _resolve_area_admin(restaurant),
    }


class AdminRestaurantListView(APIView):
    permission_classes = [IsAdminOrAreaAdmin]

    def get(self, request):
        qs = _restaurant_list_queryset(request.user)

        search = (request.query_params.get('search') or '').strip()
        if search:
            qs = qs.filter(
                Q(name__icontains=search)
                | Q(owner__full_name__icontains=search)
                | Q(owner__email__icontains=search)
            )

        status_filter = (request.query_params.get('status') or 'all').strip().lower()
        if status_filter == 'active':
            qs = qs.filter(
                approval_status=Restaurant.ApprovalStatus.APPROVED,
                is_active=True,
            )
        elif status_filter == 'pending':
            qs = qs.filter(approval_status=Restaurant.ApprovalStatus.PENDING)
        elif status_filter == 'suspended':
            qs = qs.filter(
                approval_status=Restaurant.ApprovalStatus.APPROVED,
                is_active=False,
            )
        elif status_filter == 'rejected':
            qs = qs.filter(approval_status=Restaurant.ApprovalStatus.REJECTED)

        city = (request.query_params.get('city') or '').strip()
        if city and city.lower() != 'all':
            qs = qs.filter(city__iexact=city)

        sort = (request.query_params.get('sort') or 'name').strip().lower()
        if sort == 'orders':
            qs = qs.order_by('-orders_today', 'name')
        elif sort == 'revenue':
            qs = qs.order_by('-revenue_today', 'name')
        else:
            qs = qs.order_by('name')

        data = [_serialize_restaurant_list_item(request, r) for r in qs]
        cities = sorted(
            {
                c
                for c in get_restaurant_queryset_for_admin(request.user)
                .exclude(city='')
                .values_list('city', flat=True)
                .distinct()
            }
        )
        return Response({'results': data, 'cities': cities})


class AdminRestaurantManageDetailView(APIView):
    permission_classes = [IsAdminOrAreaAdmin]

    def get(self, request, pk):
        # IST calendar day — not timezone.localdate() / created_at__date (UTC cutoff at 18:30 IST)
        today = business_localdate()
        terminal = [Order.Status.CANCELLED, Order.Status.REJECTED]

        restaurant = (
            _restaurant_list_queryset(request.user)
            .filter(pk=pk)
            .prefetch_related('branches')
            .first()
        )
        if not restaurant:
            return Response({'detail': 'Restaurant not found.'}, status=status.HTTP_404_NOT_FOUND)

        branches = [
            {
                'id': branch.id,
                'branch_code': branch.branch_code,
                'name': branch.name,
                'address': branch.address or branch.address_line1,
                'city': branch.city,
                'phone': branch.phone,
                'is_active': branch.is_active,
                'is_primary': branch.is_primary,
                'orders_today': filter_on_business_date(
                    branch.orders.all(),
                    'created_at',
                    today,
                ).exclude(status__in=terminal).count(),
            }
            for branch in restaurant.branches.all().order_by('-is_primary', 'name')
        ]

        recent_orders = (
            Order.objects.filter(restaurant=restaurant)
            .order_by('-created_at')[:10]
            .values('id', 'order_number', 'service_type', 'status', 'total_amount', 'created_at')
        )

        staff = (
            RestaurantStaff.objects.filter(restaurant=restaurant, is_active=True)
            .select_related('user', 'branch')
            .order_by('joined_at')[:20]
        )
        staff_rows = [
            {
                'id': row.id,
                'full_name': row.user.full_name,
                'email': row.user.email,
                'role': row.role,
                'branch_name': row.branch.name if row.branch else None,
            }
            for row in staff
        ]

        menu_preview = []
        try:
            from menu.models import MenuItem

            branch_ids = restaurant.branches.values_list('id', flat=True)
            menu_preview = list(
                MenuItem.objects.filter(
                    branch_id__in=branch_ids,
                    is_available=True,
                    is_active=True,
                )
                .order_by('name')
                .values_list('name', flat=True)[:12]
            )
        except Exception:
            pass

        payload = _serialize_restaurant_list_item(request, restaurant)
        payload.update(
            {
                'description': restaurant.description,
                'phone': restaurant.owner.phone or '',
                'fssai_number': restaurant.fssai_number,
                'service_types': restaurant.service_types,
                'cuisine_types': restaurant.cuisine_types,
                'rejection_reason': restaurant.rejection_reason,
                'branches': branches,
                'recent_orders': [
                    {
                        'id': row['id'],
                        'order_number': row['order_number'],
                        'service_type': row['service_type'],
                        'status': row['status'],
                        'total_amount': str(row['total_amount']),
                        'created_at': row['created_at'],
                    }
                    for row in recent_orders
                ],
                'staff': staff_rows,
                'staff_count': len(staff_rows),
                'menu_preview': menu_preview,
                'orders_today': restaurant.orders_today,
                'revenue_today': str(restaurant.revenue_today or Decimal('0')),
            }
        )
        return Response(payload)


class AdminSuspendRestaurantView(APIView):
    permission_classes = [IsAdminOrAreaAdmin]

    def post(self, request, pk):
        restaurant = (
            get_restaurant_queryset_for_admin(request.user)
            .filter(pk=pk, approval_status=Restaurant.ApprovalStatus.APPROVED)
            .first()
        )
        if not restaurant:
            return Response({'detail': 'Restaurant not found.'}, status=status.HTTP_404_NOT_FOUND)

        if not restaurant.is_active:
            return Response({'status': 'already_suspended'})

        restaurant.is_active = False
        restaurant.save(update_fields=['is_active'])
        restaurant.branches.update(is_active=False)
        return Response({'status': 'suspended'})


class AdminActivateRestaurantView(APIView):
    permission_classes = [IsAdminOrAreaAdmin]

    def post(self, request, pk):
        restaurant = (
            get_restaurant_queryset_for_admin(request.user)
            .filter(pk=pk, approval_status=Restaurant.ApprovalStatus.APPROVED)
            .first()
        )
        if not restaurant:
            return Response({'detail': 'Restaurant not found.'}, status=status.HTTP_404_NOT_FOUND)

        if restaurant.is_active:
            return Response({'status': 'already_active'})

        restaurant.is_active = True
        restaurant.save(update_fields=['is_active'])
        restaurant.branches.update(is_active=True)
        return Response({'status': 'activated'})


class AdminBranchListView(APIView):
    permission_classes = [IsAdminOrAreaAdmin]

    def get(self, request):
        # IST calendar day — not timezone.localdate() / created_at__date (UTC cutoff at 18:30 IST)
        today = business_localdate()
        terminal = [Order.Status.CANCELLED, Order.Status.REJECTED]

        restaurant_ids = get_restaurant_queryset_for_admin(request.user).values_list('id', flat=True)
        branches = (
            Branch.objects.filter(restaurant_id__in=restaurant_ids)
            .select_related('restaurant', 'restaurant__owner')
            .annotate(
                orders_today=Count(
                    'orders',
                    filter=q_on_business_date('orders__created_at', today)
                    & ~Q(orders__status__in=terminal),
                    distinct=True,
                ),
            )
            .order_by('-orders_today', 'restaurant__name', 'name')
        )

        search = (request.query_params.get('search') or '').strip()
        if search:
            branches = branches.filter(
                Q(name__icontains=search)
                | Q(restaurant__name__icontains=search)
                | Q(city__icontains=search)
                | Q(address__icontains=search)
            )

        city = (request.query_params.get('city') or '').strip()
        if city and city.lower() != 'all':
            branches = branches.filter(city__iexact=city)

        status_filter = (request.query_params.get('status') or 'all').strip().lower()
        if status_filter == 'active':
            branches = branches.filter(is_active=True)
        elif status_filter == 'inactive':
            branches = branches.filter(is_active=False)

        data = [
            {
                'id': branch.id,
                'branch_code': branch.branch_code,
                'name': branch.name,
                'restaurant_id': branch.restaurant_id,
                'restaurant_name': branch.restaurant.name,
                'owner_name': _owner_display_name(branch.restaurant.owner),
                'address': branch.address or branch.address_line1,
                'city': branch.city or branch.restaurant.city,
                'phone': branch.phone,
                'is_active': branch.is_active,
                'is_primary': branch.is_primary,
                'orders_today': branch.orders_today,
                'status': 'active' if branch.is_active else 'inactive',
            }
            for branch in branches
        ]
        cities = sorted(
            {
                c
                for c in Branch.objects.filter(restaurant_id__in=restaurant_ids)
                .exclude(city='')
                .values_list('city', flat=True)
                .distinct()
            }
        )
        return Response({'results': data, 'cities': cities})


class AdminRestaurantCreateView(APIView):
    """POST /api/admin/restaurants/create/ — super-admin full partner onboarding."""

    permission_classes = [IsSuperAdmin]

    def post(self, request):
        serializer = AdminRestaurantCreateSerializer(
            data=request.data,
            context={'request': request},
        )
        serializer.is_valid(raise_exception=True)
        result = serializer.save()
        return Response(result, status=status.HTTP_201_CREATED)
