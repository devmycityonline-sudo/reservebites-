from django.urls import path

from rb.site_access import site_access_status, site_access_verify
from rb.tax_admin_views import (
    FoodCategoryTaxMappingView,
    PlatformGstinConfigView,
    PlatformTaxSettingView,
    TaxCategoryDetailView,
    TaxCategoryListCreateView,
    TaxCategoryVersionDetailView,
    TaxCategoryVersionListCreateView,
    TaxCollectedReportView,
)
from rb.tax_admin_refund_views import AdminOrderTaxRefundView
from rb.tax_preview_views import TaxPreviewView
from rb.deal_views import OwnerDealDetailView, OwnerDealListCreateView, PublicRestaurantDealListView
from rb.admin_bulk_views import AdminRestaurantBulkStatusView, AdminUserBulkUpdateView
from rb.admin_platform_views import (
    AdminFinancialsView,
    AdminOrderDetailView,
    AdminOrderListView,
    AdminUserDetailView,
    AdminUserListView,
    AdminUserUpdateView,
)
from rb.admin_platform_dashboard import (
    AdminAnalyticsView,
    AdminDashboardView,
    AdminAreaDashboardView,
    AdminPermissionsMeView,
    AdminProfileMeView,
    AdminSettingsView,
)
from rb.device_provisioning_views import (
    AdminDeviceAllocationsListView,
    AdminDevicePricingView,
    DevicePricingReadView,
)
from rb.device_usage_views import (
    OwnerDeviceUsageView,
    OwnerReleaseDeviceSessionView,
    PosSessionAcquireView,
    PosSessionReleaseView,
)
from rb.pos_pin_views import (
    PosPinLockView,
    PosPinLogoutConfirmView,
    PosPinStatusView,
    PosPinVerifyView,
    StaffPosPinManageView,
)
from rb.saas_billing_views import (
    AdminAddonModuleDetailView,
    AdminAddonModuleListCreateView,
    AdminPricingOfferDetailView,
    AdminPricingOfferListCreateView,
    AdminSaasBillingConfigView,
    AdminSaasInvoiceListView,
    AdminSubscriptionPlanDetailView,
    AdminSubscriptionPlanListCreateView,
    OwnerAbandonActivationView,
    OwnerActivateAddonsOnlyView,
    OwnerActivateSubscriptionView,
    OwnerAddonsCatalogView,
    OwnerBranchAddonsView,
    OwnerCancelSubscriptionView,
    OwnerConfirmActivationView,
    OwnerInvoiceDetailView,
    OwnerInvoiceListView,
    OwnerInvoicePreviewView,
    OwnerPlanQuotesView,
    OwnerPaymentMethodView,
    OwnerPlansListView,
    OwnerReactivateSubscriptionView,
    OwnerRedeemCouponView,
    OwnerSubscriptionView,
    OwnerUpdatePaymentMethodView,
    PublicSaasTrialConfigView,
    SaasRazorpayWebhookView,
)
from rb.premium_listing_views import (
    OwnerPremiumListingRequestView,
    OwnerPremiumListingStatusView,
    PublicPremiumListingConfigView,
)
from rb.loyalty_admin_views import (
    AdminLoyaltyAdjustmentCreateView,
    AdminLoyaltyCampaignDetailView,
    AdminLoyaltyCampaignListCreateView,
    AdminLoyaltyCustomerDetailView,
    AdminLoyaltyCustomerLookupView,
)
from rb.loyalty_views import (
    AdminLoyaltySettingsView,
    AdminLoyaltyTierConfigDetailView,
    AdminLoyaltyTierConfigListView,
    CustomerLoyaltyConfigView,
    CustomerLoyaltySummaryView,
    LoyaltyRedemptionPreviewView,
)
from rb.platform_public_views import PublicPlatformBannerListView, PublicPlatformOfferListView
from rb.marketing_experiment_views import (
    AdminMarketingExperimentDetailView,
    AdminMarketingExperimentListCreateView,
    PublicMarketingBannerEventView,
    PublicMarketingExperimentAssignmentView,
)
from rb.admin_observability_views import AdminTableListView, AdminWalkInQueueListView
from rb.admin_coupon_views import AdminCouponDetailView, AdminCouponListCreateView
from rb.admin_marketing_views import (
    AdminBannerDetailView,
    AdminBannerListCreateView,
    AdminOfferDetailView,
    AdminOfferListCreateView,
)
from rb.admin_support_views import (
    AdminSupportAdminsListView,
    AdminSupportTicketDetailView,
    AdminSupportTicketListView,
    AdminSupportTicketReplyView,
)
from rb.admin_restaurant_views import (
    AdminActivateRestaurantView,
    AdminApproveRestaurantView,
    AdminApplicationDetailView,
    AdminBranchListView,
    AdminIncompleteDraftsView,
    AdminIncompleteDraftDetailView,
    AdminPendingRestaurantsView,
    AdminRejectRestaurantView,
    AdminRestaurantCreateView,
    AdminRestaurantListView,
    AdminRestaurantManageDetailView,
    AdminSuspendRestaurantView,
)
from rb.reservation_views import (
    AdminReservationListView,
    AdminReservationUpdateView,
    BranchReservationBookingLoadView,
    BranchReservationListView,
    BranchReservationSummaryView,
    BranchReservationUpdateView,
    BranchStaffTimeSlotsView,
    BranchTimeSlotListCreateView,
    BranchTimeSlotDetailView,
    SeedTimeSlotsFromHoursView,
    CustomerCancelReservationView,
    CustomerReservationCreateView,
    CustomerReservationDetailView,
    CustomerReservationListView,
    PublicAvailableTablesView,
    PublicBranchReservationSetupView,
    PublicBranchTimeSlotsView,
)
from rb.delivery_order_views import BranchDeliveryOrdersListView, DeliveryOrderStatusUpdateView
from rb.live_order_views import BranchLiveOrdersListView  # delivery + takeaway + drive-through
from rb.delivery_earnings_views import (
    AdminBulkApprovePayoutsView,
    AdminCodOutstandingView,
    AdminDeliveryEarningsListView,
    AdminDeliveryPricingConfigView,
    AdminMarkCodDepositedView,
    AdminMilestoneRuleDetailView,
    AdminMilestoneRuleListView,
    AdminPayoutApproveView,
    AdminPayoutHoldView,
    AdminPayoutListView,
    AdminPeakHourRuleDetailView,
    AdminPeakHourRuleListView,
    AdminSpecialBonusDetailView,
    AdminSpecialBonusListView,
    AdminSurgeToggleView,
    AgentCodPendingView,
    AgentEarningsHistoryView,
    AgentEarningsTodayView,
    AgentEarningsWeekView,
    AgentMarkCodCollectedView,
    AgentMarkCodDepositedView,
    AgentMilestonesView,
    AgentPayoutHistoryView,
    CustomerDeliveryTipView,
)
from rb.drive_through_views import (
    CreateDriveThroughOrderView,
    CustomerImHereView,
    DriveThroughSettingsView,
    OwnerDriveThroughQueueActionView,
    OwnerDriveThroughQueueView,
    PublicDriveThroughOptionsView,
    PublicDriveThroughQueueStatusView,
)
from rb.bill_payment_views import BillPaymentDetailView, BillPaymentsView
from rb.branch_settings_views import BranchSettingsView
from rb.order_amend_views import (
    OrderSplitBillsView,
    PosOrderAmendView,
    SplitBillPaymentDetailView,
    SplitBillPaymentsView,
)
from rb.pos_views import (
    OrderGenerateBillView,
    PosDriveThroughQueueView,
    PosDriveThroughSearchView,
    PosHeldOrdersListView,
    PosOrderCancelView,
    PosOrderCreateView,
    PosOrderDiscountView,
    PosOrderHoldView,
    PosOrderPayView,
    PosOrderRecallView,
    PosOrderTransferTableView,
    PosOrderStatusView,
    PosOrderUpdateView,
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
from rb.checkout_payment_views import (
    CheckoutPaymentConfigView,
    CheckoutPaymentInitiateView,
    CheckoutPaymentReconcileView,
    CheckoutPaymentStatusView,
    CheckoutPaymentVerifyView,
)
from rb.customer_views import (
    ActiveOrderView,
    CancelOrderView,
    CartAddView,
    CartClearView,
    CartItemUpdateView,
    CartView,
    RestaurantFavoriteDetailView,
    RestaurantFavoriteListCreateView,
    OrderDetailView,
    OrderListView,
    PlaceOrderView,
    PublicBranchMenuView,
    PublicRestaurantDetailView,
)
from rb.owner_views import (
    MediaProxyView,
    OwnerApplicationViewByTokenView,
    OwnerMeView,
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
from rb.settlement_views import (
    AdminRestaurantSettlementApproveView,
    AdminRestaurantSettlementHoldView,
    AdminRestaurantSettlementListView,
    OwnerSettlementListView,
)
from rb.settlement_api_views import (
    AdminPayoutBankVerifyView,
    AdminSettlementGenerateView,
    AdminSettlementListView,
    AdminSettlementMarkPaidView,
    OwnerPayoutBankView,
    OwnerSettlementDetailView,
    OwnerSettlementListView as OwnerSettlementApiListView,
)
from rb.customer_review_views import CustomerOrderReviewView
from rb.customer_support_views import (
    CustomerSupportTicketDetailView,
    CustomerSupportTicketListCreateView,
    CustomerSupportTicketReplyView,
)
from rb.owner_analytics_views import OwnerAnalyticsView
from rb.owner_review_views import OwnerReviewListView, OwnerReviewReplyView
from rb.restaurant_views import (
    OwnerBranchDetailView,
    OwnerBranchListCreateView,
    OwnerBranchSetPrimaryView,
    OwnerBranchToggleActiveView,
    OwnerRestaurantDetailView,
    OwnerRestaurantImageUploadView,
    OwnerRestaurantListView,
    OwnerRestaurantStatsView,
    RestaurantSettingsView,
    RestaurantSettingsImageUploadView,
)
from rb.kiosk_views import (
    KioskActivateView,
    KioskContextView,
    KioskHeartbeatView,
    KioskMenuView,
    KioskOrderCreateView,
    KioskVerifyPinView,
    OwnerKioskDetailView,
    OwnerKioskListCreateView,
)
from rb.kiosk_payment_views import (
    KioskPaymentAcknowledgeView,
    KioskPaymentConfigView,
    KioskPaymentDetailView,
    KioskPaymentInitiateView,
    KioskPaymentVerifyView,
    RazorpayWebhookView,
)
from rb.kds_views import (
    KdsAggregateView,
    KdsBatchMarkReadyView,
    KdsBatchStartPrepView,
    KdsItemStatusView,
    KdsMenuItemEightySixView,
    KdsMenuItemRestockView,
    KdsOrderBumpView,
    KdsOrderDetailView,
    KdsOrderStatusView,
    KdsQueueView,
    KdsUnavailableMenuItemsView,
)
from rb.walkin_views import (
    BranchWalkInAvailableTablesView,
    BranchWalkInQueueView,
    PublicWalkInBranchView,
    PublicWalkInCancelView,
    PublicWalkInJoinView,
    PublicWalkInSeatView,
    PublicWalkInStatusView,
    WalkInQueueActionView,
)
from rb.floor_views import FloorDetailView, FloorListCreateView, FloorReorderView
from rb.table_views import (
    BranchStaffListView,
    PublicTableCallWaiterView,
    PublicTableOrderCreateView,
    PublicTableOrderStatusView,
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
from rb.qr_resolve_views import PublicQrResolveView
from rb.views import (
    AdminLoginView,
    AdminSendOTPView,
    BranchListView,
    CustomerAddressDetailView,
    CustomerAddressListCreateView,
    CustomerAddressSetDefaultView,
    CustomerVehicleDetailView,
    CustomerVehicleListCreateView,
    CustomerVehicleSetDefaultView,
    CustomerRegisterView,
    DeliveryLoginView,
    GoogleAuthView,
    LogoutView,
    MeView,
    PermissionDetailView,
    PermissionListCreateView,
    ProfileView,
    ProfilePhotoView,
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
from rb.admin_geo_views import AdminGeoAreasView, AdminGeoCitiesView
from rb.catalog_views import (
    FoodCategoryDetailView,
    FoodCategoryListCreateView,
    FoodCategoryUsageView,
)
from rb.category_request_views import (
    AdminCategoryRequestApproveView,
    AdminCategoryRequestListView,
    AdminCategoryRequestRejectView,
    OwnerCategoryRequestListCreateView,
)
from rb.offer_views import (
    OfferDetailView,
    OfferGenerateCodeView,
    OfferListCreateView,
    OfferToggleActiveView,
    OfferValidateView,
    RestaurantMenuItemsListView,
)

from rb.staff_views import (
    RestaurantStaffDetailView,
    RestaurantStaffListCreateView,
    RestaurantStaffResetPasswordView,
    StaffBranchListView,
    StaffDashboardView,
    StaffRealtimePingView,
    StaffSaasAccessView,
    BranchStaffOrdersListView,
)
from rb.ws_auth import WsTicketView
from rb.delivery_agent_portal_views import (
    AdminDeliveryAgentApproveView,
    AdminDeliveryAgentDetailView,
    AdminDeliveryAgentListView,
    AdminDeliveryAgentRejectView,
    DeliveryAgentAvailabilityView,
    DeliveryAgentApplicationResubmitView,
    DeliveryAgentMeView,
    DeliveryAgentMyOrdersView,
    DeliveryAgentRegisterSendEmailOTPView,
    DeliveryAgentRegisterVerifyEmailView,
    DeliveryAgentRegisterView as PortalDeliveryAgentRegisterView,
    DeliveryAgentSendOTPView,
    DeliveryAgentVerifyOTPView,
)
from rb.admin_unified_agent_views import (
    AdminUnifiedDeliveryAgentApproveView,
    AdminUnifiedDeliveryAgentListView,
    AdminUnifiedDeliveryAgentRejectView,
)
from rb.delivery_views import (
    DeliveryAgentRegisterView,
    AdminAgentListView,
    AdminAgentDetailView,
    AdminAgentApproveView,
    AdminAgentRejectView,
    AgentToggleOnlineView,
    AgentAvailableOrdersView,
    AgentMyOrdersView,
    AgentAcceptOrderView,
    AgentUpdateOrderStatusView,
    AgentProfileView,
)

urlpatterns = [
    path('site-access/status/', site_access_status),
    path('site-access/verify/', site_access_verify),
    path('media-proxy/', MediaProxyView.as_view()),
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
    path('staff/branches/', StaffBranchListView.as_view(), name='staff-branches'),
    path('staff/dashboard/', StaffDashboardView.as_view(), name='staff-dashboard'),
    path('staff/saas-access/', StaffSaasAccessView.as_view(), name='staff-saas-access'),
    path('staff/realtime/ping/', StaffRealtimePingView.as_view(), name='staff-realtime-ping'),
    path(
        'auth/staff-login-info/<slug:restaurant_slug>/<slug:branch_code>/',
        StaffLoginInfoView.as_view(),
        name='staff-login-info',
    ),
    path('auth/login/delivery/', DeliveryLoginView.as_view()),
    path('auth/delivery/register/', DeliveryAgentRegisterView.as_view()),
    path('auth/login/admin/', AdminLoginView.as_view()),
    path('auth/logout/', LogoutView.as_view()),
    path('auth/me/', MeView.as_view()),
    path('ws-ticket/', WsTicketView.as_view(), name='ws-ticket'),

    path('owner/register/', OwnerRegisterView.as_view()),
    path('owner/registration-status/', OwnerRegistrationStatusView.as_view()),
    path('owner/registration-detail/', OwnerRegistrationDetailView.as_view()),
    path('owner/application-view-token/', OwnerRecoverApplicationViewTokenView.as_view()),
    path('owner/application-view/<uuid:token>/', OwnerApplicationViewByTokenView.as_view()),

    path('admin/restaurants/pending/', AdminPendingRestaurantsView.as_view()),
    path('admin/restaurants/incomplete-drafts/', AdminIncompleteDraftsView.as_view()),
    path('admin/restaurants/incomplete-drafts/<int:pk>/', AdminIncompleteDraftDetailView.as_view()),
    path('admin/restaurants/<int:pk>/detail/', AdminApplicationDetailView.as_view()),
    path('admin/restaurants/<int:pk>/approve/', AdminApproveRestaurantView.as_view()),
    path('admin/restaurants/<int:pk>/reject/', AdminRejectRestaurantView.as_view()),
    path('admin/restaurants/<int:pk>/suspend/', AdminSuspendRestaurantView.as_view()),
    path('admin/restaurants/<int:pk>/activate/', AdminActivateRestaurantView.as_view()),
    path('admin/restaurants/<int:pk>/', AdminRestaurantManageDetailView.as_view()),
    path('admin/restaurants/create/', AdminRestaurantCreateView.as_view()),
    path('admin/restaurants/', AdminRestaurantListView.as_view()),
    path('admin/branches/', AdminBranchListView.as_view()),
    path('admin/users/', AdminUserListView.as_view()),
    path('admin/users/<int:pk>/', AdminUserDetailView.as_view()),
    path('admin/users/<int:pk>/update/', AdminUserUpdateView.as_view()),
    path('admin/users/bulk-update/', AdminUserBulkUpdateView.as_view()),
    path('admin/restaurants/bulk-status/', AdminRestaurantBulkStatusView.as_view()),
    path('admin/orders/', AdminOrderListView.as_view()),
    path('admin/orders/<int:pk>/', AdminOrderDetailView.as_view()),
    path('admin/financials/', AdminFinancialsView.as_view()),

    path('admin/dashboard/', AdminDashboardView.as_view()),
    path('admin/area-dashboard/', AdminAreaDashboardView.as_view()),
    path('admin/analytics/', AdminAnalyticsView.as_view()),
    path('admin/settings/', AdminSettingsView.as_view()),
    path('admin/device-pricing/', AdminDevicePricingView.as_view()),
    path('admin/device-allocations/', AdminDeviceAllocationsListView.as_view()),
    path('device-pricing/', DevicePricingReadView.as_view()),
    path('admin/saas/plans/', AdminSubscriptionPlanListCreateView.as_view()),
    path('admin/saas/plans/<int:pk>/', AdminSubscriptionPlanDetailView.as_view()),
    path('admin/saas/addons/', AdminAddonModuleListCreateView.as_view()),
    path('admin/saas/addons/<int:pk>/', AdminAddonModuleDetailView.as_view()),
    path('admin/saas/offers/', AdminPricingOfferListCreateView.as_view()),
    path('admin/saas/offers/<int:pk>/', AdminPricingOfferDetailView.as_view()),
    path('admin/saas/invoices/', AdminSaasInvoiceListView.as_view()),
    path('admin/saas/billing-config/', AdminSaasBillingConfigView.as_view()),
    path('saas/trial-config/', PublicSaasTrialConfigView.as_view()),
    path('public/premium-listing-config/', PublicPremiumListingConfigView.as_view()),
    path('saas/payments/razorpay/webhook/', SaasRazorpayWebhookView.as_view()),
    path('saas/plans/', OwnerPlansListView.as_view()),
    path('saas/addons/', OwnerAddonsCatalogView.as_view()),
    path('restaurants/my/<int:restaurant_id>/premium-listing/', OwnerPremiumListingStatusView.as_view()),
    path('restaurants/my/<int:restaurant_id>/premium-listing/request/', OwnerPremiumListingRequestView.as_view()),
    path('restaurants/my/<int:restaurant_id>/saas/subscription/', OwnerSubscriptionView.as_view()),
    path('restaurants/my/<int:restaurant_id>/saas/preview/', OwnerInvoicePreviewView.as_view()),
    path('restaurants/my/<int:restaurant_id>/saas/plan-quotes/', OwnerPlanQuotesView.as_view()),
    path('restaurants/my/<int:restaurant_id>/saas/invoices/', OwnerInvoiceListView.as_view()),
    path('restaurants/my/<int:restaurant_id>/saas/invoices/<int:pk>/', OwnerInvoiceDetailView.as_view()),
    path('restaurants/my/<int:restaurant_id>/saas/branch-addons/', OwnerBranchAddonsView.as_view()),
    path('restaurants/my/<int:restaurant_id>/saas/redeem-coupon/', OwnerRedeemCouponView.as_view()),
    path('restaurants/my/<int:restaurant_id>/saas/activate/', OwnerActivateSubscriptionView.as_view()),
    path('restaurants/my/<int:restaurant_id>/saas/activate-addons/', OwnerActivateAddonsOnlyView.as_view()),
    path('restaurants/my/<int:restaurant_id>/saas/confirm-activation/', OwnerConfirmActivationView.as_view()),
    path('restaurants/my/<int:restaurant_id>/saas/abandon-activation/', OwnerAbandonActivationView.as_view()),
    path('restaurants/my/<int:restaurant_id>/saas/cancel/', OwnerCancelSubscriptionView.as_view()),
    path('restaurants/my/<int:restaurant_id>/saas/reactivate/', OwnerReactivateSubscriptionView.as_view()),
    path('restaurants/my/<int:restaurant_id>/saas/payment-method/', OwnerPaymentMethodView.as_view()),
    path(
        'restaurants/my/<int:restaurant_id>/saas/payment-method/update/',
        OwnerUpdatePaymentMethodView.as_view(),
    ),
    path('restaurants/my/<int:restaurant_id>/device-usage/', OwnerDeviceUsageView.as_view()),
    path(
        'restaurants/my/<int:restaurant_id>/device-usage/release/',
        OwnerReleaseDeviceSessionView.as_view(),
    ),
    path('pos/session/acquire/', PosSessionAcquireView.as_view()),
    path('pos/session/release/', PosSessionReleaseView.as_view()),
    path('pos/pin/verify/', PosPinVerifyView.as_view()),
    path('pos/pin/status/', PosPinStatusView.as_view()),
    path('pos/pin/lock/', PosPinLockView.as_view()),
    path('pos/logout-confirm/', PosPinLogoutConfirmView.as_view()),
    path('admin/loyalty/settings/', AdminLoyaltySettingsView.as_view()),
    path('admin/loyalty/tiers/', AdminLoyaltyTierConfigListView.as_view()),
    path('admin/loyalty/tiers/<int:pk>/', AdminLoyaltyTierConfigDetailView.as_view()),
    path('admin/loyalty/campaigns/', AdminLoyaltyCampaignListCreateView.as_view()),
    path('admin/loyalty/campaigns/<int:pk>/', AdminLoyaltyCampaignDetailView.as_view()),
    path('admin/loyalty/customers/', AdminLoyaltyCustomerLookupView.as_view()),
    path('admin/loyalty/customers/<int:user_id>/', AdminLoyaltyCustomerDetailView.as_view()),
    path('admin/loyalty/adjustments/', AdminLoyaltyAdjustmentCreateView.as_view()),
    path('admin/permissions/me/', AdminPermissionsMeView.as_view()),
    path('admin/profile/me/', AdminProfileMeView.as_view()),
    path('admin/marketing/banners/', AdminBannerListCreateView.as_view()),
    path('admin/marketing/banners/<int:pk>/', AdminBannerDetailView.as_view()),
    path('admin/marketing/offers/', AdminOfferListCreateView.as_view()),
    path('admin/marketing/offers/<int:pk>/', AdminOfferDetailView.as_view()),
    path('admin/marketing/coupons/', AdminCouponListCreateView.as_view()),
    path('admin/marketing/coupons/<int:pk>/', AdminCouponDetailView.as_view()),
    path('admin/marketing/experiments/', AdminMarketingExperimentListCreateView.as_view()),
    path('admin/marketing/experiments/<int:pk>/', AdminMarketingExperimentDetailView.as_view()),
    path('admin/support/tickets/', AdminSupportTicketListView.as_view()),
    path('admin/support/tickets/admins/', AdminSupportAdminsListView.as_view()),
    path('admin/support/tickets/<int:pk>/', AdminSupportTicketDetailView.as_view()),
    path('admin/support/tickets/<int:pk>/reply/', AdminSupportTicketReplyView.as_view()),

    path('admin/agents/', AdminAgentListView.as_view()),
    path('admin/agents/<int:pk>/', AdminAgentDetailView.as_view()),
    path('admin/agents/<int:pk>/approve/', AdminAgentApproveView.as_view()),
    path('admin/agents/<int:pk>/reject/', AdminAgentRejectView.as_view()),

    path('delivery/profile/', AgentProfileView.as_view()),
    path('delivery/toggle-online/', AgentToggleOnlineView.as_view()),
    path('delivery/orders/available/', AgentAvailableOrdersView.as_view()),
    path('delivery/orders/my/', AgentMyOrdersView.as_view()),
    path('delivery/orders/<str:order_number>/accept/', AgentAcceptOrderView.as_view()),
    path('delivery/orders/<str:order_number>/update-status/', AgentUpdateOrderStatusView.as_view()),

    path('delivery/earnings/today/', AgentEarningsTodayView.as_view()),
    path('delivery/earnings/this-week/', AgentEarningsWeekView.as_view()),
    path('delivery/earnings/history/', AgentEarningsHistoryView.as_view()),
    path('delivery/earnings/milestones/', AgentMilestonesView.as_view()),
    path('delivery/cod/pending/', AgentCodPendingView.as_view()),
    path('delivery/cod/<int:order_id>/mark-collected/', AgentMarkCodCollectedView.as_view()),
    path('delivery/cod/<int:order_id>/mark-deposited/', AgentMarkCodDepositedView.as_view()),
    path('delivery/payouts/', AgentPayoutHistoryView.as_view()),

    path('admin/delivery/pricing-config/', AdminDeliveryPricingConfigView.as_view()),
    path('admin/delivery/peak-hours/', AdminPeakHourRuleListView.as_view()),
    path('admin/delivery/peak-hours/<int:pk>/', AdminPeakHourRuleDetailView.as_view()),
    path('admin/delivery/special-bonuses/', AdminSpecialBonusListView.as_view()),
    path('admin/delivery/special-bonuses/<int:pk>/', AdminSpecialBonusDetailView.as_view()),
    path('admin/delivery/milestone-rules/', AdminMilestoneRuleListView.as_view()),
    path('admin/delivery/milestone-rules/<int:pk>/', AdminMilestoneRuleDetailView.as_view()),
    path('admin/delivery/earnings/', AdminDeliveryEarningsListView.as_view()),
    path('admin/delivery/payouts/', AdminPayoutListView.as_view()),
    path('admin/delivery/payouts/bulk-approve/', AdminBulkApprovePayoutsView.as_view()),
    path('admin/delivery/payouts/<int:pk>/approve/', AdminPayoutApproveView.as_view()),
    path('admin/delivery/payouts/<int:pk>/hold/', AdminPayoutHoldView.as_view()),
    path('admin/delivery/cod-outstanding/', AdminCodOutstandingView.as_view()),
    path('admin/delivery/cod/<int:agent_id>/mark-deposited/', AdminMarkCodDepositedView.as_view()),
    path('admin/delivery/surge/', AdminSurgeToggleView.as_view()),

    path('admin/restaurant-settlements/', AdminRestaurantSettlementListView.as_view()),
    path('admin/restaurant-settlements/<int:pk>/approve/', AdminRestaurantSettlementApproveView.as_view()),
    path('admin/restaurant-settlements/<int:pk>/hold/', AdminRestaurantSettlementHoldView.as_view()),
    path('admin/settlements/', AdminSettlementListView.as_view()),
    path('admin/settlements/generate/', AdminSettlementGenerateView.as_view()),
    path('admin/settlements/<int:pk>/mark-paid/', AdminSettlementMarkPaidView.as_view()),
    path('admin/payout-bank/<int:restaurant_id>/verify/', AdminPayoutBankVerifyView.as_view()),

    path('delivery-agent/register/send-email-otp/', DeliveryAgentRegisterSendEmailOTPView.as_view()),
    path('delivery-agent/register/verify-email/', DeliveryAgentRegisterVerifyEmailView.as_view()),
    path('delivery-agent/register/', PortalDeliveryAgentRegisterView.as_view()),
    path('delivery-agent/send-otp/', DeliveryAgentSendOTPView.as_view()),
    path('delivery-agent/verify-otp/', DeliveryAgentVerifyOTPView.as_view()),
    path('delivery-agent/me/', DeliveryAgentMeView.as_view()),
    path('delivery-agent/application/resubmit/', DeliveryAgentApplicationResubmitView.as_view()),
    path('delivery-agent/availability/', DeliveryAgentAvailabilityView.as_view()),
    path('delivery-agent/orders/', DeliveryAgentMyOrdersView.as_view()),

    path('admin/delivery-agents/', AdminDeliveryAgentListView.as_view()),
    path('admin/delivery-agents/unified/', AdminUnifiedDeliveryAgentListView.as_view()),
    path('admin/delivery-agents/unified/<str:unified_id>/approve/', AdminUnifiedDeliveryAgentApproveView.as_view()),
    path('admin/delivery-agents/unified/<str:unified_id>/reject/', AdminUnifiedDeliveryAgentRejectView.as_view()),
    path('admin/delivery-agents/<int:pk>/', AdminDeliveryAgentDetailView.as_view()),
    path('admin/delivery-agents/<int:pk>/approve/', AdminDeliveryAgentApproveView.as_view()),
    path('admin/delivery-agents/<int:pk>/reject/', AdminDeliveryAgentRejectView.as_view()),

    path('admin/area-admins/', AreaAdminListCreateView.as_view()),
    path('admin/area-admins/<int:pk>/', AreaAdminDetailView.as_view()),
    path('admin/geo/cities/', AdminGeoCitiesView.as_view()),
    path('admin/geo/areas/', AdminGeoAreasView.as_view()),

    path('admin/walkin-queues/', AdminWalkInQueueListView.as_view()),
    path('admin/tables/', AdminTableListView.as_view()),
    path('admin/reservations/', AdminReservationListView.as_view()),
    path('admin/reservations/<int:pk>/', AdminReservationUpdateView.as_view()),

    path(
        'reservations/branches/<int:branch_id>/available-tables/',
        PublicAvailableTablesView.as_view(),
    ),
    path(
        'reservations/branches/<int:branch_id>/reservation-setup/',
        PublicBranchReservationSetupView.as_view(),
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
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/reservations/summary/',
        BranchReservationSummaryView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/reservations/booking-load/',
        BranchReservationBookingLoadView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/reservations/time-slots/',
        BranchStaffTimeSlotsView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/reservations/<int:pk>/',
        BranchReservationUpdateView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/time-slots/',
        BranchTimeSlotListCreateView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/time-slots/seed-from-hours/',
        SeedTimeSlotsFromHoursView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/time-slots/<int:pk>/',
        BranchTimeSlotDetailView.as_view(),
    ),

    path('profile/', ProfileView.as_view()),
    path('profile/photo/', ProfilePhotoView.as_view()),
    path('profile/addresses/', CustomerAddressListCreateView.as_view()),
    path('profile/addresses/<int:pk>/', CustomerAddressDetailView.as_view()),
    path('profile/addresses/<int:pk>/set-default/', CustomerAddressSetDefaultView.as_view()),
    path('profile/vehicles/', CustomerVehicleListCreateView.as_view()),
    path('profile/vehicles/<int:pk>/', CustomerVehicleDetailView.as_view()),
    path('profile/vehicles/<int:pk>/set-default/', CustomerVehicleSetDefaultView.as_view()),
    path('loyalty/config/', CustomerLoyaltyConfigView.as_view()),
    path('loyalty/summary/', CustomerLoyaltySummaryView.as_view()),
    path('loyalty/preview-redemption/', LoyaltyRedemptionPreviewView.as_view()),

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
    path('restaurant/category-requests/', OwnerCategoryRequestListCreateView.as_view()),

    path('restaurants/my/', OwnerRestaurantListView.as_view()),
    path('restaurants/my/<int:pk>/', OwnerRestaurantDetailView.as_view()),
    path('restaurants/my/<int:pk>/stats/', OwnerRestaurantStatsView.as_view()),
    path('restaurants/my/<int:pk>/upload-image/', OwnerRestaurantImageUploadView.as_view()),
    path('restaurants/my/<int:restaurant_id>/settlements/', OwnerSettlementListView.as_view()),

    path('owner/settlements/', OwnerSettlementApiListView.as_view()),
    path('owner/settlements/<int:pk>/', OwnerSettlementDetailView.as_view()),
    path('owner/payout-bank/', OwnerPayoutBankView.as_view()),
    path('owner/me/', OwnerMeView.as_view()),
    path('restaurants/my/<int:restaurant_id>/analytics/', OwnerAnalyticsView.as_view()),
    path('restaurants/my/<int:restaurant_id>/reviews/', OwnerReviewListView.as_view()),
    path(
        'restaurants/my/<int:restaurant_id>/reviews/<int:review_id>/reply/',
        OwnerReviewReplyView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/settings/upload-image/',
        RestaurantSettingsImageUploadView.as_view(),
        name='restaurant-settings-upload-image',
    ),
    path(
        'restaurants/my/<int:restaurant_id>/settings/',
        RestaurantSettingsView.as_view(),
        name='restaurant-settings',
    ),
    path('restaurants/my/<int:restaurant_id>/staff/', RestaurantStaffListCreateView.as_view()),
    path('restaurants/my/<int:restaurant_id>/staff/<int:pk>/', RestaurantStaffDetailView.as_view()),
    path(
        'restaurants/my/<int:restaurant_id>/staff/<int:pk>/pos-pin/',
        StaffPosPinManageView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/staff/<int:pk>/reset-password/',
        RestaurantStaffResetPasswordView.as_view(),
    ),
    path('restaurants/my/<int:restaurant_id>/branches/', OwnerBranchListCreateView.as_view()),
    path('restaurants/my/<int:restaurant_id>/deals/', OwnerDealListCreateView.as_view()),
    path('restaurants/my/<int:restaurant_id>/deals/<int:pk>/', OwnerDealDetailView.as_view()),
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
    path('kiosk/verify-pin/', KioskVerifyPinView.as_view()),
    path('kiosk/heartbeat/', KioskHeartbeatView.as_view()),
    path('kiosk/context/', KioskContextView.as_view()),
    path('kiosk/menu/', KioskMenuView.as_view()),
    path('kiosk/orders/', KioskOrderCreateView.as_view()),
    path('kiosk/payments/config/', KioskPaymentConfigView.as_view()),
    path('kiosk/payments/initiate/', KioskPaymentInitiateView.as_view()),
    path('kiosk/payments/<uuid:session_id>/', KioskPaymentDetailView.as_view()),
    path('kiosk/payments/<uuid:session_id>/acknowledge/', KioskPaymentAcknowledgeView.as_view()),
    path('kiosk/payments/<uuid:session_id>/verify/', KioskPaymentVerifyView.as_view()),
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
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/kds/orders/<int:pk>/bump/',
        KdsOrderBumpView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/kds/orders/<int:pk>/status/',
        KdsOrderStatusView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/kds/items/<int:item_id>/status/',
        KdsItemStatusView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/kds/aggregate/',
        KdsAggregateView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/kds/batches/<int:batch_id>/start-prep/',
        KdsBatchStartPrepView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/kds/batches/<int:batch_id>/mark-ready/',
        KdsBatchMarkReadyView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/kds/menu-items/unavailable/',
        KdsUnavailableMenuItemsView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/kds/menu-items/<int:menu_item_id>/eighty-six/',
        KdsMenuItemEightySixView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/kds/menu-items/<int:menu_item_id>/restock/',
        KdsMenuItemRestockView.as_view(),
    ),

    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/walkin/',
        BranchWalkInQueueView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/walkin/available-tables/',
        BranchWalkInAvailableTablesView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/walkin/<int:pk>/action/',
        WalkInQueueActionView.as_view(),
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
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/settings/',
        BranchSettingsView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/drive-through/settings/',
        DriveThroughSettingsView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/drive-through/queue/',
        OwnerDriveThroughQueueView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/drive-through/queue/<int:order_id>/action/',
        OwnerDriveThroughQueueActionView.as_view(),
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
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/staff-orders/',
        BranchStaffOrdersListView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/pos/drive-through/queue/',
        PosDriveThroughQueueView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/pos/drive-through/search/',
        PosDriveThroughSearchView.as_view(),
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
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/live-orders/',
        BranchLiveOrdersListView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/delivery-orders/',
        BranchDeliveryOrdersListView.as_view(),
    ),
    path(
        'restaurants/my/<int:restaurant_id>/branches/<int:branch_id>/delivery-orders/<int:pk>/status/',
        DeliveryOrderStatusUpdateView.as_view(),
    ),

    path('table/<uuid:token>/', PublicTableResolveView.as_view()),
    path('table/<uuid:token>/call-waiter/', PublicTableCallWaiterView.as_view()),
    path('table/<uuid:token>/order/', PublicTableOrderCreateView.as_view()),
    path('table/<uuid:token>/orders/<str:order_number>/', PublicTableOrderStatusView.as_view()),
    path('public/qr/resolve/', PublicQrResolveView.as_view()),

    path('public/walkin/<uuid:walkin_qr_token>/branch/', PublicWalkInBranchView.as_view()),
    path('walkin/<int:branch_id>/join/', PublicWalkInJoinView.as_view()),
    path('walkin/status/<uuid:token>/', PublicWalkInStatusView.as_view()),
    path('walkin/status/<uuid:token>/cancel/', PublicWalkInCancelView.as_view()),
    path('walkin/status/<uuid:token>/seat/', PublicWalkInSeatView.as_view()),

    path('notifications/', NotificationListView.as_view()),
    path('notifications/<int:pk>/read/', NotificationMarkReadView.as_view()),
    path('notifications/read-all/', NotificationMarkAllReadView.as_view()),

    # Catalog: platform categories, food items, curated restaurants
    path('categories/', FoodCategoryListCreateView.as_view()),
    path('categories/<int:pk>/usage/', FoodCategoryUsageView.as_view()),  # pre-delete usage check
    path('categories/<int:pk>/', FoodCategoryDetailView.as_view()),

    path('admin/category-requests/', AdminCategoryRequestListView.as_view()),
    path('admin/category-requests/<int:pk>/approve/', AdminCategoryRequestApproveView.as_view()),
    path('admin/category-requests/<int:pk>/reject/', AdminCategoryRequestRejectView.as_view()),

    # Platform GST tax engine (admin)
    path('admin/tax-categories/', TaxCategoryListCreateView.as_view()),
    path('admin/tax-categories/<int:pk>/', TaxCategoryDetailView.as_view()),
    path('admin/tax-categories/<int:category_id>/versions/', TaxCategoryVersionListCreateView.as_view()),
    path('admin/tax-versions/<int:pk>/', TaxCategoryVersionDetailView.as_view()),
    path('admin/food-category-tax-mappings/', FoodCategoryTaxMappingView.as_view()),
    path('admin/food-category-tax-mappings/<int:pk>/', FoodCategoryTaxMappingView.as_view()),
    path('admin/tax-report/', TaxCollectedReportView.as_view()),
    path('admin/platform-gstin/', PlatformGstinConfigView.as_view()),
    path('admin/platform-tax-default/', PlatformTaxSettingView.as_view()),
    path('admin/orders/<int:order_id>/tax-refund/', AdminOrderTaxRefundView.as_view()),

    # Offers (restaurant owner + public validate/list)
    path('offers/', OfferListCreateView.as_view()),
    path('offers/generate-code/', OfferGenerateCodeView.as_view()),
    path('offers/<int:pk>/', OfferDetailView.as_view()),
    path('offers/<int:pk>/toggle/', OfferToggleActiveView.as_view()),
    path('offers/<str:code>/validate/', OfferValidateView.as_view()),
    path('menu-items/', RestaurantMenuItemsListView.as_view()),

    # Platform marketing (public customer)
    path('platform/banners/', PublicPlatformBannerListView.as_view()),
    path('platform/banners/experiment/', PublicMarketingExperimentAssignmentView.as_view()),
    path('platform/banners/events/', PublicMarketingBannerEventView.as_view()),
    path('platform/offers/', PublicPlatformOfferListView.as_view()),

    # Customer: Public restaurant endpoints (legacy detail/menu; listing uses public_api)
    path('restaurants/<slug:slug>/deals/', PublicRestaurantDealListView.as_view()),
    path('restaurants/<slug:slug>/', PublicRestaurantDetailView.as_view()),
    path('restaurants/<slug:slug>/branches/<int:branch_id>/menu/', PublicBranchMenuView.as_view()),
    path('branches/<int:branch_id>/drive-through/options/', PublicDriveThroughOptionsView.as_view()),
    path('branches/<int:branch_id>/drive-through/queue-status/', PublicDriveThroughQueueStatusView.as_view()),

    # Customer: Checkout payments (Razorpay)
    path('checkout/payments/config/', CheckoutPaymentConfigView.as_view()),
    path('checkout/payments/initiate/', CheckoutPaymentInitiateView.as_view()),
    path('checkout/payments/verify/', CheckoutPaymentVerifyView.as_view()),
    path('checkout/payments/reconcile/', CheckoutPaymentReconcileView.as_view()),
    path('checkout/payments/<uuid:session_id>/status/', CheckoutPaymentStatusView.as_view()),

    # Customer: Cart
    path('cart/', CartView.as_view()),
    path('cart/add/', CartAddView.as_view()),
    path('cart/items/<int:item_id>/', CartItemUpdateView.as_view()),
    path('cart/clear/', CartClearView.as_view()),
    path('tax/preview/', TaxPreviewView.as_view()),

    # Customer: Favorites
    path('favorites/', RestaurantFavoriteListCreateView.as_view()),
    path('favorites/<int:restaurant_id>/', RestaurantFavoriteDetailView.as_view()),

    # Customer: Orders
    path('orders/takeaway/', CreateTakeawayOrderView.as_view()),
    path('orders/pos/', PosOrderCreateView.as_view()),
    path('orders/pos/held/', PosHeldOrdersListView.as_view()),
    path('orders/pos/<int:pk>/discount/', PosOrderDiscountView.as_view()),
    path('orders/pos/<int:pk>/hold/', PosOrderHoldView.as_view()),
    path('orders/pos/<int:pk>/recall/', PosOrderRecallView.as_view()),
    path('orders/pos/<int:pk>/transfer-table/', PosOrderTransferTableView.as_view()),
    path('orders/pos/<int:pk>/pay/', PosOrderPayView.as_view()),
    path('orders/<int:pk>/cancel/', PosOrderCancelView.as_view()),
    path('orders/<int:pk>/amend/', PosOrderAmendView.as_view()),
    path('orders/<int:pk>/split-bills/', OrderSplitBillsView.as_view()),
    path('orders/<int:pk>/status/', PosOrderStatusView.as_view()),
    path('orders/<int:pk>/bill/', OrderGenerateBillView.as_view()),
    path('bills/<int:pk>/payments/', BillPaymentsView.as_view()),
    path('bills/<int:pk>/payments/<int:payment_id>/', BillPaymentDetailView.as_view()),
    path('split-bills/<int:pk>/payments/', SplitBillPaymentsView.as_view()),
    path('split-bills/<int:pk>/payments/<int:payment_id>/', SplitBillPaymentDetailView.as_view()),
    path('orders/<int:pk>/', PosOrderUpdateView.as_view()),
    path('orders/drive-through/', CreateDriveThroughOrderView.as_view()),
    path('orders/<str:order_number>/im-here/', CustomerImHereView.as_view()),
    path('orders/my/', CustomerMyOrdersView.as_view()),
    path('orders/my/<int:pk>/', CustomerMyOrderDetailView.as_view()),
    path('orders/my/<int:pk>/cancel/', CustomerMyOrderCancelView.as_view()),
    path('orders/my/<int:pk>/review/', CustomerOrderReviewView.as_view()),
    path('customer/support/tickets/', CustomerSupportTicketListCreateView.as_view()),
    path('customer/support/tickets/<int:pk>/', CustomerSupportTicketDetailView.as_view()),
    path('customer/support/tickets/<int:pk>/reply/', CustomerSupportTicketReplyView.as_view()),
    path('orders/active/', ActiveOrderView.as_view()),
    path('orders/track/<str:order_number>/', TrackOrderView.as_view()),
    path('orders/<str:order_number>/tip/', CustomerDeliveryTipView.as_view()),
    path('orders/', OrderListView.as_view()),
    path('orders/place/', PlaceOrderView.as_view()),
    path('orders/<str:order_number>/', OrderDetailView.as_view()),
    path('orders/<str:order_number>/cancel/', CancelOrderView.as_view()),
]
