from django.urls import path

from rb.views import (
    AdminLoginView,
    BranchListView,
    CustomerAddressDetailView,
    CustomerAddressListCreateView,
    CustomerRegisterView,
    DeliveryLoginView,
    GoogleAuthView,
    LogoutView,
    MeView,
    PermissionDetailView,
    PermissionListCreateView,
    ProfileView,
    RestaurantLoginView,
    RoleAssignPermissionsView,
    RoleDetailView,
    RoleListCreateView,
    SendOTPView,
    VerifyOTPView,
)

urlpatterns = [
    path('auth/customer/register/', CustomerRegisterView.as_view()),
    path('auth/customer/send-otp/', SendOTPView.as_view()),
    path('auth/customer/verify-otp/', VerifyOTPView.as_view()),
    path('auth/customer/google/', GoogleAuthView.as_view()),
    path('auth/login/restaurant/', RestaurantLoginView.as_view()),
    path('auth/login/delivery/', DeliveryLoginView.as_view()),
    path('auth/login/admin/', AdminLoginView.as_view()),
    path('auth/logout/', LogoutView.as_view()),
    path('auth/me/', MeView.as_view()),

    path('profile/', ProfileView.as_view()),
    path('profile/addresses/', CustomerAddressListCreateView.as_view()),
    path('profile/addresses/<int:pk>/', CustomerAddressDetailView.as_view()),

    path('restaurant/<slug:slug>/branches/', BranchListView.as_view()),

    path('permissions/', PermissionListCreateView.as_view()),
    path('permissions/<int:pk>/', PermissionDetailView.as_view()),

    path('roles/', RoleListCreateView.as_view()),
    path('roles/<int:pk>/', RoleDetailView.as_view()),
    path('roles/<int:pk>/assign-permissions/', RoleAssignPermissionsView.as_view()),
]
