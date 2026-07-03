"""Generate module_audit_jul01.json — 158 modules, code-audited 01-Jul-2026."""

from __future__ import annotations

import json
from pathlib import Path

OUT = Path(__file__).with_name("module_audit_jul01.json")


def e(
    jul01: float,
    backend: str,
    frontend: str,
    overall: str,
    whats_done: str = "",
    whats_pending: str = "",
    api: str = "",
    notes: str = "",
) -> dict:
    return {
        "jul01": jul01,
        "backend": backend,
        "frontend": frontend,
        "overall": overall,
        "whats_done": whats_done,
        "whats_pending": whats_pending,
        "api": api,
        "notes": notes,
    }


AUDIT: dict[str, dict] = {
    # PROJECT INFRASTRUCTURE
    "INF-01": e(0.95, "Done", "N/A", "Done", "Django rb_backend; JWT/CORS/MySQL settings", "Prod secrets hardening", "/api/*", ""),
    "INF-02": e(0.93, "N/A", "Done", "Done", "React 18 + Vite; React Router; Tailwind; TanStack Query", "Frontend E2E suite", "App.tsx routes", ""),
    "INF-03": e(0.90, "Done", "N/A", "Done", "MySQL; rb/menu/inventory/public_api apps migrated", "Prod backup runbook", "", ""),
    "INF-04": e(0.85, "Done", "N/A", "Partial", "Postman collection exists", "OpenAPI/Swagger UI", "Postman collection", ""),
    "INF-05": e(0.60, "Partial", "Not Started", "Partial", "137 backend test methods (kiosk, takeaway, staff, payments, POS, public_api)", "Frontend E2E; manual Razorpay E2E", "rb/tests_*.py", "1 frontend test file"),
    "INF-06": e(0.05, "Not Started", "Not Started", "Not Started", "Local dev only", "CI/CD; staging/prod deploy; monitoring", "", "No .github/workflows"),
    "INF-07": e(0.90, "Done", "N/A", "Done", "rb/utils.py standardized responses; media upload paths", "Envelope on every legacy endpoint", "", ""),
    "INF-08": e(0.88, "N/A", "Done", "Done", "axios JWT interceptors; domain services (customerApi, adminPlatformService, menuService)", "Unify restaurantApi vs publicApi", "src/services/*", ""),
    # AUTH
    "AUTH-01": e(0.90, "Done", "Done", "Done", "Customer OTP register/login; AuthModal UX", "SMS OTP channel", "/api/auth/customer/*", ""),
    "AUTH-02": e(0.85, "Done", "Done", "Partial", "GoogleAuthView; GoogleCallback.tsx", "Google button UX polish", "/api/auth/customer/google/", ""),
    "AUTH-03": e(0.90, "Done", "Done", "Done", "Owner OTP; RestaurantRegister OtpGate", "", "/api/auth/owner/*", ""),
    "AUTH-04": e(0.92, "Done", "Done", "Done", "RestaurantLoginView; RestaurantLogin + StaffLogin", "", "/api/auth/login/restaurant/, /staff/", ""),
    "AUTH-05": e(0.90, "Done", "Done", "Done", "Admin OTP login; AdminLogin.tsx", "", "/api/auth/login/admin/", ""),
    "AUTH-06": e(0.88, "Done", "Done", "Done", "Delivery login; DeliveryAgentLoginPage + portal OTP", "", "/api/auth/login/delivery/", ""),
    "AUTH-07": e(0.92, "Done", "Done", "Done", "JWT access+refresh; logout blacklist; axios refresh", "Shorter prod token lifetimes", "/api/auth/logout/, /token/refresh/", ""),
    "AUTH-08": e(0.90, "Done", "Done", "Done", "MeView; AuthContext bootstrap", "", "/api/auth/me/", ""),
    "AUTH-09": e(0.88, "Partial", "Done", "Partial", "Admin/Owner/Delivery/Staff/Pos route guards", "Customer route guards for /profile /orders", "", "DRF permission_classes per view"),
    "AUTH-10": e(0.70, "N/A", "Partial", "Partial", "Login/Signup/OTP pages exist; routes redirect to /", "Remove standalone auth pages", "", "AuthModal is primary"),
    # CUSTOMER
    "CUST-01": e(0.82, "Partial", "Done", "Partial", "Index.tsx hero + trending via publicApi", "CuisineChips uses mock cuisines", "/api/public/restaurants/", ""),
    "CUST-02": e(0.72, "Done", "Partial", "Partial", "RestaurantListing → publicApi", "Legacy /api/discover/ still on server", "/api/public/restaurants/", "Dual discovery stack"),
    "CUST-03": e(0.75, "Done", "Partial", "Partial", "SearchPage + CategoryPage → publicApi", "Search relevance tuning", "/api/public/restaurants/", ""),
    "CUST-04": e(0.75, "Done", "Partial", "Partial", "RestaurantDetail → publicApi detail + branch menu", "TableOrderPage uses legacy restaurantApi", "/api/public/restaurants/<slug>/", ""),
    "CUST-05": e(0.78, "Done", "Partial", "Partial", "Delivery.tsx → useServiceRestaurants('delivery')", "Zone geofencing partial", "/api/public/restaurants/?order_mode=delivery", ""),
    "CUST-06": e(0.78, "Done", "Partial", "Partial", "Takeaway.tsx → useServiceRestaurants('takeaway')", "", "/api/public/restaurants/?order_mode=takeaway", ""),
    "CUST-07": e(0.45, "Done", "Partial", "Partial", "DineIn.tsx browse via publicApi", "DineCollection.tsx uses mockData", "/api/public/restaurants/", "No collections API"),
    "CUST-08": e(0.78, "Done", "Partial", "Partial", "DriveThrough + RestaurantDriveThrough live", "Cart service_type gap for drive-through", "/api/public/restaurants/", ""),
    "CUST-09": e(0.62, "Done", "Partial", "Partial", "RestaurantReserve.tsx → live reservation APIs", "DineIn TableBookingWizard uses setTimeout mock", "/api/reservations/create/", "Two parallel booking UIs"),
    "CUST-10": e(0.65, "Done", "Partial", "Partial", "CartContext → cartApi; Cart.tsx UI", "Cart.tsx menu via legacy restaurantApi; service_type delivery/dine_in only", "/api/cart/*", "ORD-02 gap"),
    "CUST-11": e(0.70, "Done", "Partial", "Partial", "Checkout COD + Razorpay; address picker", "Manual Razorpay E2E; checkout edge cases", "/api/orders/place/, /api/checkout/payments/*", ""),
    "CUST-12": e(0.80, "Done", "Done", "Partial", "OrderHistory + OrderDetail live", "Unified order type display polish", "/api/orders/my/", ""),
    "CUST-13": e(0.72, "Done", "Partial", "Partial", "OrderTracking polls orderApi", "Live map; WebSocket updates", "/api/orders/track/<order_number>/", ""),
    "CUST-14": e(0.82, "Done", "Done", "Partial", "Reservations.tsx → useMyReservations + cancel", "Email confirmation in prod", "/api/reservations/my/", ""),
    "CUST-15": e(0.20, "Not Started", "Partial", "Not Started", "SavedRestaurants.tsx UI shell", "Favorites API + wire off mockData", "", "imports @/data/mockData"),
    "CUST-16": e(0.25, "Not Started", "Partial", "Not Started", "Onboarding.tsx city + cuisine UI", "Persist preferences to profile API", "", "Local state only"),
    "CUST-17": e(0.70, "Partial", "Partial", "Partial", "LocationContext + geoService; city filter", "Reverse geocode accuracy", "city param on public API", ""),
    "CUST-18": e(0.85, "Done", "Partial", "Partial", "public_api: list/detail/menu + 4 tests", "Migrate Cart + TableOrder off legacy discover", "/api/public/*", "Legacy /api/discover/ active"),
    # PROFILE
    "PROF-01": e(0.88, "Done", "Done", "Done", "ProfileView GET/PATCH; Profile.tsx", "Avatar upload", "/api/profile/", ""),
    "PROF-02": e(0.90, "Done", "Done", "Done", "Customer address CRUD + set-default", "Map pin drag precision", "/api/profile/addresses/", ""),
    "PROF-03": e(0.78, "Done", "Partial", "Partial", "loyalty_points + tier on CustomerProfile", "Points accrual/redemption rules", "/api/profile/, /api/auth/me/", ""),
    # PARTNER
    "PART-01": e(0.90, "N/A", "Done", "Done", "RestaurantHome partner landing", "CMS-driven content", "/restaurant", ""),
    "PART-02": e(0.88, "Done", "Done", "Partial", "RestaurantRegister multi-step; OwnerRegisterView", "Document upload edge cases", "/api/owner/register/", ""),
    "PART-03": e(0.85, "Done", "Done", "Partial", "RestaurantDraft APIs; resume in register", "Cross-device draft sync", "/api/restaurant/drafts/", ""),
    "PART-04": e(0.90, "Done", "Done", "Done", "OtpGate; owner OTP before registration", "", "/api/auth/owner/send-otp/", ""),
    "PART-05": e(0.88, "Done", "Done", "Partial", "RestaurantApplicationStatus; registration status API", "Push/email on status change", "/api/owner/registration-status/", ""),
    "PART-06": e(0.85, "Done", "Done", "Partial", "Application view by token; RestaurantApplicationView", "Token expiry UX", "/api/owner/application-view/<token>/", ""),
    "PART-07": e(0.80, "Done", "Done", "Partial", "Rejected application resubmit via register", "Explicit resubmit API docs", "/api/owner/register/", ""),
    "PART-08": e(0.90, "Done", "Done", "Done", "RestaurantLogin owner OTP", "", "/api/auth/login/restaurant/", ""),
    "PART-09": e(0.60, "N/A", "Partial", "Partial", "/partner/* redirects to /restaurant-panel/*", "Remove dead partner components", "", "LEG-01 overlap"),
    # ADMIN APPROVAL
    "ADM-APP-01": e(0.88, "Done", "Done", "Partial", "Pending restaurants list API; AdminRestaurants pending tab", "Bulk approve", "/api/admin/restaurants/pending/", ""),
    "ADM-APP-02": e(0.85, "Done", "Done", "Partial", "Application detail API; ApplicationReadOnlyPanel", "Document preview perf", "/api/admin/restaurants/<id>/detail/", ""),
    "ADM-APP-03": e(0.88, "Done", "Done", "Partial", "Approve API + email/in-app notification", "", "/api/admin/restaurants/<id>/approve/", ""),
    "ADM-APP-04": e(0.88, "Done", "Done", "Partial", "Reject API with reason + notifications", "", "/api/admin/restaurants/<id>/reject/", ""),
    "ADM-APP-05": e(0.82, "Done", "Partial", "Partial", "IsAdminOrAreaAdmin + area scoping", "Area scoping on all admin lists", "area_admin_utils", ""),
    # AREA ADMIN
    "AREA-01": e(0.85, "Done", "Done", "Partial", "AreaAdmin CRUD; AdminAreaAdmins.tsx", "Auto-assign area on approve", "/api/admin/area-admins/", ""),
    "AREA-02": e(0.78, "Done", "Partial", "Partial", "Area admin role + scoped queryset", "Dedicated area-admin dashboard", "Admin routes with filtering", ""),
    # RBAC
    "RBAC-01": e(0.85, "Done", "Done", "Partial", "Permission CRUD; AdminPermissions.tsx", "Seed default permission catalog", "/api/permissions/", ""),
    "RBAC-02": e(0.85, "Done", "Done", "Partial", "Role CRUD + assign-permissions; AdminRoles.tsx", "Role templates per panel", "/api/roles/", ""),
    "RBAC-03": e(0.45, "Partial", "N/A", "Partial", "AdminPermissionsMeView; IsSuperAdmin on key views", "Granular permission on all API views", "/api/admin/permissions/me/", "Many endpoints role-only"),
    "RBAC-04": e(0.80, "Partial", "Done", "Partial", "StaffPermissionContext + StaffModuleRouteGuard", "Server-side staff permission enforcement", "Staff JWT permissions", ""),
    # OWNER RESTAURANT
    "OWN-REST-01": e(0.90, "Done", "Done", "Done", "OwnerRestaurantListView; OwnerRestaurantsManagement", "", "/api/restaurants/my/", ""),
    "OWN-REST-02": e(0.88, "Done", "Done", "Partial", "OwnerRestaurantDetail + image upload", "Gallery management UX", "/api/restaurants/my/<id>/", ""),
    "OWN-REST-03": e(0.85, "Done", "Done", "Partial", "OwnerRestaurantStatsView; OwnerDashboard stats", "Real-time stat refresh", "/api/restaurants/my/<id>/stats/", ""),
    "OWN-REST-04": e(0.90, "Done", "Done", "Done", "Branch CRUD APIs + UI", "", "/api/restaurants/my/<rid>/branches/", ""),
    "OWN-REST-05": e(0.88, "Done", "Done", "Partial", "set_primary + toggle_active branch actions", "", "/branches/<id>/set_primary/", ""),
    "OWN-REST-06": e(0.85, "Done", "Done", "Partial", "OwnerPanelContext branch switch; localStorage", "Dedicated post-login branch picker", "/api/restaurants/my/<rid>/branches/", ""),
    "OWN-REST-07": e(0.82, "Partial", "Done", "Partial", "OwnerPanelLayout; OwnerDashboard hub", "Per-branch deep-link dashboard", "/restaurant-panel", ""),
    # MENU
    "MENU-01": e(0.92, "Done", "Done", "Done", "Menu category CRUD + reorder", "", "/api/menu/branches/<id>/categories/", ""),
    "MENU-02": e(0.92, "Done", "Done", "Done", "MenuItem CRUD with food_type, pricing", "", "/api/menu/branches/<id>/items/", ""),
    "MENU-03": e(0.90, "Done", "Done", "Partial", "MenuItemVariant CRUD", "Variant UX in customize sheet", "/api/menu/items/<id>/variants/", ""),
    "MENU-04": e(0.90, "Done", "Done", "Partial", "AddOnGroup + AddOnOption CRUD", "", "/api/menu/items/<id>/addon-groups/", ""),
    "MENU-05": e(0.88, "Done", "Done", "Partial", "MenuItemImageUploadView; owner upload UI", "Client-side image compression", "/api/menu/.../upload-image/", ""),
    "MENU-06": e(0.90, "Done", "Done", "Done", "Toggle item availability", "", "PATCH item is_available", ""),
    "MENU-07": e(0.85, "Done", "Partial", "Partial", "Category disable/enable; banned_words validation", "Admin UI to disable categories", "/api/menu/.../categories/disable|enable/", ""),
    "MENU-08": e(0.85, "Done", "Partial", "Partial", "public_api branch menu + legacy duplicate", "Migrate Cart off legacy; single public path", "/api/public/branches/<id>/menu/", ""),
    "MENU-09": e(0.10, "Not Started", "Not Started", "Not Started", "", "CSV menu import endpoint + owner UI", "", "No csv/import"),
    "MENU-10": e(0.75, "Partial", "Partial", "Partial", "Category drag reorder API; item sort_order", "Drag-and-drop item reorder UI", "/api/menu/.../categories/reorder/", ""),
    # OWNER OPS
    "OWN-OPS-01": e(0.85, "Done", "Done", "Partial", "OwnerDashboard KPIs, charts, polling", "WebSocket live updates", "/api/restaurants/my/<id>/stats/", ""),
    "OWN-OPS-02": e(0.82, "Done", "Done", "Partial", "OwnerLiveOrders + BranchLiveOrdersListView", "KDS drag-drop parity", "/api/.../live-orders/", ""),
    "OWN-OPS-03": e(0.90, "Done", "Done", "Done", "OwnerMenuManagement full CRUD", "CSV import (MENU-09)", "/api/menu/*", ""),
    "OWN-OPS-04": e(0.88, "Done", "Done", "Partial", "OwnerTables + floors/tables/merge/QR APIs", "Floor plan visual designer polish", "/api/.../floors/, /tables/", "tests_table.py, tests_floor.py"),
    "OWN-OPS-05": e(0.85, "Done", "Done", "Partial", "OwnerReservations + branch reservation APIs", "Auto-confirm rules", "/api/.../reservations/", ""),
    "OWN-OPS-06": e(0.85, "Done", "Done", "Partial", "OwnerPickup + takeaway queue APIs", "", "/api/.../takeaway/orders/", ""),
    "OWN-OPS-07": e(0.82, "Done", "Done", "Partial", "OwnerAnalytics → OwnerAnalyticsView", "Export CSV", "/api/restaurants/my/<id>/analytics/", ""),
    "OWN-OPS-08": e(0.85, "Done", "Done", "Partial", "OwnerReviews + list/reply APIs", "Customer submit review from order flow", "/api/restaurants/my/<id>/reviews/", ""),
    "OWN-OPS-09": e(0.88, "Done", "Done", "Partial", "OwnerOffers + deals module", "Offer analytics", "/api/offers/, /api/.../deals/", "tests_offers.py"),
    "OWN-OPS-10": e(0.88, "Done", "Done", "Partial", "OwnerStaffManagement + staff CRUD APIs", "Bulk staff import", "/api/restaurants/my/<id>/staff/", "tests_staff.py"),
    "OWN-OPS-11": e(0.85, "Done", "Done", "Partial", "OwnerSettings + RestaurantSettingsView", "", "/api/restaurants/my/<id>/settings/", ""),
    "OWN-OPS-12": e(0.85, "Partial", "Done", "Partial", "OwnerAddMenuItem, AddTable, AddStaff, OfferForm routes", "add-category route polish", "Various /api/menu/, /tables/, /staff/", ""),
    "OWN-OPS-13": e(0.75, "Done", "Done", "Partial", "NotificationListView; panel notification bell", "Real-time push; mark-read UX", "/api/notifications/", ""),
    # STAFF
    "STAFF-01": e(0.90, "Done", "Done", "Done", "StaffPortalLoginView + StaffLoginInfoView", "", "/api/auth/login/staff/", ""),
    "STAFF-02": e(0.82, "Partial", "Done", "Partial", "RestaurantStaffHome landing", "Staff-specific KPIs from API", "", ""),
    "STAFF-03": e(0.85, "Done", "Done", "Partial", "RestaurantStaffLiveOrders + KdsQueueView", "Drag-drop KDS polish", "/api/.../kds/queue/", ""),
    "STAFF-04": e(0.80, "Done", "Done", "Partial", "RestaurantStaffMenuManagement", "Permission-gated edit vs view-only", "/api/menu/branches/<id>/items/", ""),
    "STAFF-05": e(0.85, "Done", "Done", "Partial", "RestaurantStaffTables + table status APIs", "", "/api/.../tables/<id>/status/", ""),
    "STAFF-06": e(0.85, "Done", "Done", "Partial", "RestaurantStaffReservations panel", "", "/api/.../reservations/", ""),
    "STAFF-07": e(0.85, "Done", "Done", "Partial", "RestaurantStaffTakeaway + status APIs", "", "/api/.../takeaway/orders/<id>/status/", ""),
    "STAFF-08": e(0.80, "Partial", "Done", "Partial", "StaffModuleRouteGuard + StaffPermissionContext", "Server-side permission enforcement", "Staff JWT permissions", ""),
    # ADMIN PLATFORM
    "ADM-01": e(0.90, "Done", "Done", "Done", "Admin OTP login; AdminRequireAuth", "", "/api/auth/login/admin/", ""),
    "ADM-02": e(0.88, "Done", "Partial", "Partial", "AdminDashboard → adminPlatformApi.dashboard(); live KPIs", "Deeper drill-downs", "/api/admin/dashboard/", "Live API"),
    "ADM-03": e(0.85, "Done", "Partial", "Partial", "AdminUsers list/detail; block; role change", "Bulk user ops", "/api/admin/users/", "Live API"),
    "ADM-04": e(0.88, "Done", "Partial", "Partial", "AdminRestaurants pending + all tabs live", "Bulk suspend/activate", "/api/admin/restaurants/", "Live API"),
    "ADM-05": e(0.82, "Done", "Partial", "Partial", "AdminRestaurantDetail + incomplete draft detail", "", "/api/admin/restaurants/<id>/", "Live API"),
    "ADM-06": e(0.82, "Done", "Partial", "Partial", "AdminRestaurants branches tab live", "", "/api/admin/branches/", "Route /admin/restaurants/branches"),
    "ADM-07": e(0.15, "Partial", "Not Started", "Not Started", "AdminAddRestaurant.tsx UI exists", "Wire to API; add App.tsx route", "/api/restaurants/ catalog", "ORPHAN — not in App.tsx"),
    "ADM-08": e(0.85, "Done", "Partial", "Partial", "AdminOrders live list + detail + filters", "Bulk actions; export", "/api/admin/orders/", "Live API"),
    "ADM-09": e(0.82, "Done", "Partial", "Partial", "AdminFinancials + Settlements + DeliveryEarnings live", "Payout automation UI", "/api/admin/financials/", "Live API"),
    "ADM-10": e(0.82, "Done", "Partial", "Partial", "AdminAgents + AdminAddDeliveryAgent live", "Unify legacy vs portal agent lists", "/api/admin/delivery-agents/", "Live API"),
    "ADM-11": e(0.78, "Done", "Partial", "Partial", "AdminMarketing banners/offers CRUD", "Campaign scheduling", "/api/admin/marketing/", "Live API"),
    "ADM-12": e(0.75, "Done", "Partial", "Partial", "AdminAnalytics charts live", "Custom date ranges", "/api/admin/analytics/", "Live API"),
    "ADM-13": e(0.78, "Done", "Partial", "Partial", "AdminSupport tickets list/detail/reply", "SLA tracking", "/api/admin/support/tickets/", "Live API"),
    "ADM-14": e(0.72, "Done", "Partial", "Partial", "AdminSettings load/save live", "More platform config fields", "/api/admin/settings/", "Live API"),
    "ADM-15": e(0.35, "Partial", "Partial", "Partial", "20+ routed admin pages on live APIs", "Wire/remove orphans: Coupons, Queue, Tables, FoodItems, AddRestaurant", "", "Orphans not in App.tsx"),
    # DELIVERY
    "DEL-01": e(0.88, "Done", "Done", "Partial", "Delivery agent OTP + password login", "", "/api/delivery-agent/send-otp/", ""),
    "DEL-02": e(0.85, "Done", "Done", "Partial", "DeliveryAgentHome: accept, status updates", "Real-time order push", "/api/delivery/orders/available/", ""),
    "DEL-03": e(0.82, "Done", "Done", "Partial", "DeliveryAgentHistory.tsx", "Filter/search polish", "/api/delivery/orders/my/", ""),
    "DEL-04": e(0.85, "Done", "Done", "Partial", "DeliveryAgentEarnings + payout APIs", "", "/api/delivery/earnings/*", ""),
    "DEL-05": e(0.82, "Done", "Done", "Partial", "DeliveryAgentProfile + portal me endpoint", "Document re-upload", "/api/delivery/profile/", ""),
    "DEL-06": e(0.82, "Done", "Partial", "Partial", "AgentAvailableOrders, accept, status; admin pricing", "Auto-dispatch; zone assignment; push", "/api/delivery/orders/available/", "Manual accept today"),
    # ORDERS
    "ORD-01": e(0.92, "Done", "N/A", "Done", "Order, OrderItem, Bill, SplitBill models; 6 channels", "Admin order polish", "order_models.py; /api/orders/*", ""),
    "ORD-02": e(0.75, "Done", "Partial", "Partial", "CartView/Add/Update/Clear; CartContext sync", "Extend service_type for takeaway/drive-through", "/api/cart/", "service_type delivery/dine_in only"),
    "ORD-03": e(0.88, "Done", "Done", "Partial", "PlaceOrder + channel-specific create (takeaway, drive, POS, kiosk)", "Idempotency on all channels", "/api/orders/place/, /takeaway/, /pos/", ""),
    "ORD-04": e(0.88, "Done", "Partial", "Partial", "Status workflow all channels; PosOrderStatusView", "WebSocket real-time updates", "/api/orders/<id>/status/", ""),
    "ORD-05": e(0.85, "Done", "Done", "Partial", "OrderListView + CustomerMyOrdersView", "", "/api/orders/, /api/orders/my/", ""),
    "ORD-06": e(0.85, "Done", "Done", "Partial", "Owner live orders + delivery order lists", "", "/api/.../live-orders/", ""),
    "ORD-07": e(0.85, "Done", "Partial", "Partial", "AdminOrderListView; AdminOrders.tsx live", "Bulk actions; export", "/api/admin/orders/", ""),
    "ORD-08": e(0.75, "Done", "Partial", "Partial", "TrackOrderView; OrderTracking polling", "Live map; WebSocket", "/api/orders/track/<order_number>/", ""),
    "ORD-09": e(0.61, "Partial", "Partial", "Partial", "NEW_ORDER in-app on all 6 paths; tests enforce count=1", "Push notifications; SMS", "/api/notifications/", "tests_payment_regression"),
    # PAYMENTS
    "PAY-01": e(0.72, "Done", "Partial", "Partial", "Razorpay checkout + kiosk + POS; webhook", "Manual E2E with live Razorpay keys", "/api/checkout/payments/*", "137 backend tests"),
    "PAY-02": e(0.65, "Done", "Partial", "Partial", "Checkout COD/UPI; openRazorpayCheckout", "Manual Razorpay widget E2E", "/api/checkout/payments/initiate/", ""),
    "PAY-03": e(0.78, "Done", "Partial", "Partial", "Settlement APIs; OwnerSettlementListView", "Automated weekly bank transfer", "/api/admin/settlements/, /api/owner/settlements/", "tests_settlements.py"),
    "PAY-04": e(0.75, "Done", "Done", "Partial", "POS split bills, cash/card, PosRazorpayModal", "Hardware payment terminal", "/api/orders/pos/<id>/pay/", "tests_pos_razorpay.py"),
    "PAY-05": e(0.80, "Done", "Done", "Partial", "Kiosk Razorpay QR/card/cash", "Manual E2E", "/api/kiosk/payments/initiate/", "tests_kiosk.py"),
    # RESERVATIONS
    "RES-01": e(0.90, "Done", "N/A", "Done", "Reservation, TimeSlot, Table models", "", "reservation_views.py", "tests_reservation.py"),
    "RES-02": e(0.82, "Done", "Done", "Partial", "CustomerReservationCreateView; RestaurantReserve wizard", "Wire TableBookingWizard to same API", "/api/reservations/create/", ""),
    "RES-03": e(0.85, "Done", "Done", "Partial", "Walk-in queue: join/status/cancel/seat APIs + pages", "Discover walk-in from restaurant detail", "/api/walkin/<branch_id>/join/", ""),
    "RES-04": e(0.85, "Done", "Done", "Partial", "OwnerReservations + BranchReservationUpdateView", "", "/api/.../reservations/<id>/", ""),
    "RES-05": e(0.85, "Done", "Done", "Partial", "Staff reservations panel", "", "branch reservation endpoints", ""),
    "RES-06": e(0.82, "Done", "Partial", "Partial", "AdminBookings → useAdminReservations live", "Export", "/api/admin/reservations/", "Routed /admin/bookings"),
    # POS
    "POS-01": e(0.72, "Done", "Done", "Partial", "POS.tsx full counter; PosOrderCreateView, amend, splits", "Hardware printer; manual Razorpay E2E", "/api/orders/pos/", ""),
    "POS-02": e(0.85, "N/A", "Done", "Partial", "PosTopBar, PosLeftZone, PosAccessGuard", "", "components/pos/pro/", ""),
    "POS-03": e(0.70, "Partial", "Done", "Partial", "Browser printKot, printPosBillReceipt", "ESC/POS hardware printer", "/api/orders/<id>/bill/", "window.print"),
    # KIOSK
    "KIOSK-01": e(0.88, "Done", "Done", "Partial", "6-screen Kiosk.tsx; KioskSetup activation", "Idle timeout branding", "/api/kiosk/activate/", "/kiosk route"),
    "KIOSK-02": e(0.90, "Done", "Done", "Done", "KioskMenuView; kioskApi.getMenu", "", "/api/kiosk/menu/", "16 kiosk tests"),
    "KIOSK-03": e(0.82, "Done", "Done", "Partial", "KioskPaymentInitiateView; Razorpay QR poll", "Manual E2E with live keys", "/api/kiosk/payments/initiate/", ""),
    # EMAIL / NOTIF
    "EMAIL-01": e(0.85, "Done", "N/A", "Partial", "email_service.py branded templates (OTP, approval, reservation)", "Prod SMTP monitoring", "rb/templates/emails/", ""),
    "EMAIL-02": e(0.88, "Done", "N/A", "Done", "email_role_utils validate_email_for_portal", "", "register/OTP serializers", ""),
    "NOTIF-01": e(0.72, "Done", "Done", "Partial", "Notification model + list/mark-read; panel bells", "Customer in-app notifications", "/api/notifications/", ""),
    "NOTIF-02": e(0.05, "Not Started", "Not Started", "Not Started", "", "FCM/APNs web/mobile push", "", ""),
    # REVIEWS
    "REV-01": e(0.80, "Done", "Partial", "Partial", "RestaurantReview model in order_models.py", "Customer submit review API + UI", "", "Owner list/reply only"),
    "REV-02": e(0.85, "Done", "Done", "Partial", "OwnerReviews.tsx + list/reply APIs", "Review moderation", "/api/restaurants/my/<id>/reviews/", ""),
    # MARKETING
    "MKT-01": e(0.88, "Done", "Done", "Partial", "Offer CRUD + validate; OwnerOffers + offerApi", "Platform-wide offer at checkout", "/api/offers/", ""),
    "MKT-02": e(0.78, "Done", "Partial", "Partial", "AdminMarketing + AdminAddOfferBanner live", "A/B testing", "/api/admin/marketing/banners/", "Live API"),
    "MKT-03": e(0.15, "Not Started", "Partial", "Not Started", "AdminCoupons.tsx hardcoded mock data", "Backend coupon model + App.tsx route", "", "ORPHAN — not in App.tsx"),
    # LEGACY
    "LEG-01": e(0.40, "N/A", "Partial", "Partial", "/partner/* → /restaurant-panel/* redirects", "Delete dead partner page files", "", ""),
    "LEG-02": e(0.50, "N/A", "Partial", "Partial", "Login/Signup/OTP routes redirect to /", "Remove Login.tsx Signup.tsx dead code", "", "AuthModal replaces"),
    "LEG-03": e(0.45, "N/A", "Partial", "Partial", "RestaurantRegisterDetails exists; routes redirected", "Delete legacy registration components", "", ""),
    "LEG-04": e(0.30, "Partial", "N/A", "Not Started", "OwnerApplicationsView class exists unused", "Remove or route dead view", "", "Not in urlpatterns"),
    "LEG-05": e(0.20, "N/A", "Not Started", "Not Started", "partnerRegisterService.ts exists", "Delete; superseded by ownerRegisterService", "", "Zero imports"),
}


def main():
    if len(AUDIT) != 158:
        raise SystemExit(f"Expected 158 modules, got {len(AUDIT)}")
    OUT.write_text(json.dumps(AUDIT, indent=2), encoding="utf-8")
    avg = sum(v["jul01"] for v in AUDIT.values()) / len(AUDIT) * 100
    done = sum(1 for v in AUDIT.values() if v["overall"] == "Done")
    partial = sum(1 for v in AUDIT.values() if v["overall"] == "Partial")
    ns = sum(1 for v in AUDIT.values() if v["overall"] == "Not Started")
    print(f"Wrote {OUT}")
    print(f"  {len(AUDIT)} modules | avg {avg:.1f}% | Done {done} | Partial {partial} | NS {ns}")


if __name__ == "__main__":
    main()
