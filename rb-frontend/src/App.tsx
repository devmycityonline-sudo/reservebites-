import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { BrowserRouter, Navigate, Outlet, Route, Routes } from "react-router-dom";
import { SESSION_RESET_EVENT } from "@/lib/sessionReset";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { ConfirmDialogProvider } from "@/components/ui/ConfirmDialog";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/context/AuthContext";
import { AuthModalProvider } from "@/context/AuthModalContext";
import { LocationProvider } from "@/components/location/LocationContext";
import { CartProvider } from "@/components/cart/CartContext";
import { ModeSwitchGuardProvider } from "@/hooks/useModeSwitchGuard";
import { ActiveOrderProvider } from "@/context/ActiveOrderContext";
import AdminRequireAuth from "@/components/auth/AdminRequireAuth";
import AdminRequireAreaAdmin from "@/components/auth/AdminRequireAreaAdmin";
import AdminRequirePermission from "@/components/auth/AdminRequirePermission";
import AdminRequireSuperAdmin from "@/components/auth/AdminRequireSuperAdmin";
import DeliveryRequireAuth from "@/components/auth/DeliveryRequireAuth";
import CustomerRequireAuth from "@/components/auth/CustomerRequireAuth";
import OwnerRequireAuth from "@/components/auth/OwnerRequireAuth";
import { OwnerPanelProvider } from "@/context/OwnerPanelContext";
import PosAccessGuard from "@/components/auth/PosAccessGuard";
import SaasLiveOpsGuard from "@/components/auth/SaasLiveOpsGuard";
import SaasFeatureGuard from "@/components/auth/SaasFeatureGuard";
import SiteAccessGate from "@/components/auth/SiteAccessGate";
import ScrollToTop from "@/components/layout/ScrollToTop";
import ErrorBoundary from "@/components/ErrorBoundary";
import Checkout from "./pages/Checkout";
import PickupTracking from "./pages/PickupTracking";

// User pages
import Index from "./pages/Index";
import NotFound from "./pages/NotFound";
import RestaurantListing from "./pages/RestaurantListing";
import RestaurantDetail from "./pages/RestaurantDetail";
import RestaurantOffersPage from "./pages/RestaurantOffersPage";
import MarketplaceOffersPage from "./pages/MarketplaceOffersPage";
import Onboarding from "./pages/Onboarding";
import Cart from "./pages/Cart";
import OrderTracking from "./pages/OrderTracking";
import OrderHistory from "./pages/OrderHistory";
import SupportTickets from "./pages/SupportTickets";
import OrderDetail from "./pages/OrderDetail";
import Reservations from "./pages/Reservations";
import ReservationDetail from "./pages/ReservationDetail";
import Profile from "./pages/Profile";
import MyReviews from "./pages/MyReviews";
import SavedRestaurants from "./pages/SavedRestaurants";
import Delivery from "./pages/Delivery";
import Takeaway from "./pages/Takeaway";
import DineIn from "./pages/DineIn";
import DineCollection from "./pages/DineCollection";
import DriveThrough from "./pages/DriveThrough";
import RestaurantReserve from "./pages/RestaurantReserve";
import RestaurantTakeaway from "./pages/RestaurantTakeaway";
import RestaurantDriveThrough from "./pages/RestaurantDriveThrough";
import SearchPage from "./pages/SearchPage";
import CategoryPage from "./pages/CategoryPage";
import AboutPage from "./pages/AboutPage";
import CareersPage from "./pages/CareersPage";
import BlogPage from "./pages/BlogPage";
import HelpCenterPage from "./pages/HelpCenterPage";
import SitemapPage from "./pages/SitemapPage";
import PrivacyPolicyPage from "./pages/PrivacyPolicyPage";
import TermsOfServicePage from "./pages/TermsOfServicePage";

// Delivery agent panel
import DeliveryAgentHome from "./pages/delivery-agent/DeliveryAgentHome";
import DeliveryAgentHistory from "./pages/delivery-agent/DeliveryAgentHistory";
import DeliveryAgentEarnings from "./pages/delivery-agent/DeliveryAgentEarnings";
import DeliveryAgentProfile from "./pages/delivery-agent/DeliveryAgentProfile";

