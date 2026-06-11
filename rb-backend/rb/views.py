from django.contrib.auth import get_user_model
from django.shortcuts import get_object_or_404
from rest_framework import generics, status
from rest_framework.exceptions import AuthenticationFailed, PermissionDenied, ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

from rb.auth_utils import build_auth_user_response, user_can_access_restaurant
from rb.models import Branch, CustomerAddress, CustomerProfile, Permission, Restaurant, Role
from rb.serializers import (
    BranchSerializer,
    CustomerAddressSerializer,
    CustomerRegisterSerializer,
    GoogleAuthSerializer,
    PermissionSerializer,
    ProfileSerializer,
    ProfileUpdateSerializer,
    RoleSerializer,
    SendOTPSerializer,
    StaffLoginSerializer,
    VerifyOTPSerializer,
)
from rb.utils import error_response, success_list_response, success_response

User = get_user_model()


class CustomerRegisterView(APIView):
    permission_classes = [AllowAny]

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
        }, status=status.HTTP_201_CREATED)


class SendOTPView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = SendOTPSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        return Response(serializer.save())


class VerifyOTPView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = VerifyOTPSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        try:
            return Response(serializer.save())
        except ValidationError as exc:
            return Response(exc.detail, status=status.HTTP_400_BAD_REQUEST)


class GoogleAuthView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = GoogleAuthSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        try:
            return Response(serializer.save())
        except ValidationError as exc:
            return Response(exc.detail, status=status.HTTP_400_BAD_REQUEST)


class StaffLoginView(APIView):
    permission_classes = [AllowAny]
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
            detail = exc.detail if isinstance(exc.detail, str) else str(exc.detail)
            if 'otp' in detail.lower() or 'google' in detail.lower():
                return Response({'detail': detail}, status=status.HTTP_403_FORBIDDEN)
            return Response({'detail': 'Access denied for this panel'}, status=status.HTTP_403_FORBIDDEN)


class RestaurantLoginView(StaffLoginView):
    allowed_roles = [
        User.Role.RESTAURANT_OWNER,
        User.Role.RESTAURANT_STAFF,
        User.Role.KITCHEN_STAFF,
    ]


class DeliveryLoginView(StaffLoginView):
    allowed_roles = [User.Role.DELIVERY_AGENT]


class AdminLoginView(StaffLoginView):
    allowed_roles = [User.Role.SUPER_ADMIN]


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


class ProfileView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        profile = _get_or_create_customer_profile(request.user)
        addresses = CustomerAddress.objects.filter(user=request.user)
        serializer = ProfileSerializer({
            'user': request.user,
            'profile': profile,
            'addresses': addresses,
        })
        return Response(serializer.data)

    def patch(self, request):
        serializer = ProfileUpdateSerializer(
            request.user,
            data=request.data,
            partial=True,
        )
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        serializer.save()
        profile = _get_or_create_customer_profile(request.user)
        addresses = CustomerAddress.objects.filter(user=request.user)
        return Response(ProfileSerializer({
            'user': request.user,
            'profile': profile,
            'addresses': addresses,
        }).data)


class CustomerAddressListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        addresses = CustomerAddress.objects.filter(user=request.user)
        return Response(CustomerAddressSerializer(addresses, many=True).data)

    def post(self, request):
        serializer = CustomerAddressSerializer(data=request.data)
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
        serializer = CustomerAddressSerializer(address, data=request.data, partial=True)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        serializer.save()
        return Response(serializer.data)

    def delete(self, request, pk):
        address = self.get_object(request, pk)
        address.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class BranchListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, slug):
        restaurant = get_object_or_404(Restaurant, slug=slug, is_active=True)
        if not user_can_access_restaurant(request.user, restaurant):
            return Response(
                {'detail': 'You do not have access to this restaurant.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        branches = restaurant.branches.filter(is_active=True).order_by('name')
        serializer = BranchSerializer(branches, many=True)
        return Response(serializer.data)


class PermissionListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsAuthenticated]
    queryset = Permission.objects.all()
    serializer_class = PermissionSerializer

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
    permission_classes = [IsAuthenticated]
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
        self.perform_destroy(instance)
        return success_response({'message': 'Permission deleted successfully.'})


class RoleListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsAuthenticated]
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
    permission_classes = [IsAuthenticated]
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
        self.perform_destroy(instance)
        return success_response({'message': 'Role deleted successfully.'})


class RoleAssignPermissionsView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        try:
            role = Role.objects.prefetch_related('permissions').get(pk=pk)
        except Role.DoesNotExist:
            return error_response('Role not found.', status.HTTP_404_NOT_FOUND)

        permission_ids = request.data.get('permission_ids')
        if permission_ids is None:
            return error_response('permission_ids is required.', status.HTTP_400_BAD_REQUEST)

        permissions = Permission.objects.filter(id__in=permission_ids)
        role.permissions.set(permissions)
        return success_response(RoleSerializer(role).data)
