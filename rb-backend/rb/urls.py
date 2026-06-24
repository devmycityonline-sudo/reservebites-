from django.urls import path

from rb.admin_restaurant_views import (
    AdminApproveRestaurantView,
    AdminPendingRestaurantsView,
    AdminRejectRestaurantView,
    AdminApplicationDetailView,
)
from rb.catalog_views import (
    CatalogRestaurantAdminListView,
    CatalogRestaurantDetailView,
    CatalogRestaurantListCreateView,
    FoodCategoryDetailView,
    FoodCategoryListCreateView,
    FoodItemAdminListView,
    FoodItemDetailView,
    FoodItemListCreateView,
)
from rb.offer_views import (
    OfferDetailView,
    OfferDuplicateView,
    OfferListCreateView,
    OfferToggleActiveView,
    OfferValidateView,
    RestaurantMenuItemsListView,
)
from rb.customer_views import (
    CancelOrderView,
    CartAddView,
    CartClearView,
    CartItemUpdateView,
    CartView,
    OrderDetailView,
    OrderListView,
    PlaceOrderView,
    PublicBranchMenuView,
    PublicRestaurantDetailView,
    PublicRestaurantListView,
)
from rb.owner_views import (
    OwnerApplicationViewByTokenView,
    OwnerRecoverApplicationViewTokenView,
    OwnerRegisterView,
    OwnerRegistrationDetailView,
    OwnerRegistrationStatusView,
    OwnerResumeSessionView,
    OwnerSendOTPView,
    OwnerVerifyOTPView,
    RestaurantDraftListView,
    RestaurantDraftDetailView,
    OwnerApplicationsView,
    OwnerApprovedRestaurantsView,
)
from rb.restaurant_views import (
    OwnerBranchDetailView,
    OwnerBranchListCreateView,
    OwnerBranchSetPrimaryView,
    OwnerBranchToggleActiveView,
    OwnerRestaurantDetailView,
    OwnerRestaurantListView,
    OwnerRestaurantStatsView,
)
from rb.floor_views import FloorDetailView, FloorListCreateView, FloorReorderView
from rb.table_views import (
    BranchStaffListView,
    PublicTableResolveView,
    TableAssignWaiterView,
    TableBulkCreateView,
    TableDetailView,
    TableGuestCountView,
    TableListCreateView,
    TableMergeView,
    TableQrView,
    TableSplitView,
    TableStatusUpdateView,
)
from rb.views import (
    AdminLoginView,
    AdminSendOTPView,
    BranchListView,
    CustomerAddressDetailView,
    CustomerAddressListCreateView,
    CustomerAddressSetDefaultView,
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
    NotificationListView,
    NotificationMarkReadView,
    NotificationMarkAllReadView,
    OwnerApplicationsListView,
    AreaAdminListCreateView,
    AreaAdminDetailView,
)