// Restaurant staff panel
import RestaurantStaffHome from "./pages/restaurant-staff/RestaurantStaffHome";
import RestaurantStaffLiveOrders from "./pages/restaurant-staff/RestaurantStaffLiveOrders";
import RestaurantStaffMenuManagement from "./pages/restaurant-staff/RestaurantStaffMenuManagement";
import RestaurantStaffTables from "./pages/restaurant-staff/RestaurantStaffTables";
import RestaurantStaffReservations from "./pages/restaurant-staff/RestaurantStaffReservations";
import RestaurantStaffTakeaway from "./pages/restaurant-staff/RestaurantStaffTakeaway";

import RestaurantStaffOrders from "./pages/restaurant-staff/RestaurantStaffOrders";

import StaffWalkInQueue from "./pages/restaurant-staff/StaffWalkInQueue";

import StaffLogin from "./pages/staff/StaffLogin";
import StaffLoginInvalid from "./pages/staff/StaffLoginInvalid";
import StaffRequireAuth from "./components/guards/StaffRequireAuth";
import StaffModuleRouteGuard from "./components/guards/StaffModuleRouteGuard";
import { StaffPermissionProvider } from "./contexts/StaffPermissionContext";
import { StaffRealtimeProvider } from "./contexts/StaffRealtimeContext";

// Restaurant owner panel
import OwnerDashboard from "./pages/restaurant-panel/OwnerDashboard";
import OwnerLiveOrders from "./pages/restaurant-panel/OwnerLiveOrders";
import OwnerAllOrders from "./pages/restaurant-panel/OwnerAllOrders";
import OwnerMenuManagement from "./pages/restaurant-panel/OwnerMenuManagement";
import OwnerTables from "./pages/restaurant-panel/OwnerTables";
import OwnerReservations from "./pages/restaurant-panel/OwnerReservations";
import OwnerPickup from "./pages/restaurant-panel/OwnerPickup";
import OwnerDriveThroughSettings from "./pages/restaurant-panel/OwnerDriveThroughSettings";
import OwnerDriveThroughQueue from "./pages/restaurant-panel/OwnerDriveThroughQueue";
import OwnerWalkInQueue from "./pages/restaurant-panel/OwnerWalkInQueue";
import OwnerAnalytics from "./pages/restaurant-panel/OwnerAnalytics";
import OwnerReviews from "./pages/restaurant-panel/OwnerReviews";
import OwnerOffers from "./pages/restaurant-panel/OwnerOffers";
import OwnerOfferForm from "./pages/restaurant-panel/OwnerOfferForm";
import OwnerDeals from "./pages/restaurant-panel/OwnerDeals";
import OwnerDealForm from "./pages/restaurant-panel/OwnerDealForm";
import OwnerSettings from "./pages/restaurant-panel/OwnerSettings";
import OwnerSettlements from "./pages/restaurant-panel/OwnerSettlements";
import OwnerBillingOverview from "./pages/restaurant-panel/OwnerBillingOverview";
import OwnerAccount from "./pages/restaurant-panel/OwnerAccount";
import OwnerPlans from "./pages/restaurant-panel/OwnerPlans";
import OwnerBranchAddons from "./pages/restaurant-panel/OwnerBranchAddons";
import OwnerDeviceUsage from "./pages/restaurant-panel/OwnerDeviceUsage";
import OwnerBillingHistory from "./pages/restaurant-panel/OwnerBillingHistory";
import OwnerBillingCheckout from "./pages/restaurant-panel/OwnerBillingCheckout";
import OwnerStaffManagement from "./pages/restaurant-panel/OwnerStaffManagement";
import OwnerRestaurantsManagement from "./pages/restaurant-panel/OwnerRestaurantsManagement";
import OwnerBranchForm from "./pages/restaurant-panel/OwnerBranchForm";
import OwnerAddMenuItem from "./pages/restaurant-panel/OwnerAddMenuItem";
import OwnerAddTable from "./pages/restaurant-panel/OwnerAddTable";
import OwnerAddStaff from "./pages/restaurant-panel/OwnerAddStaff";
import OwnerEditStaff from "./pages/restaurant-panel/OwnerEditStaff";
import StockPage from "./pages/restaurant-panel/inventory/StockPage";
import PurchasingPage from "./pages/restaurant-panel/inventory/PurchasingPage";
import StockTransfersPage from "./pages/restaurant-panel/inventory/StockTransfersPage";
import StockAuditsPage from "./pages/restaurant-panel/inventory/StockAuditsPage";
import StaffInventoryPage from "./pages/restaurant-staff/inventory/StaffInventoryPage";

