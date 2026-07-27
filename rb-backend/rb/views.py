from django.contrib.auth import get_user_model
from django.shortcuts import get_object_or_404
import logging

from django_ratelimit.core import is_ratelimited
from rest_framework import generics, status
from rest_framework.exceptions import AuthenticationFailed, PermissionDenied, ValidationError
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

from rb.api_base import PublicAuthAPIView
from rb.auth_constants import require_portal_user_for_login
from rb.auth_utils import (
    _format_branch_address,
    authenticate_staff_for_login,
    build_auth_user_response,
    build_staff_login_payload,
    StaffLoginError,
    user_can_access_restaurant,
)
from rb.models import AreaAdmin, Branch, CustomerAddress, CustomerProfile, Notification, Permission, Restaurant, RestaurantDraft, Role
from rb.permissions import IsSuperAdmin
from rb.serializers import (
    BranchSerializer,
    CustomerAddressSerializer,
    CustomerVehicleSerializer,
    CustomerRegisterSerializer,
    GoogleAuthSerializer,
    OwnerVerifyOTPSerializer,
    AdminSendOTPSerializer,
    AdminVerifyOTPSerializer,
    PermissionSerializer,
    ProfileSerializer,
    ProfileUpdateSerializer,
    RoleSerializer,
    SendOTPSerializer,
    StaffLoginSerializer,
    VerifyOTPSerializer,
    NotificationSerializer,
)
from rb.utils import error_response, success_list_response, success_response

User = get_user_model()
logger = logging.getLogger(__name__)

STAFF_LOGIN_RATE_MESSAGE = 'Too many login attempts. Please wait 10 minutes.'
STAFF_LOGIN_UNEXPECTED_MESSAGE = 'Something went wrong. Please try again.'


class CustomerRegisterView(PublicAuthAPIView):
    def post(self, request):
        serializer = CustomerRegisterSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        user = serializer.save()
        return Response({
            'id': user.id,
            'username': user.username,
            'email': user.email,
            'full_name': user.full_name,
            'phone': user.phone,
            'role': user.role,
            'is_new_user': True,
        }, status=status.HTTP_201_CREATED)