urlpatterns = [
    path('auth/customer/register/', CustomerRegisterView.as_view()),
    path('auth/customer/send-otp/', SendOTPView.as_view()),
    path('auth/customer/verify-otp/', VerifyOTPView.as_view()),
    path('auth/customer/google/', GoogleAuthView.as_view()),
    path('auth/owner/send-otp/', OwnerSendOTPView.as_view()),
    path('auth/owner/verify-otp/', OwnerVerifyOTPView.as_view()),
    path('auth/owner/resume-session/', OwnerResumeSessionView.as_view()),
    path('auth/admin/send-otp/', AdminSendOTPView.as_view()),
    path('auth/login/restaurant/', RestaurantLoginView.as_view()),
    path('auth/login/delivery/', DeliveryLoginView.as_view()),
    path('auth/login/admin/', AdminLoginView.as_view()),
    path('auth/logout/', LogoutView.as_view()),
    path('auth/me/', MeView.as_view()),

    path('owner/register/', OwnerRegisterView.as_view()),
    path('owner/registration-status/', OwnerRegistrationStatusView.as_view()),
    path('owner/registration-detail/', OwnerRegistrationDetailView.as_view()),
    path('owner/application-view-token/', OwnerRecoverApplicationViewTokenView.as_view()),
    path('owner/application-view/<uuid:token>/', OwnerApplicationViewByTokenView.as_view()),

    path('admin/restaurants/pending/', AdminPendingRestaurantsView.as_view()),
    path('admin/restaurants/<int:pk>/detail/', AdminApplicationDetailView.as_view()),
    path('admin/restaurants/<int:pk>/approve/', AdminApproveRestaurantView.as_view()),
    path('admin/restaurants/<int:pk>/reject/', AdminRejectRestaurantView.as_view()),

    path('admin/area-admins/', AreaAdminListCreateView.as_view()),
    path('admin/area-admins/<int:pk>/', AreaAdminDetailView.as_view()),

    path('profile/', ProfileView.as_view()),
    path('profile/addresses/', CustomerAddressListCreateView.as_view()),
    path('profile/addresses/<int:pk>/', CustomerAddressDetailView.as_view()),
    path('profile/addresses/<int:pk>/set-default/', CustomerAddressSetDefaultView.as_view()),

    path('restaurant/<slug:slug>/branches/', BranchListView.as_view()),

    path('permissions/', PermissionListCreateView.as_view()),
    path('permissions/<int:pk>/', PermissionDetailView.as_view()),

    path('roles/', RoleListCreateView.as_view()),
    path('roles/<int:pk>/', RoleDetailView.as_view()),
    path('roles/<int:pk>/assign-permissions/', RoleAssignPermissionsView.as_view()),

    path('restaurant/drafts/', RestaurantDraftListView.as_view()),
    path('restaurant/drafts/<int:pk>/', RestaurantDraftDetailView.as_view()),
    path('restaurant/applications/', OwnerApplicationsListView.as_view(), name='owner-applications-list'),
    path('restaurant/applications/<int:pk>/detail/', OwnerRegistrationDetailView.as_view()),
    path('restaurant/owner/restaurants/', OwnerApprovedRestaurantsView.as_view()),

    path('restaurants/my/', OwnerRestaurantListView.as_view()),
    path('restaurants/my/<int:pk>/', OwnerRestaurantDetailView.as_view()),
    path('restaurants/my/<int:pk>/stats/', OwnerRestaurantStatsView.as_view()),
    path('restaurants/my/<int:restaurant_id>/branches/', OwnerBranchListCreateView.as_view()),
    path('restaurants/my/<int:restaurant_id>/branches/<int:pk>/', OwnerBranchDetailView.as_view()),
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:pk>/set_primary/',
        OwnerBranchSetPrimaryView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:pk>/toggle_active/',
        OwnerBranchToggleActiveView.as_view(),
    ),

    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/floors/',
        FloorListCreateView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/floors/reorder/',
        FloorReorderView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/floors/<int:pk>/',
        FloorDetailView.as_view(),
    ),

    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/tables/',
        TableListCreateView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/tables/bulk/',
        TableBulkCreateView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/tables/merge/',
        TableMergeView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/tables/<int:pk>/',
        TableDetailView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/tables/<int:pk>/status/',
        TableStatusUpdateView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/tables/<int:pk>/qr/',
        TableQrView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/tables/<int:pk>/split/',
        TableSplitView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/tables/<int:pk>/assign-waiter/',
        TableAssignWaiterView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/tables/<int:pk>/guest-count/',
        TableGuestCountView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/staff-members/',
        BranchStaffListView.as_view(),
    ),

    path('table/<uuid:token>/', PublicTableResolveView.as_view()),

    path('notifications/', NotificationListView.as_view()),
    path('notifications/<int:pk>/read/', NotificationMarkReadView.as_view()),
    path('notifications/read-all/', NotificationMarkAllReadView.as_view()),

    # Catalog: homepage categories & restaurants (superadmin-managed)
    path('categories/', FoodCategoryListCreateView.as_view()),
    path('categories/<int:pk>/', FoodCategoryDetailView.as_view()),
    path('restaurants/', CatalogRestaurantListCreateView.as_view()),
    path('restaurants/manage/', CatalogRestaurantAdminListView.as_view()),
    path('restaurants/<int:pk>/', CatalogRestaurantDetailView.as_view()),
    path('food-items/', FoodItemListCreateView.as_view()),
    path('food-items/manage/', FoodItemAdminListView.as_view()),
    path('food-items/<int:pk>/', FoodItemDetailView.as_view()),

    # Customer: discover branch listings (ordering flow)
    path('discover/restaurants/', PublicRestaurantListView.as_view()),
    path('restaurants/<slug:slug>/', PublicRestaurantDetailView.as_view()),
    path('restaurants/<slug:slug>/branches/<int:branch_id>/menu/', PublicBranchMenuView.as_view()),

    # Customer: Cart
    path('cart/', CartView.as_view()),
    path('cart/add/', CartAddView.as_view()),
    path('cart/items/<int:item_id>/', CartItemUpdateView.as_view()),
    path('cart/clear/', CartClearView.as_view()),

    # Customer: Orders
    path('orders/', OrderListView.as_view()),
    path('orders/place/', PlaceOrderView.as_view()),
    path('orders/<str:order_number>/', OrderDetailView.as_view()),
    path('orders/<str:order_number>/cancel/', CancelOrderView.as_view()),

    # Offers
    path('offers/', OfferListCreateView.as_view()),
    path('offers/<int:pk>/', OfferDetailView.as_view()),
    path('offers/<int:pk>/duplicate/', OfferDuplicateView.as_view()),
    path('offers/<int:pk>/toggle/', OfferToggleActiveView.as_view()),
    path('offers/<str:code>/validate/', OfferValidateView.as_view()),
    path('menu-items/', RestaurantMenuItemsListView.as_view()),
]