// Admin pages
import  AdminDashboard from "./pages/admin/AdminDashboard";
import AreaAdminDashboard from "./pages/admin/AreaAdminDashboard";
import AdminUsers from "./pages/admin/AdminUsers";
import AdminRestaurants from "./pages/admin/AdminRestaurants";
import AdminOrders from "./pages/admin/AdminOrders";
import AdminBookings from "./pages/admin/AdminBookings";
import AdminQueue from "./pages/admin/AdminQueue";
import AdminTables from "./pages/admin/AdminTables";
import AdminAnalytics from "./pages/admin/AdminAnalytics";
import AdminFinancials from "./pages/admin/AdminFinancials";
import AdminSettlements from "./pages/admin/AdminSettlements";
import AdminAgents from "./pages/admin/AdminAgents";
import AdminDeliveryAgentDetail from "./pages/admin/AdminDeliveryAgentDetail";
import AdminMarketing from "./pages/admin/AdminMarketing";
import AdminCoupons from "./pages/admin/AdminCoupons";
import AdminSupport from "./pages/admin/AdminSupport";
import AdminOwnerChatbotTickets from "./pages/admin/AdminOwnerChatbotTickets";
import AdminSettings from "./pages/admin/AdminSettings";
import AdminDeviceAllocations from "./pages/admin/AdminDeviceAllocations";
import AdminSaasBilling from "./pages/admin/AdminSaasBilling";
import AdminSaasPlanForm from "./pages/admin/AdminSaasPlanForm";
import AdminSaasAddonForm from "./pages/admin/AdminSaasAddonForm";
import AdminSaasOfferForm from "./pages/admin/AdminSaasOfferForm";
import AdminProfile from "./pages/admin/AdminProfile";
import AdminLoyalty from "./pages/admin/AdminLoyalty";
import AdminDeliveryEarnings from "./pages/admin/AdminDeliveryEarnings";
import AdminRestaurantDetail from "./pages/admin/AdminRestaurantDetail";
import AdminIncompleteDraftDetail from "./pages/admin/AdminIncompleteDraftDetail";
import AdminAddOfferBanner from "./pages/admin/AdminAddOfferBanner";
import AdminAddDeliveryAgent from "./pages/admin/AdminAddDeliveryAgent";
import AdminAddRestaurant from "./pages/admin/AdminAddRestaurant";
import AdminRoles from "./pages/admin/AdminRoles";
import AdminAreaAdmins from "@/pages/admin/AdminAreaAdmins";
import AdminCategories from "@/pages/admin/AdminCategories";
import AdminTax from "@/pages/admin/AdminTax";
import AdminBranchMenus from "@/pages/admin/AdminBranchMenus";
import AdminCatalogRestaurants from "@/pages/admin/AdminCatalogRestaurants";
import AdminFoodItems from "@/pages/admin/AdminFoodItems";
import AdminPermissions from "./pages/admin/AdminPermissions";
import AdminLogin from "./pages/admin/AdminLogin";
import RestaurantHome from "./pages/restaurant/RestaurantHome";
import RestaurantLogin from "./pages/restaurant/RestaurantLogin";
import RestaurantRegister from "./pages/restaurant/RestaurantRegister";
import RestaurantApplicationStatus from "./pages/restaurant/RestaurantApplicationStatus";
import RestaurantApplicationView from "./pages/restaurant/RestaurantApplicationView";
import DeliveryAgentLandingPage from "./pages/delivery-agent-portal/DeliveryAgentLandingPage";
import DeliveryAgentRegisterPage from "./pages/delivery-agent-portal/DeliveryAgentRegisterPage";
import DeliveryAgentLoginPage from "./pages/delivery-agent-portal/DeliveryAgentLoginPage";
import DeliveryAgentDashboardPage from "./pages/delivery-agent-portal/DeliveryAgentDashboardPage";
import POS from "./pages/pos/POS";
import KioskApp from "./pages/kiosk/Kiosk";
import KioskSetup from "./pages/kiosk/KioskSetup";
import GoogleCallback from "./pages/auth/GoogleCallback";
import TableOrderPage from "./pages/table/TableOrderPage";
import WalkInJoinPage from "./pages/walkin/WalkInJoinPage";
import WalkInStatusPage from "./pages/walkin/WalkInStatusPage";