class SendOTPView(PublicAuthAPIView):
    def post(self, request):
        email = (request.data.get('email') or '').strip()
        if not email:
            return Response({'detail': 'Email is required.'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            require_portal_user_for_login(email, User.Role.CUSTOMER)
        except ValidationError as exc:
            return Response(exc.detail, status=status.HTTP_400_BAD_REQUEST)
        serializer = SendOTPSerializer(
            data=request.data,
            context={
                'portal_role': User.Role.CUSTOMER,
                'require_existing_user': True,
            },
        )
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        try:
            result = serializer.save()
        except ValidationError as exc:
            return Response(exc.detail, status=status.HTTP_400_BAD_REQUEST)
        payload = {'detail': 'OTP sent to email'}
        if isinstance(result, dict) and result.get('detail'):
            payload['detail'] = result['detail']
        return Response(payload)


class VerifyOTPView(PublicAuthAPIView):
    def post(self, request):
        serializer = VerifyOTPSerializer(
            data=request.data,
            context={
                'portal_role': User.Role.CUSTOMER,
                'require_existing_user': True,
            },
        )
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        try:
            return Response(serializer.save())
        except ValidationError as exc:
            return Response(exc.detail, status=status.HTTP_400_BAD_REQUEST)
        except PermissionDenied as exc:
            return error_response(exc.detail, status.HTTP_403_FORBIDDEN)


class GoogleAuthView(PublicAuthAPIView):
    def post(self, request):
        serializer = GoogleAuthSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        try:
            return Response(serializer.save())
        except ValidationError as exc:
            return Response(exc.detail, status=status.HTTP_400_BAD_REQUEST)
        except PermissionDenied as exc:
            return error_response(exc.detail, status.HTTP_403_FORBIDDEN)


class StaffLoginView(PublicAuthAPIView):
    allowed_roles: list[str] = []

    def post(self, request):
        serializer = StaffLoginSerializer(
            data=request.data,
            context={'allowed_roles': self.allowed_roles},
        )
        try:
            serializer.is_valid(raise_exception=True)
            return Response(serializer.save())
        except AuthenticationFailed:
            return Response(
                {'detail': 'Invalid username or password.'},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        except PermissionDenied as exc:
            return error_response(exc.detail, status.HTTP_403_FORBIDDEN)


class StaffLoginInfoView(PublicAuthAPIView):
    """GET /api/auth/staff-login-info/<restaurant_slug>/<branch_code>/"""

    def get(self, request, restaurant_slug, branch_code):
        branch = (
            Branch.objects.select_related('restaurant')
            .filter(
                branch_code=branch_code,
                restaurant__slug=restaurant_slug,
                restaurant__is_active=True,
                restaurant__approval_status=Restaurant.ApprovalStatus.APPROVED,
                is_active=True,
            )
            .first()
        )
        if branch is None:
            return error_response('Restaurant or branch not found.', status.HTTP_404_NOT_FOUND)

        restaurant = branch.restaurant
        return success_response(
            {
                'restaurant_id': restaurant.id,
                'restaurant_name': restaurant.name,
                'restaurant_slug': restaurant.slug,
                'restaurant_logo': restaurant.logo,
                'restaurant_cover_color': None,
                'branch_id': branch.id,
                'branch_name': branch.name,
                'branch_code': branch.branch_code,
                'branch_address': _format_branch_address(branch) or '',
                'branch_city': branch.city or '',
            }
        )


class StaffPortalLoginView(PublicAuthAPIView):
    """POST /api/auth/login/staff/ — username + password for restaurant/kitchen staff only."""

    def post(self, request):
        username = request.data.get('username')
        password = request.data.get('password')
        if not username or not password:
            return Response(
                {'detail': 'Provide username and password.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if is_ratelimited(
            request,
            group='staff_login',
            key='ip',
            rate='5/10m',
            method='POST',
            increment=True,
        ):
            return error_response(STAFF_LOGIN_RATE_MESSAGE, status.HTTP_429_TOO_MANY_REQUESTS)

        try:
            restaurant_slug = request.data.get('restaurant_slug')
            branch_code = request.data.get('branch_code')
            user, staff, login_branch = authenticate_staff_for_login(
                username,
                password,
                restaurant_slug=restaurant_slug,
                branch_code=branch_code,
            )
            payload = build_staff_login_payload(user, staff, login_branch)
            return success_response(payload)
        except StaffLoginError as exc:
            return error_response(exc.message, exc.status_code)
        except Exception:
            logger.exception('Staff login failed unexpectedly')
            return error_response(STAFF_LOGIN_UNEXPECTED_MESSAGE, status.HTTP_500_INTERNAL_SERVER_ERROR)


class RestaurantLoginView(PublicAuthAPIView):
    """POST /api/auth/login/restaurant/ — email + OTP for restaurant owners only."""

    def post(self, request):
        email = request.data.get('email')
        otp = request.data.get('otp')
        if not email or not otp:
            return Response(
                {'detail': 'Provide email and OTP.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = OwnerVerifyOTPSerializer(
            data={'email': email, 'otp': otp},
            context={
                'enforce_approval_for_login': True,
                'portal_role': User.Role.RESTAURANT_OWNER,
            },
        )
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        try:
            return Response(serializer.save())
        except PermissionDenied as exc:
            return error_response(exc.detail, status.HTTP_403_FORBIDDEN)
        except ValidationError as exc:
            return error_response(exc.detail, status.HTTP_400_BAD_REQUEST)


class DeliveryLoginView(StaffLoginView):
    allowed_roles = [User.Role.DELIVERY_AGENT]


class AdminLoginView(PublicAuthAPIView):
    """POST /api/auth/login/admin/ — email + OTP for super/area admins only."""

    def post(self, request):
        email = request.data.get('email')
        otp = request.data.get('otp')
        if not email or not otp:
            return Response(
                {'detail': 'Provide admin email and OTP.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = AdminVerifyOTPSerializer(data={'email': email, 'otp': otp})
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        try:
            return Response(serializer.save())
        except PermissionDenied as exc:
            return error_response(exc.detail, status.HTTP_403_FORBIDDEN)


class AdminSendOTPView(PublicAuthAPIView):
    def post(self, request):
        serializer = AdminSendOTPSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        try:
            serializer.save()
        except ValidationError as exc:
            return Response(exc.detail, status=status.HTTP_400_BAD_REQUEST)
        return Response({'message': 'OTP sent'})


class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        refresh_token = request.data.get('refresh')
        if not refresh_token:
            return Response(
                {'detail': 'Refresh token is required.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            token = RefreshToken(refresh_token)
            if request.data.get('release_pos_slot') and request.data.get('branch_id'):
                from rb.saas_device_entitlements import release_device_session

                session_id = (request.data.get('session_id') or '').strip() or str(token['jti'])
                release_device_session(
                    int(request.data['branch_id']),
                    'pos',
                    session_id,
                )
            token.blacklist()
        except Exception:
            return Response(
                {'detail': 'Invalid or expired refresh token.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response({'detail': 'Successfully logged out.'})


class MeView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response({'user': build_auth_user_response(request.user)})


def _get_or_create_customer_profile(user):
    profile, _ = CustomerProfile.objects.get_or_create(user=user)
    return profile


def _profile_response(request):
    profile = _get_or_create_customer_profile(request.user)
    addresses = CustomerAddress.objects.filter(user=request.user)
    return ProfileSerializer(
        {
            'user': request.user,
            'profile': profile,
            'addresses': addresses,
        },
        context={'request': request},
    ).data


class ProfileView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(_profile_response(request))

    def patch(self, request):
        serializer = ProfileUpdateSerializer(
            data=request.data,
            partial=True,
        )
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        serializer.save(user=request.user)
        return Response(_profile_response(request))


class ProfilePhotoView(APIView):
    """POST /api/profile/photo/ — upload; DELETE — clear."""

    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        from rb.customer_profile_photo import (
            delete_profile_photo_file,
            validate_customer_profile_photo,
        )

        upload = request.FILES.get('photo') or request.FILES.get('profile_photo')
        if upload is None:
            return Response(
                {'photo': ['Profile photo is required.']},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            content = validate_customer_profile_photo(upload)
        except ValidationError as exc:
            detail = exc.detail
            if isinstance(detail, list):
                return Response({'photo': detail}, status=status.HTTP_400_BAD_REQUEST)
            if isinstance(detail, dict):
                return Response(detail, status=status.HTTP_400_BAD_REQUEST)
            return Response({'photo': [str(detail)]}, status=status.HTTP_400_BAD_REQUEST)

        profile = _get_or_create_customer_profile(request.user)
        delete_profile_photo_file(profile)
        profile.profile_photo.save(content.name, content, save=True)
        return Response(_profile_response(request))

    def delete(self, request):
        from rb.customer_profile_photo import delete_profile_photo_file

        profile = _get_or_create_customer_profile(request.user)
        if not profile.profile_photo:
            return Response(_profile_response(request))
        delete_profile_photo_file(profile)
        profile.profile_photo = None
        profile.save(update_fields=['profile_photo', 'updated_at'])
        return Response(_profile_response(request))


class CustomerAddressListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        addresses = CustomerAddress.objects.filter(user=request.user)
        return Response(CustomerAddressSerializer(addresses, many=True).data)

    def post(self, request):
        serializer = CustomerAddressSerializer(
            data=request.data,
            context={'request': request},
        )
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        address = serializer.save(user=request.user)
        return Response(
            CustomerAddressSerializer(address).data,
            status=status.HTTP_201_CREATED,
        )


class CustomerAddressDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def get_object(self, request, pk):
        return get_object_or_404(CustomerAddress, pk=pk, user=request.user)

    def patch(self, request, pk):
        address = self.get_object(request, pk)
        serializer = CustomerAddressSerializer(
            address,
            data=request.data,
            partial=True,
            context={'request': request},
        )
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        serializer.save()
        return Response(serializer.data)

    def delete(self, request, pk):
        address = self.get_object(request, pk)
        address.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class CustomerAddressSetDefaultView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        address = get_object_or_404(CustomerAddress, pk=pk, user=request.user)
        address.is_default = True
        address.save()
        return Response(CustomerAddressSerializer(address).data)


class CustomerVehicleListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        from rb.order_models import CustomerVehicle

        vehicles = CustomerVehicle.objects.filter(user=request.user)
        return Response(CustomerVehicleSerializer(vehicles, many=True).data)

    def post(self, request):
        serializer = CustomerVehicleSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        vehicle = serializer.save(user=request.user)
        return Response(
            CustomerVehicleSerializer(vehicle).data,
            status=status.HTTP_201_CREATED,
        )


class CustomerVehicleDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def get_object(self, request, pk):
        from rb.order_models import CustomerVehicle

        return get_object_or_404(CustomerVehicle, pk=pk, user=request.user)

    def put(self, request, pk):
        return self.patch(request, pk)

    def patch(self, request, pk):
        vehicle = self.get_object(request, pk)
        serializer = CustomerVehicleSerializer(vehicle, data=request.data, partial=True)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        serializer.save()
        return Response(serializer.data)

    def delete(self, request, pk):
        vehicle = self.get_object(request, pk)
        vehicle.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class CustomerVehicleSetDefaultView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request, pk):
        from rb.order_models import CustomerVehicle

        vehicle = get_object_or_404(CustomerVehicle, pk=pk, user=request.user)
        CustomerVehicle.objects.filter(user=request.user).update(is_default=False)
        vehicle.is_default = True
        vehicle.save(update_fields=['is_default', 'updated_at'])
        return Response(CustomerVehicleSerializer(vehicle).data)


class BranchListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, slug):
        restaurant = get_object_or_404(Restaurant, slug=slug, is_active=True)
        if not user_can_access_restaurant(request.user, restaurant):
            return Response(
                {'detail': 'You do not have access to this restaurant.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        branches = restaurant.branches.filter(is_active=True, is_warehouse=False).order_by('name')
        serializer = BranchSerializer(branches, many=True)
        return Response(serializer.data)


class PermissionListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsSuperAdmin]
    serializer_class = PermissionSerializer

    def get_queryset(self):
        from rb.access_control import permissions_queryset_for_panel

        panel = (self.request.query_params.get('panel') or '').strip().lower()
        return permissions_queryset_for_panel(panel)

    def list(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        serializer = self.get_serializer(queryset, many=True)
        return success_list_response(serializer.data)

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        if not serializer.is_valid():
            return error_response(serializer.errors, status.HTTP_400_BAD_REQUEST)
        self.perform_create(serializer)
        return success_response(serializer.data, status.HTTP_201_CREATED)


class PermissionDetailView(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsSuperAdmin]
    queryset = Permission.objects.all()
    serializer_class = PermissionSerializer

    def retrieve(self, request, *args, **kwargs):
        instance = self.get_object()
        serializer = self.get_serializer(instance)
        return success_response(serializer.data)

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop('partial', False)
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=partial)
        if not serializer.is_valid():
            return error_response(serializer.errors, status.HTTP_400_BAD_REQUEST)
        self.perform_update(serializer)
        return success_response(serializer.data)

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        if instance.role_set.exists():
            return error_response(
                'Cannot delete permission assigned to one or more roles.',
                status.HTTP_400_BAD_REQUEST,
            )
        self.perform_destroy(instance)
        return success_response({'message': 'Permission deleted successfully.'})


class RoleListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsSuperAdmin]
    queryset = Role.objects.prefetch_related('permissions')
    serializer_class = RoleSerializer

    def list(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        serializer = self.get_serializer(queryset, many=True)
        return success_list_response(serializer.data)

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        if not serializer.is_valid():
            return error_response(serializer.errors, status.HTTP_400_BAD_REQUEST)
        self.perform_create(serializer)
        return success_response(serializer.data, status.HTTP_201_CREATED)


class RoleDetailView(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsSuperAdmin]
    queryset = Role.objects.prefetch_related('permissions')
    serializer_class = RoleSerializer

    def retrieve(self, request, *args, **kwargs):
        instance = self.get_object()
        serializer = self.get_serializer(instance)
        return success_response(serializer.data)

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop('partial', False)
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=partial)
        if not serializer.is_valid():
            return error_response(serializer.errors, status.HTTP_400_BAD_REQUEST)
        self.perform_update(serializer)
        return success_response(serializer.data)

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        user_count = User.objects.filter(role=instance.slug).count()
        if user_count > 0:
            return error_response(
                f'Cannot delete role assigned to {user_count} user(s).',
                status.HTTP_400_BAD_REQUEST,
            )
        self.perform_destroy(instance)
        return success_response({'message': 'Role deleted successfully.'})


class RoleAssignPermissionsView(APIView):
    permission_classes = [IsSuperAdmin]

    def post(self, request, pk):
        try:
            role = Role.objects.prefetch_related('permissions').get(pk=pk)
        except Role.DoesNotExist:
            return error_response('Role not found.', status.HTTP_404_NOT_FOUND)

        permission_ids = request.data.get('permission_ids')
        if permission_ids is None:
            return error_response('permission_ids is required.', status.HTTP_400_BAD_REQUEST)

        permissions = Permission.objects.filter(id__in=permission_ids)
        try:
            from rb.access_control import validate_role_permissions
            validate_role_permissions(role.panel, list(permissions))
        except ValidationError as exc:
            return error_response(exc.detail, status.HTTP_400_BAD_REQUEST)
        role.permissions.set(permissions)
        role = Role.objects.prefetch_related('permissions').get(pk=pk)
        return success_response(RoleSerializer(role).data)


class NotificationListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        qs = request.user.notifications.all()
        type_filter = (request.query_params.get('type') or '').strip()
        if type_filter:
            qs = qs.filter(type=type_filter)
        unread = (request.query_params.get('unread') or '').strip().lower()
        if unread in ('1', 'true', 'yes'):
            qs = qs.filter(is_read=False)
        try:
            limit = int(request.query_params.get('limit') or 20)
        except (TypeError, ValueError):
            limit = 20
        limit = max(1, min(limit, 100))
        notifications = qs[:limit]
        unread_count = request.user.notifications.filter(is_read=False).count()
        serializer = NotificationSerializer(notifications, many=True)
        return Response({
            'notifications': serializer.data,
            'unread_count': unread_count,
        })


class NotificationMarkReadView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request, pk):
        try:
            notification = request.user.notifications.get(pk=pk)
        except Notification.DoesNotExist:
            return Response({'detail': 'Notification not found.'}, status=status.HTTP_404_NOT_FOUND)
        notification.is_read = True
        notification.save(update_fields=['is_read'])
        return Response({'status': 'marked as read'})


class NotificationMarkAllReadView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request):
        request.user.notifications.filter(is_read=False).update(is_read=True)
        return Response({'status': 'all marked as read'})


class OwnerApplicationsListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if request.user.role != User.Role.RESTAURANT_OWNER:
            return Response(
                {'detail': 'Not a restaurant owner account.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        applications = request.user.owned_restaurants.all().order_by('-created_at')
        apps_data = [
            {
                'id': r.id,
                'slug': r.slug,
                'name': r.name,
                'approval_status': r.approval_status,
                'rejection_reason': r.rejection_reason,
                'submitted_at': r.submitted_at,
                'approved_at': r.approved_at,
                'is_active': r.is_active,
            }
            for r in applications
        ]

        drafts = (
            RestaurantDraft.objects.filter(owner=request.user)
            .defer('data')
            .order_by('-updated_at')
        )
        drafts_data = [
            {
                'id': d.id,
                'restaurant_name': d.restaurant_name,
                'approval_status': 'draft',
                'current_step': d.current_step,
                'updated_at': d.updated_at,
            }
            for d in drafts
        ]

        return Response({'applications': apps_data, 'drafts': drafts_data})


class AreaAdminListCreateView(APIView):
    permission_classes = [IsSuperAdmin]

    def get(self, request):
        admins = AreaAdmin.objects.select_related('user').all()
        data = [
            {
                'id': a.id,
                'user_id': a.user.id,
                'email': a.user.email,
                'full_name': a.user.full_name,
                'cities': a.cities,
                'states': a.states,
                'areas': a.areas,
                'created_at': a.created_at,
            }
            for a in admins
        ]
        return Response(data)

    def post(self, request):
        email = request.data.get('email', '').lower().strip()
        cities = request.data.get('cities', [])
        states = request.data.get('states', [])
        areas = request.data.get('areas', [])

        if not email:
            return Response({'detail': 'email is required'}, status=status.HTTP_400_BAD_REQUEST)

        user = User.objects.filter(email__iexact=email).first()
        if not user:
            user = User.objects.create_user(
                username=email,
                email=email,
                full_name=request.data.get('full_name', email.split('@')[0]),
                role=User.Role.AREA_ADMIN,
                auth_provider=User.AuthProvider.EMAIL_OTP,
            )
        else:
            user.role = User.Role.AREA_ADMIN
            user.save(update_fields=['role'])

        area_admin, created = AreaAdmin.objects.get_or_create(user=user)
        area_admin.cities = cities
        area_admin.states = states
        area_admin.areas = areas
        area_admin.save()

        return Response({
            'id': area_admin.id,
            'user_id': user.id,
            'email': user.email,
            'full_name': user.full_name,
            'cities': area_admin.cities,
            'states': area_admin.states,
            'areas': area_admin.areas,
        }, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)


class AreaAdminDetailView(APIView):
    permission_classes = [IsSuperAdmin]

    def patch(self, request, pk):
        area_admin = get_object_or_404(AreaAdmin, pk=pk)
        if 'cities' in request.data:
            area_admin.cities = request.data['cities']
        if 'states' in request.data:
            area_admin.states = request.data['states']
        if 'areas' in request.data:
            area_admin.areas = request.data['areas']
        area_admin.save()

        email = request.data.get('email', '').lower().strip()
        if email and email != area_admin.user.email:
            if User.objects.exclude(pk=area_admin.user.pk).filter(email__iexact=email).exists():
                raise ValidationError({'detail': 'A user with this email already exists.'})
            area_admin.user.email = email
            area_admin.user.username = email
            area_admin.user.save(update_fields=['email', 'username'])

        return Response({
            'id': area_admin.id,
            'cities': area_admin.cities,
            'states': area_admin.states,
            'areas': area_admin.areas,
            'email': area_admin.user.email,
        })

    def delete(self, request, pk):
        area_admin = get_object_or_404(AreaAdmin, pk=pk)
        user = area_admin.user
        area_admin.delete()
        user.role = User.Role.CUSTOMER
        user.save(update_fields=['role'])
        return Response(status=status.HTTP_204_NO_CONTENT)
