from django.urls import path

from rb.admin_restaurant_views import (
    AdminApproveRestaurantView,
    AdminPendingRestaurantsView,
    AdminRejectRestaurantView,
    AdminApplicationDetailView,
)
from rb.reservation_views import (
    AdminReservationListView,
    BranchReservationListView,
    BranchReservationUpdateView,
    BranchTimeSlotListCreateView,
    CustomerCancelReservationView,
    CustomerReservationCreateView,
    CustomerReservationDetailView,
    CustomerReservationListView,
    PublicAvailableTablesView,
    PublicBranchTimeSlotsView,
)
from rb.takeaway_views import (
    CreateTakeawayOrderView,
    CustomerMyOrderCancelView,
    CustomerMyOrderDetailView,
    CustomerMyOrdersView,
    OwnerTakeawayOrderCancelView,
    OwnerTakeawayOrdersView,
    TakeawayOrderCancelView,
    TakeawayOrderDetailView,
    TakeawayOrderListView,
    TakeawayOrderStatusUpdateView,
    TakeawayQueueView,
    TakeawaySettingsView,
    TakeawayStaffOrderDetailView,
    TakeawayStaffOrderStatusView,
    TrackOrderView,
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
    RestaurantSettingsView,
)
from rb.kiosk_views import (
    KioskActivateView,
    KioskContextView,
    KioskHeartbeatView,
    KioskMenuView,
    KioskOrderCreateView,
    OwnerKioskDetailView,
    OwnerKioskListCreateView,
)
from rb.kiosk_payment_views import (
    KioskPaymentAcknowledgeView,
    KioskPaymentConfigView,
    KioskPaymentDetailView,
    KioskPaymentInitiateView,
    RazorpayWebhookView,
)
from rb.kds_views import KdsOrderDetailView, KdsOrderStatusView, KdsQueueView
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
    StaffLoginInfoView,
    StaffPortalLoginView,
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
from rb.staff_views import (
    RestaurantStaffDetailView,
    RestaurantStaffListCreateView,
    RestaurantStaffResetPasswordView,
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
    path('auth/login/staff/', StaffPortalLoginView.as_view()),
    path(
        'auth/staff-login-info/<slug:restaurant_slug>/<slug:branch_code>/',
        StaffLoginInfoView.as_view(),
        name='staff-login-info',
    ),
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

    path('admin/reservations/', AdminReservationListView.as_view()),

    path(
        'reservations/branches/<int:branch_id>/available-tables/',
        PublicAvailableTablesView.as_view(),
    ),
    path(
        'reservations/branches/<int:branch_id>/time-slots/',
        PublicBranchTimeSlotsView.as_view(),
    ),
    path('reservations/create/', CustomerReservationCreateView.as_view()),
    path('reservations/my/', CustomerReservationListView.as_view()),
    path('reservations/<int:pk>/', CustomerReservationDetailView.as_view()),
    path('reservations/<int:pk>/cancel/', CustomerCancelReservationView.as_view()),

    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/reservations/',
        BranchReservationListView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/reservations/<int:pk>/',
        BranchReservationUpdateView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/time-slots/',
        BranchTimeSlotListCreateView.as_view(),
    ),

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
    path(
        'restaurants/my/<int:restaurant_id>/settings/',
        RestaurantSettingsView.as_view(),
        name='restaurant-settings',
    ),
    path('restaurants/my/<int:restaurant_id>/staff/', RestaurantStaffListCreateView.as_view()),
    path('restaurants/my/<int:restaurant_id>/staff/<int:pk>/', RestaurantStaffDetailView.as_view()),
    path(
        'restaurants/my/<int:restaurant_id>/staff/<int:pk>/reset-password/',
        RestaurantStaffResetPasswordView.as_view(),
    ),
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
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/kiosks/',
        OwnerKioskListCreateView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/kiosks/<uuid:pk>/',
        OwnerKioskDetailView.as_view(),
    ),

    path('kiosk/activate/', KioskActivateView.as_view()),
    path('kiosk/heartbeat/', KioskHeartbeatView.as_view()),
    path('kiosk/context/', KioskContextView.as_view()),
    path('kiosk/menu/', KioskMenuView.as_view()),
    path('kiosk/orders/', KioskOrderCreateView.as_view()),
    path('kiosk/payments/config/', KioskPaymentConfigView.as_view()),
    path('kiosk/payments/initiate/', KioskPaymentInitiateView.as_view()),
    path('kiosk/payments/<uuid:session_id>/', KioskPaymentDetailView.as_view()),
    path('kiosk/payments/<uuid:session_id>/acknowledge/', KioskPaymentAcknowledgeView.as_view()),
    path('kiosk/payments/razorpay/webhook/', RazorpayWebhookView.as_view()),

    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/kds/queue/',
        KdsQueueView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/kds/orders/<int:pk>/',
        KdsOrderDetailView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/kds/orders/<int:pk>/status/',
        KdsOrderStatusView.as_view(),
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

    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/takeaway/settings/',
        TakeawaySettingsView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/takeaway/orders/',
        OwnerTakeawayOrdersView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/takeaway/orders/<int:pk>/cancel/',
        OwnerTakeawayOrderCancelView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/takeaway/orders/<int:pk>/',
        TakeawayStaffOrderDetailView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/takeaway/orders/<int:pk>/status/',
        TakeawayStaffOrderStatusView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/takeaway/queue/',
        TakeawayQueueView.as_view(),
    ),

    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/takeaway-orders/',
        TakeawayOrderListView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/takeaway-orders/<int:pk>/',
        TakeawayOrderDetailView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/takeaway-orders/<int:pk>/status/',
        TakeawayOrderStatusUpdateView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/takeaway-orders/<int:pk>/cancel/',
        TakeawayOrderCancelView.as_view(),
    ),

    path('table/<uuid:token>/', PublicTableResolveView.as_view()),

    path('notifications/', NotificationListView.as_view()),
    path('notifications/<int:pk>/read/', NotificationMarkReadView.as_view()),
    path('notifications/read-all/', NotificationMarkAllReadView.as_view()),

    # Catalog: platform categories, food items, curated restaurants
    path('categories/', FoodCategoryListCreateView.as_view()),
    path('categories/<int:pk>/', FoodCategoryDetailView.as_view()),
    path('food-items/manage/', FoodItemAdminListView.as_view()),
    path('food-items/<int:pk>/', FoodItemDetailView.as_view()),
    path('food-items/', FoodItemListCreateView.as_view()),
    path('restaurants/manage/', CatalogRestaurantAdminListView.as_view()),
    path('restaurants/<int:pk>/', CatalogRestaurantDetailView.as_view()),

    # Offers (restaurant owner + public validate/list)
    path('offers/', OfferListCreateView.as_view()),
    path('offers/<int:pk>/', OfferDetailView.as_view()),
    path('offers/<int:pk>/duplicate/', OfferDuplicateView.as_view()),
    path('offers/<int:pk>/toggle/', OfferToggleActiveView.as_view()),
    path('offers/<str:code>/validate/', OfferValidateView.as_view()),
    path('menu-items/', RestaurantMenuItemsListView.as_view()),

    # Customer: Public restaurant endpoints
    path('discover/restaurants/', PublicRestaurantListView.as_view()),
    path('restaurants/', CatalogRestaurantListCreateView.as_view()),
    path('restaurants/<slug:slug>/', PublicRestaurantDetailView.as_view()),
    path('restaurants/<slug:slug>/branches/<int:branch_id>/menu/', PublicBranchMenuView.as_view()),

    # Customer: Cart
    path('cart/', CartView.as_view()),
    path('cart/add/', CartAddView.as_view()),
    path('cart/items/<int:item_id>/', CartItemUpdateView.as_view()),
    path('cart/clear/', CartClearView.as_view()),

    # Customer: Orders
    path('orders/takeaway/', CreateTakeawayOrderView.as_view()),
    path('orders/my/', CustomerMyOrdersView.as_view()),
    path('orders/my/<int:pk>/', CustomerMyOrderDetailView.as_view()),
    path('orders/my/<int:pk>/cancel/', CustomerMyOrderCancelView.as_view()),
    path('orders/track/<str:order_number>/', TrackOrderView.as_view()),
    path('orders/', OrderListView.as_view()),
    path('orders/place/', PlaceOrderView.as_view()),
    path('orders/<str:order_number>/', OrderDetailView.as_view()),
    path('orders/<str:order_number>/cancel/', CancelOrderView.as_view()),
]