const App = () => {
  const [queryClient] = useState(
      () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            refetchOnWindowFocus: true,
            staleTime: 5_000,
          },
        },
      }),
  );

  // Staff/kiosk login clearAllBrowserSessions() when AuthProvider isn't in the call path.
  useEffect(() => {
    const onSessionReset = () => {
      queryClient.clear();
    };
    window.addEventListener(SESSION_RESET_EVENT, onSessionReset);
    return () => window.removeEventListener(SESSION_RESET_EVENT, onSessionReset);
  }, [queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      <ConfirmDialogProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <ScrollToTop />
          <SiteAccessGate>
          <AuthProvider>
          <AuthModalProvider>
          <LocationProvider>
          <CartProvider>
          <ModeSwitchGuardProvider>
          <ActiveOrderProvider>
            <ErrorBoundary>
            <Routes>
              <Route path="/login" element={<Navigate to="/" replace />} />
              <Route path="/signup" element={<Navigate to="/" replace />} />
              <Route path="/verify" element={<Navigate to="/" replace />} />
              <Route path="/otp" element={<Navigate to="/" replace />} />
              <Route path="/auth/google/callback" element={<GoogleCallback />} />

              {/* Auth portals */}
              <Route path="/restaurant" element={<RestaurantHome />} />
              <Route path="/restaurant/register" element={<RestaurantRegister />} />
              <Route path="/restaurant/register/details" element={<Navigate to="/restaurant/register" replace />} />
              <Route path="/restaurant/login" element={<RestaurantLogin />} />
              <Route path="/restaurant/application" element={<RestaurantApplicationStatus />} />
              <Route path="/restaurant/application/view" element={<RestaurantApplicationView />} />
              <Route path="/restaurant/register/apply" element={<Navigate to="/restaurant/register" replace />} />
              <Route path="/restaurant/register/success" element={<Navigate to="/restaurant/register" replace />} />
              <Route path="/restaurant/:slug/select-branch" element={<Navigate to="/restaurant-panel" replace />} />
              <Route
                path="/restaurant/:slug/branch/:branch_code/dashboard"
                element={<Navigate to="/restaurant-panel" replace />}
              />
              <Route path="/delivery/login" element={<Navigate to="/delivery-agent/login" replace />} />
              <Route path="/delivery/register" element={<Navigate to="/delivery-agent/register" replace />} />
              <Route path="/delivery/dashboard" element={<Navigate to="/delivery-agent/home" replace />} />
              <Route path="/delivery-agent/register" element={<DeliveryAgentRegisterPage />} />
              <Route
                path="/delivery-agent/application/edit"
                element={(
                  <DeliveryRequireAuth>
                    <DeliveryAgentRegisterPage mode="resubmit" />
                  </DeliveryRequireAuth>
                )}
              />
              <Route path="/delivery-agent/login" element={<DeliveryAgentLoginPage />} />
              <Route path="/delivery-agent/dashboard" element={<DeliveryAgentDashboardPage />} />
              <Route path="/delivery-agent" element={<DeliveryAgentLandingPage />} />
              <Route path="/admin/login" element={<AdminLogin />} />

              {/* User */}
              <Route path="/" element={<Index />} />
              <Route path="/restaurants" element={<RestaurantListing />} />
              <Route path="/restaurant/:id" element={<RestaurantDetail />} />
              <Route path="/restaurant/:id/offers" element={<RestaurantOffersPage />} />
              <Route path="/restaurant/:id/reserve" element={<RestaurantReserve />} />
              <Route path="/restaurant/:id/takeaway" element={<RestaurantTakeaway />} />
              <Route path="/restaurant/:id/drive-through" element={<RestaurantDriveThrough />} />
              <Route path="/cart" element={<Cart />} />
              <Route path="/order-tracking/:id" element={<OrderTracking />} />
              <Route path="/orders" element={<CustomerRequireAuth><OrderHistory /></CustomerRequireAuth>} />
              <Route path="/orders/:id" element={<CustomerRequireAuth><OrderDetail /></CustomerRequireAuth>} />
              <Route path="/support-tickets" element={<CustomerRequireAuth><SupportTickets /></CustomerRequireAuth>} />
              <Route path="/reservations" element={<CustomerRequireAuth><Reservations /></CustomerRequireAuth>} />
              <Route path="/reservations/:id" element={<CustomerRequireAuth><ReservationDetail /></CustomerRequireAuth>} />
              <Route path="/profile" element={<CustomerRequireAuth><Profile /></CustomerRequireAuth>} />
              <Route path="/reviews" element={<CustomerRequireAuth><MyReviews /></CustomerRequireAuth>} />
              <Route path="/saved" element={<CustomerRequireAuth><SavedRestaurants /></CustomerRequireAuth>} />
              <Route path="/onboarding" element={<CustomerRequireAuth><Onboarding /></CustomerRequireAuth>} />
              {/* Order-mode hubs: navigating BETWEEN these with a non-empty cart must go through
                  ModeNavLink / requestNavigateToMode (useModeSwitchGuard) — raw <Link> or
                  navigate() bypasses the clear-cart confirm and will quietly regress QA. */}
              <Route path="/offers" element={<MarketplaceOffersPage />} />
              <Route path="/delivery" element={<Delivery />} />
              <Route path="/takeaway" element={<Takeaway />} />
              <Route path="/dine-in" element={<DineIn />} />
              <Route path="/dine-in/collections/:collectionId" element={<DineCollection />} />
              <Route path="/drive-through" element={<DriveThrough />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/careers" element={<CareersPage />} />
              <Route path="/blog" element={<BlogPage />} />
              <Route path="/help" element={<HelpCenterPage />} />
              <Route path="/sitemap" element={<SitemapPage />} />
              <Route path="/privacy" element={<PrivacyPolicyPage />} />
              <Route path="/terms" element={<TermsOfServicePage />} />
              <Route path="/search" element={<SearchPage />} />
              <Route path="/category/:slug" element={<CategoryPage />} />
              <Route path="/checkout" element={<Checkout />} />
              <Route path="/pickup-tracking/:id" element={<PickupTracking />} />
              <Route path="/table/:token" element={<TableOrderPage />} />
              <Route path="/walkin/:branchToken" element={<WalkInJoinPage />} />
              <Route path="/walkin/status/:token" element={<WalkInStatusPage />} />

              {/* Delivery Agent Panel */}
              <Route path="/delivery-agent/home" element={<DeliveryRequireAuth><DeliveryAgentHome /></DeliveryRequireAuth>} />
              <Route path="/delivery-agent/history" element={<DeliveryRequireAuth><DeliveryAgentHistory /></DeliveryRequireAuth>} />
              <Route path="/delivery-agent/earnings" element={<DeliveryRequireAuth><DeliveryAgentEarnings /></DeliveryRequireAuth>} />
              <Route path="/delivery-agent/profile" element={<DeliveryRequireAuth><DeliveryAgentProfile /></DeliveryRequireAuth>} />

              {/* Restaurant Staff Panel */}
              <Route path="/restaurant-staff/invalid" element={<StaffLoginInvalid />} />
              <Route
                path="/restaurant-staff/:restaurantSlug/:branchCode/login"
                element={<StaffLogin />}
              />
              <Route
                element={
                  <ErrorBoundary>
                    <Outlet />
                  </ErrorBoundary>
                }
              >
              <Route
                element={
                  <StaffPermissionProvider>
                    <StaffRequireAuth />
                  </StaffPermissionProvider>
                }
              >
                <Route element={<StaffRealtimeProvider />}>
                <Route element={<StaffModuleRouteGuard />}>
                  <Route path="/restaurant-staff" element={<RestaurantStaffHome />} />
                  <Route path="/restaurant-staff/live-orders" element={<SaasLiveOpsGuard><SaasFeatureGuard feature="kds"><RestaurantStaffLiveOrders /></SaasFeatureGuard></SaasLiveOpsGuard>} />
                  <Route path="/restaurant-staff/menu" element={<RestaurantStaffMenuManagement />} />
                  <Route path="/restaurant-staff/tables" element={<RestaurantStaffTables />} />
                  <Route path="/restaurant-staff/walkin" element={<StaffWalkInQueue />} />
                  <Route path="/restaurant-staff/reservations" element={<RestaurantStaffReservations />} />
                  <Route path="/restaurant-staff/takeaway" element={<RestaurantStaffTakeaway />} />
                  <Route path="/restaurant-staff/orders" element={<RestaurantStaffOrders />} />
                  <Route path="/restaurant-staff/inventory" element={<StaffInventoryPage />} />
                </Route>
                </Route>
              </Route>
              </Route>

              <Route path="/delivery-agent-panel" element={<Navigate to="/delivery-agent" replace />} />
              <Route path="/agent-panel" element={<Navigate to="/delivery-agent" replace />} />
              <Route path="/restaurant-panel/delivery" element={<Navigate to="/delivery-agent" replace />} />

              {/* Restaurant Owner Panel */}

              <Route
                element={
                  <ErrorBoundary>
                    <Outlet />
                  </ErrorBoundary>
                }
              >
              <Route element={<OwnerRequireAuth />}>
              <Route element={<OwnerPanelProvider />}>
                <Route path="/restaurant-panel" element={<OwnerDashboard />} />
                <Route path="/restaurant-panel/branches" element={<OwnerRestaurantsManagement />} />
                <Route path="/restaurant-panel/branches/add" element={<OwnerBranchForm />} />
                <Route path="/restaurant-panel/branches/:branchId/edit" element={<OwnerBranchForm />} />
                <Route path="/restaurant-panel/restaurants" element={<Navigate to="/restaurant-panel/branches" replace />} />
                <Route path="/restaurant-panel/restaurants/:restaurantId/branches" element={<Navigate to="/restaurant-panel/branches" replace />} />
                <Route path="/restaurant-panel/restaurants/add" element={<Navigate to="/restaurant-panel/branches" replace />} />
                <Route path="/restaurant-panel/restaurants/branches" element={<Navigate to="/restaurant-panel/branches" replace />} />
                <Route path="/restaurant-panel/restaurants/branches/add" element={<Navigate to="/restaurant-panel/branches" replace />} />
                <Route path="/restaurant-panel/orders/all" element={<OwnerAllOrders />} />
                <Route path="/restaurant-panel/orders" element={<SaasLiveOpsGuard><SaasFeatureGuard feature="kds"><OwnerLiveOrders /></SaasFeatureGuard></SaasLiveOpsGuard>} />
                <Route path="/restaurant-panel/menu" element={<OwnerMenuManagement />} />
                <Route path="/restaurant-panel/inventory" element={<StockPage />} />
                <Route path="/restaurant-panel/inventory/purchasing" element={<PurchasingPage />} />
                <Route path="/restaurant-panel/inventory/transfers" element={<StockTransfersPage />} />
                <Route path="/restaurant-panel/inventory/audits" element={<StockAuditsPage />} />
                <Route path="/restaurant-panel/inventory/items" element={<Navigate to="/restaurant-panel/inventory?tab=items" replace />} />
                <Route path="/restaurant-panel/inventory/transactions" element={<Navigate to="/restaurant-panel/inventory?tab=history" replace />} />
                <Route path="/restaurant-panel/inventory/purchase-requests" element={<Navigate to="/restaurant-panel/inventory/purchasing?tab=requests" replace />} />
                <Route path="/restaurant-panel/inventory/vendors" element={<Navigate to="/restaurant-panel/inventory/purchasing?tab=vendors" replace />} />
                <Route path="/restaurant-panel/inventory/purchase-orders" element={<Navigate to="/restaurant-panel/inventory/purchasing?tab=orders" replace />} />
                <Route path="/restaurant-panel/inventory/po-variance" element={<Navigate to="/restaurant-panel/inventory/purchasing?tab=received" replace />} />
                <Route path="/restaurant-panel/tables" element={<OwnerTables />} />
                <Route path="/restaurant-panel/walkin" element={<OwnerWalkInQueue />} />
                <Route path="/restaurant-panel/reservations" element={<OwnerReservations />} />
                <Route path="/restaurant-panel/pickup" element={<OwnerPickup />} />
                <Route path="/restaurant-panel/drive-through/settings" element={<OwnerDriveThroughSettings />} />
                <Route path="/restaurant-panel/drive-through/queue" element={<OwnerDriveThroughQueue />} />
                <Route path="/restaurant-panel/analytics" element={<OwnerAnalytics />} />
                <Route path="/restaurant-panel/settlements" element={<OwnerSettlements />} />
                <Route path="/restaurant-panel/account" element={<OwnerAccount />} />
                <Route path="/restaurant-panel/billing" element={<OwnerBillingOverview />} />
                <Route path="/restaurant-panel/billing/overview" element={<Navigate to="/restaurant-panel/billing" replace />} />
                <Route path="/restaurant-panel/billing/plans" element={<OwnerPlans />} />
                <Route path="/restaurant-panel/billing/addons" element={<OwnerBranchAddons />} />
                <Route path="/restaurant-panel/billing/devices" element={<OwnerDeviceUsage />} />
                <Route path="/restaurant-panel/billing/checkout" element={<OwnerBillingCheckout />} />
                <Route path="/restaurant-panel/billing/history" element={<OwnerBillingHistory />} />
                <Route path="/restaurant-panel/reviews" element={<OwnerReviews />} />
                <Route path="/restaurant-panel/offers" element={<OwnerOffers />} />
                <Route path="/restaurant-panel/offers/new" element={<OwnerOfferForm />} />
                <Route path="/restaurant-panel/offers/:id/edit" element={<OwnerOfferForm />} />
                <Route path="/restaurant-panel/deals" element={<OwnerDeals />} />
                <Route path="/restaurant-panel/deals/new" element={<OwnerDealForm />} />
                <Route path="/restaurant-panel/deals/:id/edit" element={<OwnerDealForm />} />
                <Route path="/restaurant-panel/staff" element={<OwnerStaffManagement />} />
                <Route path="/restaurant-panel/settings" element={<OwnerSettings />} />
                <Route path="/restaurant-panel/menu/add-item" element={<OwnerAddMenuItem />} />
                <Route path="/restaurant-panel/menu/add-category" element={<Navigate to="/restaurant-panel/menu" replace />} />
                <Route path="/restaurant-panel/offers/add" element={<Navigate to="/restaurant-panel/offers" replace />} />
                <Route path="/restaurant-panel/tables/add" element={<OwnerAddTable />} />
                <Route path="/restaurant-panel/staff/add" element={<OwnerAddStaff />} />
                <Route path="/restaurant-panel/staff/:staffId/edit" element={<OwnerEditStaff />} />
              </Route>
              </Route>
              </Route>

              {/* Legacy partner routes -> owner panel */}
              <Route path="/partner" element={<Navigate to="/restaurant-panel" replace />} />
              <Route path="/partner/menu" element={<Navigate to="/restaurant-panel/menu" replace />} />
              <Route path="/partner/orders" element={<Navigate to="/restaurant-panel/orders" replace />} />
              <Route path="/partner/reservations" element={<Navigate to="/restaurant-panel/reservations" replace />} />
              <Route path="/partner/analytics" element={<Navigate to="/restaurant-panel/analytics" replace />} />
              <Route path="/partner/settings" element={<Navigate to="/restaurant-panel/settings" replace />} />
              <Route path="/partner/staff" element={<Navigate to="/restaurant-panel/staff" replace />} />
              <Route path="/partner/tables" element={<Navigate to="/restaurant-panel/tables" replace />} />
              <Route path="/partner/offers" element={<Navigate to="/restaurant-panel/offers" replace />} />
              <Route path="/partner/pickup" element={<Navigate to="/restaurant-panel/pickup" replace />} />
              <Route path="/partner/settlements" element={<Navigate to="/restaurant-panel/settlements" replace />} />

              {/* Admin */}
              <Route
                element={
                  <ErrorBoundary>
                    <Outlet />
                  </ErrorBoundary>
                }
              >
              <Route element={<AdminRequireAuth />}>
                <Route element={<AdminRequireSuperAdmin />}>
                  <Route path="/admin" element={<AdminDashboard />} />
                  <Route path="/admin/settings" element={<AdminSettings />} />
                  <Route path="/admin/device-allocations" element={<AdminDeviceAllocations />} />
                  <Route path="/admin/saas-billing" element={<AdminSaasBilling />} />
                  <Route path="/admin/saas-billing/plans/new" element={<AdminSaasPlanForm />} />
                  <Route path="/admin/saas-billing/plans/:id/edit" element={<AdminSaasPlanForm />} />
                  <Route path="/admin/saas-billing/addons/new" element={<AdminSaasAddonForm />} />
                  <Route path="/admin/saas-billing/addons/:id/edit" element={<AdminSaasAddonForm />} />
                  <Route path="/admin/saas-billing/offers/new" element={<AdminSaasOfferForm />} />
                  <Route path="/admin/saas-billing/offers/:id/edit" element={<AdminSaasOfferForm />} />
                  <Route path="/admin/loyalty" element={<AdminLoyalty />} />
                  <Route path="/admin/area-admins" element={<AdminAreaAdmins />} />
                  <Route path="/admin/categories" element={<AdminCategories />} />
                  <Route path="/admin/tax" element={<AdminTax />} />
                  <Route path="/admin/branch-menus" element={<AdminBranchMenus />} />
                  <Route path="/admin/catalog/restaurants" element={<AdminCatalogRestaurants />} />
                  <Route path="/admin/catalog/food-items" element={<AdminFoodItems />} />
                  <Route path="/admin/roles" element={<AdminRoles />} />
                  <Route path="/admin/permissions" element={<AdminPermissions />} />
                </Route>
                <Route element={<AdminRequireAreaAdmin />}>
                  <Route path="/admin/area" element={<AreaAdminDashboard />} />
                </Route>
                <Route path="/admin/users" element={<AdminUsers />} />
                <Route path="/admin/profile" element={<AdminProfile />} />
                <Route element={<AdminRequireSuperAdmin />}>
                  <Route path="/admin/restaurants/add" element={<AdminAddRestaurant />} />
                </Route>
                <Route path="/admin/restaurants" element={<AdminRestaurants />} />
                <Route path="/admin/restaurants/pending" element={<AdminRestaurants />} />
                <Route path="/admin/restaurants/incomplete" element={<AdminRestaurants />} />
                <Route path="/admin/restaurants/incomplete/:draftId" element={<AdminIncompleteDraftDetail />} />
                <Route path="/admin/restaurants/branches" element={<AdminRestaurants />} />
                <Route path="/admin/restaurants/:restaurantId" element={<AdminRestaurantDetail />} />
                <Route path="/admin/orders" element={<AdminOrders />} />
                <Route path="/admin/bookings" element={<AdminBookings />} />
                <Route path="/admin/walkin-queues" element={<AdminQueue />} />
                <Route path="/admin/tables" element={<AdminTables />} />

                <Route element={<AdminRequireSuperAdmin />}>
                  <Route path="/admin/settlements" element={<AdminSettlements />} />
                  <Route path="/admin/delivery-earnings" element={<AdminDeliveryEarnings />} />
                </Route>

                <Route element={<AdminRequirePermission permission="financials.view" />}>
                  <Route path="/admin/financials" element={<AdminFinancials />} />
                </Route>

                <Route path="/admin/agents" element={<AdminAgents />} />
                <Route path="/admin/agents/:id" element={<AdminDeliveryAgentDetail />} />
                <Route element={<AdminRequirePermission permission="marketing.manage" />}>
                  <Route path="/admin/marketing" element={<AdminMarketing />} />
                  <Route path="/admin/marketing/add" element={<AdminAddOfferBanner />} />
                  <Route path="/admin/coupons" element={<AdminCoupons />} />
                </Route>
                <Route element={<AdminRequirePermission permission="analytics.view" />}>
                  <Route path="/admin/analytics" element={<AdminAnalytics />} />
                </Route>
                <Route element={<AdminRequirePermission permission="support.manage" />}>
                  <Route path="/admin/support" element={<AdminSupport />} />
                  <Route path="/admin/support-tickets" element={<AdminOwnerChatbotTickets />} />
                </Route>
                <Route path="/admin/agents/add" element={<AdminAddDeliveryAgent />} />
              </Route>
              </Route>
              <Route path="/pos" element={<PosAccessGuard><SaasFeatureGuard feature="pos"><POS /></SaasFeatureGuard></PosAccessGuard>} />
              <Route path="/kiosk/setup" element={<KioskSetup />} />
              <Route path="/kiosk" element={<KioskApp />} />

              <Route path="*" element={<NotFound />} />
            </Routes>
            </ErrorBoundary>
          </ActiveOrderProvider>
          </ModeSwitchGuardProvider>
          </CartProvider>
          </LocationProvider>
          </AuthModalProvider>
          </AuthProvider>
          </SiteAccessGate>
        </BrowserRouter>
      </TooltipProvider>
      </ConfirmDialogProvider>
    </QueryClientProvider>
  );
};

export default App;
