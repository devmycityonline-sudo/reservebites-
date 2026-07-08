"""
Update ReserveBites progress tracker spreadsheets.

03-Jul pass: ReserveBites_Progress_Report_Jul01_new.xlsx -> Jul03.xlsx
06-Jul pass: ReserveBites_Progress_Report_Jul03.xlsx -> Jul06.xlsx
07-Jul pass: ReserveBites_Progress_Report_Jul06.xlsx -> Jul07.xlsx

Run:
  python scripts/update_progress_report_jul03.py --jul07  # 07-Jul (latest)
  python scripts/update_progress_report_jul03.py          # 06-Jul
  python scripts/update_progress_report_jul03.py --jul03  # regenerate 03-Jul only
"""

from __future__ import annotations

import argparse
import json
import shutil
import sys
from collections import defaultdict
from pathlib import Path

import openpyxl
from openpyxl.formatting.rule import DataBarRule
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "ReserveBites_Progress_Report_Jul01_new.xlsx"
OUTPUT = ROOT / "ReserveBites_Progress_Report_Jul03.xlsx"
AUDIT_BASE = Path(__file__).with_name("module_audit_jul01.json")
REPORT_DATE = "03-Jul-2026"
PREV_COL = "01-Jul"
COL_PROGRESS = "03-Jul"
DATA_BAR_COLOR = "638EC6"
UPDATE_FILL = PatternFill(start_color="F9C74F", end_color="F9C74F", fill_type="solid")
UPDATE_FONT = Font(bold=True, color="1F2937")

STATUS_FROM_PCT = [(0.90, "Done"), (0.01, "Partial")]

SPRINT_BACKLOG = [
    (1, "Loyalty test isolation (keepdb + TransactionTestCase flush)", "13 backend tests deferred; seed LoyaltyProgramConfig/TierConfig in setUp"),
    (2, "Manual Razorpay E2E validation", "Live test keys for checkout, POS QR, kiosk (PAY-01/02)"),
    (3, "Delivery auto-dispatch flow", "Zone assignment + agent push notifications (DEL-06)"),
    (4, "Frontend E2E + CI/CD pipeline", "Playwright suite + GitHub Actions (INF-05/06)"),
    (5, "Admin orphan pages cleanup", "Route or remove Coupons/Queue/Tables mock pages (ADM-15)"),
    (6, "Platform-wide offers at checkout", "Wire MKT-01 offers into cart/checkout"),
    (7, "Push notifications (FCM/APNs)", "NOTIF-02 mobile/web push"),
    (8, "Prod deploy + monitoring", "Staging/prod pipeline (INF-06)"),
]

AREA_ROLLUP: dict[str, list[str]] = {
    "Authentication & Sessions": ["AUTH-"],
    "Restaurant Partner Onboarding": ["PART-", "ADM-APP-"],
    "Restaurant & Branch Management": ["OWN-REST-"],
    "Menu Management": ["MENU-"],
    "Admin Panel (Approvals + RBAC)": ["ADM-", "AREA-", "RBAC-"],
    "Customer Marketplace": ["CUST-"],
    "Orders & Checkout": ["ORD-"],
    "Payments": ["PAY-"],
    "Reservations / Table Booking": ["RES-"],
    "Delivery Operations": ["DEL-"],
    "Restaurant Staff Panel": ["STAFF-"],
    "POS": ["POS-"],
    "Kiosk": ["KIOSK-"],
    "Notifications": ["NOTIF-", "EMAIL-"],
    "Testing & QA": ["INF-05", "INF-06"],
    "DevOps / Production": ["INF-06"],
}

# Modules materially changed since 01-Jul audit
JUL03_DELTAS: dict[str, dict] = {
    "INF-05": {
        "jul03": 0.78,
        "backend": "Partial",
        "frontend": "Partial",
        "overall": "Partial",
        "whats_done": "283 backend tests (270 pass; 13 loyalty deferred); 100 frontend vitest (32 files)",
        "whats_pending": "Loyalty test isolation fix; manual Razorpay E2E; Playwright E2E",
        "api": "rb/tests_*.py, src/**/*.test.ts",
        "notes": "03-Jul: checkout/POS/KDS test fixes; searchRecentHistory cap test fixed",
    },
    "CUST-12": {
        "jul03": 0.92,
        "whats_done": "OrderHistory + OrderDetail + ReorderButton; reorderFromOrder lib + tests",
        "whats_pending": "Unavailable-item messaging polish",
        "notes": "03-Jul: frontend-only reorder from past orders",
    },
    "CUST-13": {
        "jul03": 0.86,
        "whats_done": "WebSocket order status (consumers.py); useOrderStatusLiveUpdates; LiveOrderBar",
        "whats_pending": "Live delivery map; agent GPS",
        "notes": "03-Jul: real-time customer order tracking",
    },
    "CUST-15": {
        "jul03": 0.90,
        "backend": "Done",
        "frontend": "Done",
        "overall": "Partial",
        "whats_done": "RestaurantFavorite API; SavedRestaurants + RestaurantDetail heart toggle; tests",
        "whats_pending": "",
        "api": "/api/customer/favorites/",
        "notes": "03-Jul: favorites off mockData",
    },
    "CUST-18": {
        "jul03": 0.96,
        "whats_done": "Legacy /api/discover/ removed; public_api canonical across customer flows",
        "whats_pending": "",
        "notes": "03-Jul: discover route cleanup + test migration",
    },
    "PROF-03": {
        "jul03": 0.93,
        "whats_done": "Loyalty program (tiers, earn/redeem, caps); Phase 2b campaigns, birthday bonus, admin loyalty UI",
        "whats_pending": "Loyalty test fixture isolation (--keepdb flush issue)",
        "api": "/api/admin/loyalty/*, /api/profile/",
        "notes": "03-Jul: 13 loyalty tests deferred pending fixture fix",
    },
    "AREA-02": {
        "jul03": 0.88,
        "whats_done": "Area admin draft/branch/time-slot queryset scoping; tests_admin_draft_scope, tests_branch_time_slot_scope",
        "whats_pending": "Dedicated area-admin dashboard UI",
        "notes": "03-Jul: P1 security scoping fixes",
    },
    "RBAC-03": {
        "jul03": 0.72,
        "whats_done": "IsBranchStaffOrOwnerForOrders on delivery-orders + live-orders; staff permission tests",
        "whats_pending": "Full endpoint permission audit",
        "notes": "03-Jul: P0 module gate for orders endpoints",
    },
    "STAFF-03": {
        "jul03": 0.96,
        "overall": "Done",
        "whats_done": "KDS queue: dine-in + delivery + takeaway; kanban UI overhaul; print KOT; urgency gradation",
        "whats_pending": "Optional drag-drop polish",
        "api": "/api/.../kds/queue/, delivery-orders/",
        "notes": "03-Jul: KDS scope expansion + visual pass",
    },
    "STAFF-08": {
        "jul03": 0.93,
        "backend": "Done",
        "whats_done": "StaffPermissionContext; DEFAULT_STAFF_PERMISSIONS; StaffModuleRouteGuard + 8 tests",
        "whats_pending": "Remaining staff routes server-side gates",
        "notes": "03-Jul: frontend permission hardening",
    },
    "ORD-04": {
        "jul03": 0.94,
        "whats_done": "Order status WebSocket channel; order_realtime broadcast hooks",
        "whats_pending": "Owner/KDS push via same channel everywhere",
        "notes": "03-Jul: WS consumer + frontend hook",
    },
    "PAY-01": {
        "jul03": 0.82,
        "whats_done": "Checkout status: POS finalize_pos on poll; sync import fix; reconcile-only delivery fulfillment",
        "whats_pending": "Manual E2E with live Razorpay keys",
        "notes": "03-Jul: production NameError fix on PENDING poll path",
    },
    "PAY-02": {
        "jul03": 0.74,
        "whats_done": "POS Razorpay poll tests updated; payment link + partial cash flow",
        "whats_pending": "Manual Razorpay widget E2E",
    },
    "NOTIF-01": {
        "jul03": 0.82,
        "whats_done": "Customer notification bell; loyalty earn/redeem/tier-upgrade notifications",
        "whats_pending": "Push delivery (NOTIF-02)",
        "notes": "03-Jul: loyalty notification hooks",
    },
    "REV-01": {
        "jul03": 0.92,
        "frontend": "Done",
        "whats_done": "OrderReviewDialog + customer review submit API; OrderHistory/Detail review actions",
        "whats_pending": "Review moderation queue",
        "api": "/api/customer/orders/<id>/review/",
        "notes": "03-Jul: customer post-order reviews",
    },
    "POS-01": {
        "jul03": 0.78,
        "whats_done": "POS status poll via finalize_pos_session_if_paid; network error graceful handling",
        "whats_pending": "POS UI polish",
    },
}

# 06-Jul-2026 session deltas (append whats_done unless whats_done replaces)
JUL06_DELTAS: dict[str, dict] = {
    "LEG-01": {
        "jul06": 0.95,
        "frontend": "Done",
        "overall": "Done",
        "whats_done_append": "Confirmed no partner/* files existed; redirects verified.",
        "whats_pending": "",
    },
    "LEG-02": {
        "jul06": 0.95,
        "frontend": "Done",
        "overall": "Done",
        "whats_done_append": "Login.tsx/Signup.tsx deleted (unused).",
        "whats_pending": "",
    },
    "LEG-03": {
        "jul06": 0.95,
        "frontend": "Done",
        "overall": "Done",
        "whats_done_append": "RestaurantAuth.tsx, RestaurantRegisterDetails.tsx deleted.",
        "whats_pending": "",
    },
    "LEG-05": {
        "jul06": 0.95,
        "frontend": "Done",
        "overall": "Done",
        "whats_done_append": "partnerRegisterService.ts deleted, zero importers confirmed.",
        "whats_pending": "",
    },
    "AUTH-10": {
        "jul06": 0.95,
        "frontend": "Done",
        "overall": "Done",
        "whats_done_append": "Dead Login/Signup/OTP pages removed; redirects confirmed working.",
        "whats_pending": "",
    },
    "PART-09": {
        "jul06": 0.95,
        "frontend": "Done",
        "overall": "Done",
        "whats_done_append": "RestaurantPartnerLanding/Apply/Login deleted (unrouted).",
        "whats_pending": "",
    },
    "ADM-07": {
        "jul06": 0.72,
        "backend": "Partial",
        "frontend": "Done",
        "overall": "Partial",
        "whats_done_append": "Wired to catalog API (POST /api/restaurants/), route + nav added.",
        "whats_pending": (
            "Full partner onboarding (owner login, hours, commission) needs separate backend "
            "endpoint — deferred, catalog-listing-only for now."
        ),
        "api": "POST /api/restaurants/ (catalog listing)",
        "notes": "Partial-scope decision open: catalog listing only vs full partner onboarding.",
    },
    "MENU-07": {
        "jul06": 0.95,
        "frontend": "Done",
        "overall": "Done",
        "whats_done_append": "FoodCategory.is_disabled field + admin toggle UI shipped; public API hides disabled categories.",
        "whats_pending": "",
        "api": "/api/menu/.../categories/disable|enable/; public menu filters disabled",
    },
    "MENU-09": {
        "jul06": 0.95,
        "backend": "Done",
        "frontend": "Done",
        "overall": "Done",
        "whats_done_append": "CSV import endpoint + owner UI shipped, partial-import with per-row errors, category auto-create.",
        "whats_pending": "",
        "api": "POST /api/menu/.../items/import-csv/",
    },
    "MENU-10": {
        "jul06": 0.95,
        "backend": "Done",
        "frontend": "Done",
        "overall": "Done",
        "whats_done_append": "Drag-and-drop reorder via dnd-kit; up/down buttons kept as fallback.",
        "whats_pending": "",
        "api": "/api/menu/.../categories/reorder/, /api/menu/.../items/reorder/",
    },
    "RES-06": {
        "jul06": 0.95,
        "frontend": "Done",
        "overall": "Done",
        "whats_done_append": "CSV export added (?export=csv), 5k row cap, area-admin scoping.",
        "whats_pending": "",
        "api": "GET /api/admin/reservations/?export=csv",
    },
    "CUST-17": {
        "jul06": 0.92,
        "backend": "Partial",
        "frontend": "Done",
        "overall": "Partial",
        "whats_done_append": "Canonical city matching, India-tuned geocode parsing, unified GPS options, unconfirmed-city UI hint.",
        "whats_pending": "Header/LocationMap geocode logic unification — separate follow-up, not blocking.",
    },
    "ORD-07": {
        "jul06": 0.95,
        "frontend": "Done",
        "overall": "Done",
        "whats_done_append": "CSV export added, same pattern as RES-06.",
        "whats_pending": "",
        "api": "GET /api/admin/orders/?export=csv",
    },
    "ADM-08": {
        "jul06": 0.95,
        "frontend": "Done",
        "overall": "Done",
        "whats_done_append": "CSV export added, same pattern as RES-06.",
        "whats_pending": "",
        "api": "GET /api/admin/orders/?export=csv",
    },
    "MKT-02": {
        "jul06": 0.95,
        "backend": "Done",
        "frontend": "Done",
        "overall": "Done",
        "whats_done_append": (
            "Banner A/B testing v1 shipped — MarketingExperiment/Variant models, sticky session "
            "assignment, impression/click tracking, admin UI."
        ),
        "whats_pending": "",
        "api": (
            "GET /api/platform/banners/experiment/; POST /api/platform/banners/events/; "
            "GET|POST /api/admin/marketing/experiments/"
        ),
    },
    "DEL-06": {
        "jul06": 0.90,
        "backend": "Done",
        "frontend": "Done",
        "overall": "Partial",
        "whats_done_append": "Auto-dispatch on order READY — city+area zone match, atomic assignment, manual pool fallback.",
        "whats_pending": (
            "Push notification for assignment (deferred with NOTIF-02); "
            "admin alert on failed dispatch — not built."
        ),
        "api": "/api/delivery/orders/available/, /api/delivery/orders/my/; auto-dispatch on READY",
        "notes": "Manual pool fallback when no online agent in zone",
    },
    "ADM-15": {
        "jul06": 0.48,
        "whats_done_append": "AdminCatalogRestaurants and AdminFoodItems routed + nav added.",
        "whats_pending": (
            "AdminQueue and AdminTables still need new platform-wide read-only admin APIs "
            "(GET /api/admin/walkin-queues/, GET /api/admin/tables/) + page rewrite on AdminPanelLayout."
        ),
    },
}

# 06-Jul-2026 final session (ADM-07 full, queue/tables, MKT-03, PAY-03 investigation)
JUL06_FINAL_DELTAS: dict[str, dict] = {
    "ADM-07": {
        "jul06": 0.95,
        "backend": "Done",
        "frontend": "Done",
        "overall": "Done",
        "whats_done": (
            "Full partner onboarding: POST /api/admin/restaurants/create/ creates owner User, "
            "approved Restaurant, branch, hours, service types, commission, logo/cover; "
            "AdminAddRestaurant 5-step form wired."
        ),
        "whats_pending": "",
        "api": "POST /api/admin/restaurants/create/",
        "notes": "tests_admin_restaurant_create.py",
    },
    "ADM-15": {
        "jul06": 0.90,
        "backend": "Done",
        "frontend": "Done",
        "overall": "Partial",
        "whats_done": (
            "AdminQueue + AdminTables read-only platform APIs; pages on AdminPanelLayout "
            "(no Call Next / Toggle). Branch menu moderation at /admin/branch-menus."
        ),
        "whats_pending": "Write actions remain restaurant-panel only.",
        "api": "GET /api/admin/walkin-queues/; GET /api/admin/tables/; branch category disable|enable",
        "notes": "tests_admin_observability.py; menu/tests_branch_menu_moderation.py",
    },
    "MKT-03": {
        "jul06": 0.92,
        "backend": "Done",
        "frontend": "Done",
        "overall": "Partial",
        "whats_done": (
            "PlatformCoupon model (separate from per-restaurant Offer); admin CRUD API; "
            "AdminCoupons on AdminPanelLayout with create/edit/toggle/delete."
        ),
        "whats_pending": "Apply coupon at cart/checkout (customer redemption flow).",
        "api": "GET|POST /api/admin/marketing/coupons/; PATCH|DELETE /api/admin/marketing/coupons/<id>/",
        "notes": "tests_platform_coupon.py",
    },
    "PAY-03": {
        "jul06": 0.80,
        "backend": "Partial",
        "frontend": "Partial",
        "overall": "Partial",
        "whats_done": (
            "Settlement APIs; weekly generation; OwnerSettlementListView; manual admin mark-paid "
            "with transaction_id. Razorpay integrated for payment collection only (orders/POS/kiosk)."
        ),
        "whats_pending": (
            "Automated payouts require RazorpayX integration — scoped but not started, "
            "planned for a future session once RazorpayX account/credentials are set up."
        ),
        "notes": "Manual mark-paid remains current flow; RazorpayX deferred by choice",
    },
    "NOTIF-02": {
        "jul06": 0.05,
        "backend": "Not Started",
        "frontend": "Not Started",
        "overall": "Not Started",
        "whats_pending": "FCM/APNs web/mobile push — deferred (no Firebase credentials this round)",
        "notes": "BLOCKED — user declined Firebase setup",
    },
    "ORD-09": {
        "jul06": 0.61,
        "whats_pending": "Order status push/SMS on transitions — deferred (depends on NOTIF-02)",
        "notes": "In-app notifications only; push/SMS blocked on NOTIF-02",
    },
    "ORD-08": {
        "jul06": 0.75,
        "whats_pending": "Live agent GPS map — deferred (depends on NOTIF-02)",
        "notes": "Polling-based OrderTracking shipped; live map deferred",
    },
    "CUST-13": {
        "jul06": 0.72,
        "whats_pending": "Live delivery tracking map — deferred with ORD-08/NOTIF-02",
        "notes": "Polling-only; live map deferred",
    },
}

# Customer-flow partial cleanup (06-Jul session 2)
CUST_FLOW_DELTAS: dict[str, dict] = {
    "CUST-02": {
        "jul06": 0.92,
        "backend": "Done",
        "frontend": "Done",
        "overall": "Done",
        "whats_done": "Legacy /api/discover/ removed from backend; customer flows use /api/public/* only.",
        "whats_pending": "",
        "notes": "Tracker correction — no discover route in urls.py; zero frontend callers",
    },
    "CUST-03": {
        "jul06": 0.88,
        "backend": "Done",
        "frontend": "Done",
        "overall": "Partial",
        "whats_done": (
            "FULLTEXT + fuzzy dish search; search relevance ranking (exact restaurant name > prefix > "
            "substring > dish match) on /api/public/restaurants/ and menu-item search."
        ),
        "whats_pending": "Search analytics / personalization",
        "api": "/api/public/restaurants/?search=; /api/public/menu-items/search/",
        "notes": "public_api/tests_search.py",
    },
    "CUST-04": {
        "jul06": 0.92,
        "backend": "Done",
        "frontend": "Done",
        "overall": "Done",
        "whats_done": (
            "TableOrderPage.tsx uses publicApi.getPublicRestaurantDetail + "
            "getPublicBranchMenu; orderApi.place for dine-in; no legacy restaurantApi."
        ),
        "whats_pending": "",
        "api": "/api/public/restaurants/<slug>/; /api/public/branches/<id>/menu/",
        "notes": "Tracker correction — restaurantApi removed",
    },
    "CUST-05": {
        "jul06": 0.85,
        "backend": "Done",
        "frontend": "Partial",
        "overall": "Partial",
        "whats_done": (
            "Delivery checkout validates address city matches branch/restaurant city "
            "(delivery_zone_services on PlaceOrder)."
        ),
        "whats_pending": "Radius geofence when branch lat/lng coordinates are stored",
        "notes": "rb/tests_delivery_zone.py",
    },
    "CUST-06": {
        "jul06": 0.90,
        "backend": "Done",
        "frontend": "Done",
        "overall": "Done",
        "whats_done": (
            "Takeaway discovery uses branch.accepts_takeaway owner toggle "
            "(filter_branches_by_service_type), not restaurant JSON alone."
        ),
        "whats_pending": "",
        "api": "/api/public/restaurants/?service_type=takeaway",
        "notes": "tests_takeaway.py; tracker correction",
    },
    "CUST-07": {
        "jul06": 0.92,
        "backend": "Done",
        "frontend": "Done",
        "overall": "Done",
        "whats_done": (
            "DineCollection.tsx uses useServiceRestaurants('dine_in') + "
            "filterRestaurantsForDineCollection; useMarketplaceOffers for best-deals; no mockData."
        ),
        "whats_pending": "",
        "api": "/api/public/restaurants/?service_type=dine_in",
        "notes": "dineInCollectionFilters.ts; tracker correction — mockData removed",
    },
    "CUST-08": {
        "jul06": 0.90,
        "backend": "Done",
        "frontend": "Done",
        "overall": "Done",
        "whats_done": "Cart persists drive_through service_type; routes to RestaurantDriveThrough; tests_cart_service_type.py",
        "whats_pending": "",
        "notes": "Tracker correction — already implemented",
    },
    "CUST-09": {
        "jul06": 0.88,
        "backend": "Done",
        "frontend": "Done",
        "overall": "Done",
        "whats_done": (
            "TableBookingWizard removed; DineIn booking QR → RestaurantReserve with real "
            "reservation API (useCreateReservation, time slots, tables)."
        ),
        "whats_pending": "",
        "api": "/api/reservations/; /api/public/.../time-slots/",
        "notes": "Tracker correction — no setTimeout mock",
    },
    "CUST-10": {
        "jul06": 0.90,
        "backend": "Done",
        "frontend": "Done",
        "overall": "Done",
        "whats_done": "Cart.tsx loads menu via publicApi.getPublicBranchMenu; no legacy restaurantApi/discover.",
        "whats_pending": "",
        "notes": "Tracker correction",
    },
    "CUST-11": {
        "jul06": 0.90,
        "backend": "Done",
        "frontend": "Partial",
        "overall": "Partial",
        "whats_done": (
            "Payment-session vs cart price drift guard (0.01 INR tolerance) on verify/reconcile/place-order; "
            "mismatch marks session FAILED and returns cart_total_changed. Unavailable-items re-check at "
            "place-order for delivery/dine-in (same as takeaway). minimum_order_amount enforced on cart "
            "subtotal. tests_checkout_cust11.py + checkout_amount_guard.py."
        ),
        "whats_pending": "Manual Razorpay E2E in production.",
        "api": "/api/orders/place/, /api/checkout/payments/*",
        "notes": "CUST-11 hardening pass",
    },
    "CUST-16": {
        "jul06": 0.92,
        "backend": "Done",
        "frontend": "Done",
        "overall": "Done",
        "whats_done": (
            "Onboarding persists preferred_city + cuisine_preferences via PATCH /api/profile/; "
            "CustomerProfile fields + tests_profile_preferences.py + Onboarding.test.tsx."
        ),
        "whats_pending": "",
        "api": "PATCH /api/profile/",
        "notes": "Tracker correction — was already implemented",
    },
    "CUST-18": {
        "jul06": 0.96,
        "backend": "Done",
        "frontend": "Done",
        "overall": "Done",
        "whats_done": "Cart + TableOrderPage use publicApi only; legacy discover removed.",
        "whats_pending": "",
        "notes": "Tracker correction",
    },
    "MENU-08": {
        "jul06": 0.92,
        "backend": "Done",
        "frontend": "Done",
        "overall": "Done",
        "whats_done": "Customer menu load paths migrated to publicApi (Cart, TableOrderPage, RestaurantDetail).",
        "whats_pending": "",
        "notes": "Tracker correction — same as CUST-18",
    },
}

ADMIN_BATCH_DELTAS: dict[str, dict] = {
    "ADM-APP-05": {
        "jul06": 0.92,
        "backend": "Done",
        "frontend": "Partial",
        "overall": "Done",
        "whats_done": (
            "admin_scope.py centralizes area scoping; applied to users/orders/analytics/support/coupons/"
            "reservations/delivery-agent profiles; AdminUserUpdateView scoped; tests_admin_area_scope.py."
        ),
        "whats_pending": "",
        "api": "area_admin_utils, admin_scope",
        "notes": "ADM-APP-05 hardening pass",
    },
    "AREA-02": {
        "jul06": 0.95,
        "backend": "Done",
        "frontend": "Done",
        "overall": "Done",
        "whats_done": (
            "GET /api/admin/area-dashboard/ + AreaAdminDashboard.tsx at /admin/area; "
            "area admin login lands on regional KPIs (restaurants, orders, revenue)."
        ),
        "whats_pending": "",
        "api": "/api/admin/area-dashboard/",
    },
    "ADM-02": {
        "jul06": 0.94,
        "backend": "Done",
        "frontend": "Done",
        "overall": "Done",
        "whats_done": "Platform dashboard KPI cards + recent orders link to /admin/restaurants, /admin/users, /admin/orders.",
        "whats_pending": "",
    },
    "ADM-03": {
        "jul06": 0.94,
        "backend": "Done",
        "frontend": "Done",
        "overall": "Done",
        "whats_done": (
            "POST /api/admin/users/bulk-update/ — activate/deactivate/set_role; "
            "bulk role limited to customer/owner/staff/kitchen/delivery_agent (not super/area admin); "
            "AdminUsers checkbox bulk bar."
        ),
        "whats_pending": "",
        "api": "/api/admin/users/bulk-update/",
    },
    "ADM-04": {
        "jul06": 0.94,
        "backend": "Done",
        "frontend": "Done",
        "overall": "Done",
        "whats_done": (
            "POST /api/admin/restaurants/bulk-status/ — bulk suspend/activate with area scoping; "
            "AdminRestaurants checkbox bulk bar."
        ),
        "whats_pending": "",
        "api": "/api/admin/restaurants/bulk-status/",
    },
    "ADM-05": {
        "jul06": 0.94,
        "backend": "Done",
        "frontend": "Done",
        "overall": "Done",
        "whats_done": (
            "Approved restaurant list navigates to full AdminRestaurantDetail page; "
            "duplicate slide-out panel removed."
        ),
        "whats_pending": "",
    },
    "ADM-06": {
        "jul06": 0.95,
        "backend": "Done",
        "frontend": "Done",
        "overall": "Done",
        "whats_done": "/admin/restaurants/branches route + AdminBranchListView already wired.",
        "whats_pending": "",
        "notes": "Tracker correction — route existed",
    },
    "ADM-09": {
        "jul06": 0.90,
        "backend": "Done",
        "frontend": "Done",
        "overall": "Done",
        "whats_done": (
            "AdminSettlements manual payout dialog shows status timeline "
            "(generated → awaiting payout → paid); settlement API returns created_at/updated_at."
        ),
        "whats_pending": "RazorpayX automation deferred.",
    },
    "ADM-10": {
        "jul06": 0.93,
        "backend": "Done",
        "frontend": "Done",
        "overall": "Done",
        "whats_done": (
            "GET /api/admin/delivery-agents/unified/ merges portal DeliveryAgent + legacy "
            "DeliveryAgentProfile (deduped by user); AdminAgents uses unified list with source badge."
        ),
        "whats_pending": "",
        "api": "/api/admin/delivery-agents/unified/",
    },
    "ADM-11": {
        "jul06": 0.93,
        "backend": "Done",
        "frontend": "Done",
        "overall": "Done",
        "whats_done": (
            "AdminMarketing experiment create form adds start_at/end_at datetime pickers "
            "(coupon-style); future start saves as draft without auto-start."
        ),
        "whats_pending": "",
    },
    "ADM-12": {
        "jul06": 0.94,
        "backend": "Done",
        "frontend": "Done",
        "overall": "Done",
        "whats_done": "AdminAnalytics custom from/to date range wired to existing _parse_date_range API.",
        "whats_pending": "",
    },
    "ADM-13": {
        "jul06": 0.92,
        "backend": "Done",
        "frontend": "Done",
        "overall": "Done",
        "whats_done": (
            "SupportTicket.due_at from priority SLA (high 4h / medium 24h / low 72h); "
            "overdue filter + badge in AdminSupport; no escalation automation."
        ),
        "whats_pending": "",
        "api": "support_sla.py, migration 0068",
    },
    "ADM-14": {
        "jul06": 0.92,
        "backend": "Done",
        "frontend": "Done",
        "overall": "Done",
        "whats_done": "AdminSettings exposes all PlatformSettings fields (commissions, fees, GST, flags).",
        "whats_pending": "",
        "notes": "Tracker correction — no missing fields in model",
    },
    "ORD-02": {
        "jul06": 0.92,
        "backend": "Done",
        "frontend": "Done",
        "overall": "Done",
        "whats_done": "Cart service_type supports delivery/dine_in/takeaway/drive_through (migration 0056, tests_cart_service_type.py).",
        "whats_pending": "",
        "notes": "Tracker correction — already implemented",
    },
}

SPRINT_BACKLOG_JUL06_FINAL = [
    (1, "Loyalty test isolation (keepdb + TransactionTestCase flush)", "13 backend tests deferred; seed LoyaltyProgramConfig/TierConfig in setUp"),
    (2, "Manual Razorpay E2E validation", "Live test keys for checkout, POS QR, kiosk (PAY-01/02)"),
    (3, "RazorpayX Payouts integration", "PAY-03 automated owner settlements — needs RazorpayX credentials + fund accounts"),
    (4, "Platform coupon redemption", "Wire MKT-03 PlatformCoupon into cart/checkout apply"),
    (5, "Frontend E2E + CI/CD pipeline", "Playwright suite + GitHub Actions (INF-05/06)"),
    (6, "Push notifications (FCM/APNs)", "NOTIF-02 mobile/web push; blocks ORD-09, ORD-08/CUST-13 live map"),
    (7, "Prod deploy + monitoring", "Staging/prod pipeline (INF-06)"),
]

SPRINT_BACKLOG_JUL07 = [
    (1, "Finish resolveMediaUrl() frontend sweep", "Takeaway, Delivery, PosMenuGrid, ApplicationReadOnlyPanel, OwnerSettings"),
    (2, "Platform coupon redemption at checkout", "Wire MKT-03 PlatformCoupon into cart/checkout apply"),
    (3, "Push notifications (FCM/APNs)", "NOTIF-02; agent assignment + live map alerts"),
    (4, "Manual Razorpay E2E validation", "Live test keys for checkout, POS QR, kiosk (PAY-01/02)"),
    (5, "RazorpayX Payouts integration", "PAY-03 automated owner settlements"),
    (6, "Frontend E2E + CI/CD pipeline", "Playwright suite + GitHub Actions (INF-05/06)"),
    (7, "Prod deploy + monitoring", "Staging/prod pipeline (INF-06)"),
]

# 07-Jul-2026 session deltas (media URL fix, KDS realtime, menu hardening)
JUL07_DELTAS: dict[str, dict] = {
    "INF-05": {
        "jul07": 0.80,
        "backend": "Partial",
        "frontend": "Partial",
        "overall": "Partial",
        "whats_done_append": "tests_kds_aggregation.py, tests_order_customer_utils.py added; 62 BE / 36 FE test files.",
        "whats_pending": "Loyalty test isolation; Playwright E2E; manual Razorpay E2E",
        "notes": "07-Jul: KDS aggregation + order customer utils test coverage",
    },
    "INF-07": {
        "jul07": 0.96,
        "backend": "Done",
        "frontend": "Partial",
        "overall": "Partial",
        "whats_done": (
            "rb/media_url_utils.py centralizes normalize/build/save paths; migration 0073 strips "
            "http hosts from DB; all upload endpoints save relative /media/ only; serializers "
            "build host-aware URLs at read time."
        ),
        "whats_pending": "5 frontend img src usages still bypass resolveMediaUrl (Takeaway, Delivery, POS grid, etc.)",
        "api": "rb/media_url_utils.py; migration 0073_normalize_media_url_storage_paths",
        "notes": "07-Jul: DB audit 0 http-prefixed media rows; upload + read-time host checks pass",
    },
    "INF-08": {
        "jul07": 0.92,
        "frontend": "Done",
        "overall": "Partial",
        "whats_done_append": "mediaUrl.ts resolveMediaUrl() + apiConfig getApiBaseUrl() uses backend port 8000 on LAN.",
        "whats_pending": "Remaining raw image src in 5 components",
        "api": "src/lib/mediaUrl.ts, src/lib/apiConfig.ts",
        "notes": "07-Jul: host-agnostic media rewrite on frontend",
    },
    "MENU-02": {
        "jul07": 0.94,
        "backend": "Done",
        "overall": "Done",
        "whats_done_append": "Migrations 0005-0007 dedupe platform categories, branch-scoped unique, cross-branch item repair.",
        "whats_pending": "",
        "api": "menu/migrations/0005-0007",
        "notes": "07-Jul: menu category data integrity hardening",
    },
    "MENU-05": {
        "jul07": 0.94,
        "backend": "Done",
        "frontend": "Done",
        "overall": "Done",
        "whats_done_append": "Upload stores /media/ relative path; API response host matches request Host header.",
        "whats_pending": "",
        "api": "MenuItemImageUploadView; save_media_storage_path",
        "notes": "07-Jul: verified upload + read-time URL host consistency",
    },
    "MENU-06": {
        "jul07": 0.93,
        "backend": "Done",
        "frontend": "Done",
        "overall": "Done",
        "whats_done_append": "menu_availability_service.py; KDS eighty-six/restock sync; StaffKdsUnavailableStrip.",
        "whats_pending": "",
        "api": "rb/menu_availability_service.py; useBranchKdsLiveUpdates",
        "notes": "07-Jul: realtime menu availability on KDS + customer flows",
    },
    "CUST-04": {
        "jul07": 0.94,
        "frontend": "Partial",
        "overall": "Partial",
        "whats_done_append": "RestaurantDetail + menu cards use getMenuItemImage/resolveMediaUrl.",
        "whats_pending": "Takeaway/Delivery deal.imageUrl still raw when truthy",
        "notes": "07-Jul: customer menu image host rewrite (partial)",
    },
    "CUST-12": {
        "jul07": 0.94,
        "frontend": "Done",
        "overall": "Done",
        "whats_done_append": "OrderDetail merge resolved; timeline type fix; OrderSupportDialog; ReorderButton retained.",
        "whats_pending": "",
        "notes": "07-Jul: order detail page stability + UI polish",
    },
    "CUST-18": {
        "jul07": 0.97,
        "backend": "Done",
        "overall": "Done",
        "whats_done_append": "public_api serializers use build_media_absolute_url for menu/restaurant images.",
        "whats_pending": "",
        "api": "public_api/serializers.py, public_api/services.py",
        "notes": "07-Jul: canonical public menu image URLs",
    },
    "STAFF-03": {
        "jul07": 0.98,
        "backend": "Done",
        "frontend": "Done",
        "overall": "Done",
        "whats_done": (
            "KDS aggregation service + queue service + BranchKdsConsumer WebSocket; "
            "StaffKdsTicketRail, StaffKdsAggregateStrip, StaffKdsUnavailableStrip; "
            "useBranchKdsLiveUpdates hook; kitchen prep batch model (migration 0066)."
        ),
        "whats_pending": "Optional drag-drop polish",
        "api": "rb/kds_*.py; ws/kds/branch/<id>/; kdsApi.ts",
        "notes": "07-Jul: full KDS realtime + aggregate ticket rail",
    },
    "OWN-OPS-02": {
        "jul07": 0.90,
        "frontend": "Done",
        "overall": "Partial",
        "whats_done_append": "OwnerLiveOrders aligned with KDS patterns; live order action bar updates.",
        "whats_pending": "Owner WebSocket dashboard feed",
        "notes": "07-Jul: owner live orders parity with staff KDS",
    },
    "OWN-OPS-03": {
        "jul07": 0.93,
        "frontend": "Done",
        "overall": "Done",
        "whats_done_append": "OwnerMenuItemDialog; OwnerMenuManagement image helpers; category image resolveMediaUrl.",
        "whats_pending": "",
        "notes": "07-Jul: owner menu UX + image URL helpers",
    },
    "ADM-14": {
        "jul07": 0.88,
        "frontend": "Done",
        "overall": "Partial",
        "whats_done_append": "AdminProfile.tsx page added; admin settings polish.",
        "whats_pending": "Platform settings env validation",
        "notes": "07-Jul: admin profile page",
    },
}

END_TO_END_FLOWS: list[dict] = [
    {
        "name": "Customer Marketplace (Discover → Pay → Track)",
        "steps": "Home → Search → Restaurant Detail → Cart → Checkout → Order Tracking",
        "prefixes": ["CUST-", "ORD-01", "ORD-02", "ORD-03", "ORD-05", "ORD-08", "PAY-01"],
    },
    {
        "name": "Delivery Order Flow",
        "steps": "Delivery browse → Restaurant → Cart (delivery) → Place → Agent dispatch → Deliver",
        "prefixes": ["CUST-05", "CUST-11", "ORD-03", "DEL-", "ORD-08"],
    },
    {
        "name": "Takeaway / Pickup Flow",
        "steps": "Takeaway browse → Order → Kitchen prep → Ready → Customer pickup",
        "prefixes": ["CUST-06", "CUST-11", "ORD-03", "OWN-OPS-06", "STAFF-07"],
    },
    {
        "name": "Dine-In & Table QR Flow",
        "steps": "Dine browse → Reserve OR QR table → Table order → Pay → Close",
        "prefixes": ["CUST-07", "CUST-09", "RES-", "ORD-03"],
    },
    {
        "name": "Drive-Through Flow",
        "steps": "Drive-through browse → Order → Queue → I'm here → Handoff",
        "prefixes": ["CUST-08", "ORD-03", "DEL-"],
    },
    {
        "name": "Restaurant Partner Onboarding",
        "steps": "Register → Upload docs → Admin review → Approve → Go live",
        "prefixes": ["PART-", "ADM-APP-"],
    },
    {
        "name": "Owner Operations (Menu → Orders → Analytics)",
        "steps": "Owner login → Menu CRUD → Live orders → Staff → Settlements",
        "prefixes": ["OWN-REST-", "OWN-OPS-", "MENU-"],
    },
    {
        "name": "Kitchen / Staff KDS Flow",
        "steps": "Staff login → KDS queue → Prep → Ready → Eighty-six / restock",
        "prefixes": ["STAFF-01", "STAFF-03", "MENU-06"],
    },
    {
        "name": "POS Counter Flow",
        "steps": "POS login → Menu grid → Order → Discount → Pay → Print KOT/Bill",
        "prefixes": ["POS-", "PAY-02", "PAY-04"],
    },
    {
        "name": "Kiosk Self-Service Flow",
        "steps": "Activate → Browse menu → Customize → Pay (Razorpay) → Ticket",
        "prefixes": ["KIOSK-", "PAY-05"],
    },
    {
        "name": "Delivery Agent Portal",
        "steps": "Register/KYC → Admin approve → Go online → Accept → Deliver → Earnings",
        "prefixes": ["DEL-"],
    },
    {
        "name": "Admin Platform Operations",
        "steps": "Admin login → Restaurants → Orders → Marketing → Support → Settings",
        "prefixes": ["ADM-", "AREA-", "RBAC-", "MKT-"],
    },
    {
        "name": "Payments & Settlements",
        "steps": "Customer pay → Bill split → Owner settlement → Agent COD/payout",
        "prefixes": ["PAY-"],
    },
]

SPRINT_BACKLOG_JUL06 = [
    (1, "Loyalty test isolation (keepdb + TransactionTestCase flush)", "13 backend tests deferred; seed LoyaltyProgramConfig/TierConfig in setUp"),
    (2, "Manual Razorpay E2E validation", "Live test keys for checkout, POS QR, kiosk (PAY-01/02)"),
    (3, "Admin orphan pages cleanup", "AdminQueue/Tables need platform APIs + AdminPanelLayout rewrite (ADM-15)"),
    (4, "Frontend E2E + CI/CD pipeline", "Playwright suite + GitHub Actions (INF-05/06)"),
    (5, "Platform-wide offers at checkout", "Wire MKT-01 offers into cart/checkout"),
    (6, "Push notifications (FCM/APNs)", "NOTIF-02 mobile/web push; DEL-06 assignment alerts"),
    (7, "Full admin partner onboarding", "ADM-07 backend endpoint for owner login, hours, commission"),
    (8, "Prod deploy + monitoring", "Staging/prod pipeline (INF-06)"),
]


def progress_col_key(col_header: str) -> str:
    """Map progress column header to audit dict key, e.g. '06-Jul' -> 'jul06'."""
    parts = (col_header or "").split("-")
    if len(parts) == 2 and parts[0].isdigit():
        return f"{parts[1].lower()}{parts[0]}"
    return col_header.lower().replace("-", "")


def append_text(existing: str | None, addition: str | None) -> str:
    existing = (existing or "").strip()
    addition = (addition or "").strip()
    if not addition:
        return existing
    if not existing:
        return addition
    if addition in existing:
        return existing
    return f"{existing}; {addition}"


def find_col(ws, header_row: int, name: str) -> int | None:
    for col in range(1, ws.max_column + 1):
        if ws.cell(header_row, col).value == name:
            return col
    return None


def to_float(value):
    if value is None or value == "":
        return None
    if isinstance(value, (int, float)):
        return float(value)
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def infer_overall(pct: float) -> str:
    for threshold, label in STATUS_FROM_PCT:
        if pct >= threshold:
            return label
    return "Not Started"


def load_audit() -> dict[str, dict]:
    with AUDIT_BASE.open(encoding="utf-8") as fh:
        raw = json.load(fh)
    audit: dict[str, dict] = {}
    for mid, entry in raw.items():
        e = dict(entry)
        e["jul03"] = float(e.pop("jul01", 0))
        audit[mid] = e
    for mid, delta in JUL03_DELTAS.items():
        if mid not in audit:
            audit[mid] = {}
        audit[mid].update(delta)
        if "jul03" in delta:
            audit[mid]["jul03"] = float(delta["jul03"])
    return audit


def insert_progress_column(ws, header_row: int, after_header: str, new_header: str) -> int:
    after_col = find_col(ws, header_row, after_header)
    if not after_col:
        raise ValueError(f"Column {after_header!r} not found on {ws.title}")
    if find_col(ws, header_row, new_header):
        return find_col(ws, header_row, new_header)  # type: ignore
    ws.insert_cols(after_col + 1)
    new_col = after_col + 1
    ws.cell(header_row, new_col).value = new_header
    return new_col


def ensure_progress_columns(wb) -> None:
    """Add 03-Jul progress columns (keep 01-Jul for comparison)."""
    insert_progress_column(wb["All Modules"], 4, PREV_COL, COL_PROGRESS)
    insert_progress_column(wb["By User Role"], 4, PREV_COL, COL_PROGRESS)
    insert_progress_column(wb["Critical Path"], 4, PREV_COL, COL_PROGRESS)
    insert_progress_column(wb["Dashboard"], 8, PREV_COL, COL_PROGRESS)
    po = wb["Phase Overview"]
    avg_prev = f"Avg {PREV_COL}"
    avg_new = f"Avg {COL_PROGRESS}"
    if find_col(po, 4, avg_prev):
        insert_progress_column(po, 4, avg_prev, avg_new)


def apply_audit_to_all_modules(
    wb,
    audit: dict[str, dict],
    *,
    progress_key: str = "jul03",
    updated_ids: set[str] | None = None,
) -> list[dict]:
    ws = wb["All Modules"]
    hdr = 4
    col_map = {name: find_col(ws, hdr, name) for name in [
        "Module ID", "Backend", "Frontend", "Overall Status", COL_PROGRESS, PREV_COL,
        "What's Done", "What's Pending", "API / Routes", "Notes",
    ]}
    updated_ids = updated_ids or set()

    ws.cell(2, 1).value = (
        f"Code audit snapshot {REPORT_DATE}  |  Yellow = updated since {PREV_COL}  |  158 sub-features"
    )

    rows_data = []
    for row in range(hdr + 1, ws.max_row + 1):
        mid = ws.cell(row, col_map["Module ID"]).value
        if not mid or not isinstance(mid, str) or "-" not in mid:
            continue
        mid = str(mid).strip()
        entry = audit.get(mid, {})
        prev_pct = to_float(ws.cell(row, col_map[PREV_COL]).value) if col_map.get(PREV_COL) else None
        prev_key = progress_col_key(PREV_COL)
        pct = float(entry.get(progress_key, entry.get(prev_key, prev_pct or 0.0)))

        cell = ws.cell(row, col_map[COL_PROGRESS])
        cell.value = round(pct, 2)
        if mid in updated_ids:
            cell.fill = UPDATE_FILL
            cell.font = UPDATE_FONT

        for key, col_name in [
            ("backend", "Backend"), ("frontend", "Frontend"), ("overall", "Overall Status"),
        ]:
            if key in entry and col_map.get(col_name):
                ws.cell(row, col_map[col_name]).value = entry[key]
        for key, col_name in [
            ("whats_done", "What's Done"), ("whats_pending", "What's Pending"),
            ("api", "API / Routes"), ("notes", "Notes"),
        ]:
            if key in entry and col_map.get(col_name):
                if key == "whats_pending" or entry[key]:
                    ws.cell(row, col_map[col_name]).value = entry[key]

        overall = entry.get("overall") or infer_overall(pct)
        ws.cell(row, col_map["Overall Status"]).value = overall
        frontend = ws.cell(row, col_map["Frontend"]).value
        rows_data.append({
            "id": mid,
            "pct": pct,
            "status": str(overall).lower(),
            "frontend": frontend,
            "entry": entry,
        })

    return rows_data


def apply_audit_to_sheet(
    wb,
    sheet_name: str,
    audit: dict[str, dict],
    extra_cols: dict[str, str] | None = None,
    *,
    progress_key: str = "jul03",
):
    ws = wb[sheet_name]
    hdr = 4
    col_id = find_col(ws, hdr, "Module ID")
    col_status = find_col(ws, hdr, "Status")
    col_prog = find_col(ws, hdr, COL_PROGRESS)
    extra_cols = extra_cols or {}

    for row in range(hdr + 1, ws.max_row + 1):
        mid = ws.cell(row, col_id).value
        if not mid:
            continue
        entry = audit.get(str(mid), {})
        if not entry:
            continue
        if col_prog:
            pct = entry.get(progress_key, entry.get("jul03", 0))
            ws.cell(row, col_prog).value = round(float(pct), 2)
        if col_status and entry.get("overall"):
            ws.cell(row, col_status).value = entry["overall"]
        for key, col_name in extra_cols.items():
            col = find_col(ws, hdr, col_name)
            if col and entry.get(key):
                ws.cell(row, col).value = entry[key]


def recompute_phase_overview(wb):
    ws = wb["Phase Overview"]
    hdr = 4
    am = wb["All Modules"]
    am_hdr = 4
    c_phase = find_col(am, am_hdr, "Phase")
    c_id = find_col(am, am_hdr, "Module ID")
    c_status = find_col(am, am_hdr, "Overall Status")
    c_prog = find_col(am, am_hdr, COL_PROGRESS)

    phase_stats: dict[str, dict] = {}
    current_phase = ""
    for row in range(am_hdr + 1, am.max_row + 1):
        phase_cell = am.cell(row, c_phase).value
        mid = am.cell(row, c_id).value
        if phase_cell and not mid:
            current_phase = str(phase_cell)
            continue
        if not mid:
            continue
        pct = to_float(am.cell(row, c_prog).value) or 0.0
        status = (am.cell(row, c_status).value or infer_overall(pct)).strip().lower()
        st = phase_stats.setdefault(current_phase, {"vals": [], "done": 0, "partial": 0, "ns": 0})
        st["vals"].append(pct)
        if status == "done":
            st["done"] += 1
        elif status == "partial":
            st["partial"] += 1
        else:
            st["ns"] += 1

    ws.cell(2, 1).value = f"Completion by project phase — {REPORT_DATE}"
    col_avg = find_col(ws, hdr, f"Avg {COL_PROGRESS}") or find_col(ws, hdr, COL_PROGRESS)

    for row in range(hdr + 1, ws.max_row + 1):
        phase_name = ws.cell(row, 1).value
        if not phase_name:
            continue
        stats = None
        for key, st in phase_stats.items():
            if key and (str(phase_name) in key or key in str(phase_name)):
                stats = st
                break
        if not stats or not stats["vals"]:
            continue
        avg = sum(stats["vals"]) / len(stats["vals"])
        ws.cell(row, 2, len(stats["vals"]))
        ws.cell(row, 3, stats["done"])
        ws.cell(row, 4, stats["partial"])
        ws.cell(row, 5, stats["ns"])
        if col_avg:
            cell = ws.cell(row, col_avg)
            cell.value = round(avg, 2)
            cell.number_format = "0%"
        status = "Strong" if avg >= 0.85 else "On Track" if avg >= 0.60 else "Needs Work"
        ws.cell(row, find_col(ws, hdr, "Status"), status)


def module_matches_prefix(mid: str, prefixes: list[str]) -> bool:
    return any(mid.startswith(p) if p.endswith("-") else mid == p for p in prefixes)


def recompute_dashboard(
    wb,
    rows_data: list[dict],
    audit: dict[str, dict],
    *,
    updated_count: int,
    tests_line: str | None = None,
):
    ws = wb["Dashboard"]
    ws.cell(2, 1).value = (
        f"Django REST + React/TS/Vite + MySQL  |  Report: {REPORT_DATE}  |  "
        f"158 sub-features  |  Tests: {tests_line or '283 BE (270 pass) / 100 FE'}"
    )

    pcts = [r["pct"] for r in rows_data]
    avg = sum(pcts) / len(pcts) if pcts else 0
    done = sum(1 for r in rows_data if r["status"] == "done")
    partial = sum(1 for r in rows_data if r["status"] == "partial")
    ns = len(rows_data) - done - partial
    fe_complete = sum(1 for r in rows_data if r.get("frontend") in ("Done", "N/A"))

    ws.cell(4, 1).value = f"{avg * 100:.0f}%"
    ws.cell(6, 1).value = f"{REPORT_DATE} snapshot"
    ws.cell(4, 3).value = str(done)
    ws.cell(4, 5).value = str(partial)
    ws.cell(4, 7).value = str(ns)
    ws.cell(4, 9).value = str(updated_count)
    ws.cell(6, 9).value = f"Since {PREV_COL}"
    ws.cell(4, 11).value = str(fe_complete)
    ws.cell(5, 11).value = "Frontend Complete"
    ws.cell(6, 11).value = "of 158 sub-features"

    by_id = {r["id"]: r for r in rows_data}
    row_hdr = 8
    col_prog = find_col(ws, row_hdr, COL_PROGRESS)

    for row in range(row_hdr + 1, ws.max_row + 1):
        area = ws.cell(row, 1).value
        if not area or area == "Top areas":
            break
        prefixes = AREA_ROLLUP.get(str(area), [])
        if not prefixes:
            continue
        matched = [by_id[mid] for mid in by_id if module_matches_prefix(mid, prefixes)]
        if not matched:
            continue
        avg_area = sum(m["pct"] for m in matched) / len(matched)
        ws.cell(row, 4).value = round(avg_area, 2)
        ws.cell(row, 4).number_format = "0%"
        if col_prog:
            ws.cell(row, col_prog).value = round(avg_area, 2)
            ws.cell(row, col_prog).number_format = "0%"
        bes, fes = [], []
        for m in matched:
            e = m.get("entry") or audit.get(m["id"], {})
            be = e.get("backend", "")
            fe = e.get("frontend", "")
            bes.append(1.0 if be == "Done" else 0.7 if be == "Partial" else 0.0 if be == "Not Started" else 0.5)
            fes.append(1.0 if fe == "Done" else 0.7 if fe == "Partial" else 0.0 if fe == "Not Started" else 0.5 if fe != "N/A" else None)
        if bes:
            ws.cell(row, 2).value = round(sum(bes) / len(bes), 2)
            ws.cell(row, 2).number_format = "0%"
        fe_vals = [v for v in fes if v is not None]
        if fe_vals:
            ws.cell(row, 3).value = round(sum(fe_vals) / len(fe_vals), 2)
            ws.cell(row, 3).number_format = "0%"


def update_sprint_backlog(wb, backlog: list | None = None):
    ws = wb["Sprint Backlog"]
    ws.cell(2, 1).value = f"Prioritized next build items — {REPORT_DATE} audit"
    hr = 4
    row = hr + 1
    for priority, epic, why in (backlog or SPRINT_BACKLOG):
        ws.cell(row, 1, priority)
        ws.cell(row, 2, epic)
        ws.cell(row, 3, why)
        row += 1
    for clear_row in range(row, row + 4):
        for c in range(1, 4):
            ws.cell(clear_row, c).value = None


def update_legend(wb):
    ws = wb["Legend"]
    ws.cell(2, 1).value = f"Guide for clients and stakeholders — {REPORT_DATE}"
    for row in range(4, 14):
        label = ws.cell(row, 1).value
        if label and PREV_COL in str(label):
            ws.cell(row, 1).value = str(label).replace(PREV_COL, COL_PROGRESS)
        desc = ws.cell(row, 2).value
        if desc and "01-Jul-2026" in str(desc):
            ws.cell(row, 2).value = str(desc).replace("01-Jul-2026", f"{REPORT_DATE}")


def apply_formatting(wb):
    sheets = [
        ("All Modules", 4, 4),
        ("By User Role", 4, 4),
        ("Critical Path", 4, 5),
        ("Dashboard", 8, 9),
        ("Phase Overview", 4, 5),
    ]
    for sheet_name, hdr, start in sheets:
        ws = wb[sheet_name]
        col_prog = find_col(ws, hdr, COL_PROGRESS) or find_col(ws, hdr, f"Avg {COL_PROGRESS}")
        if not col_prog:
            continue
        letter = get_column_letter(col_prog)
        last_row = ws.max_row
        for row in range(start, last_row + 1):
            cell = ws.cell(row, col_prog)
            if to_float(cell.value) is not None:
                cell.number_format = "0%"
        ws.conditional_formatting.add(
            f"{letter}{start}:{letter}{last_row}",
            DataBarRule(
                start_type="num", start_value=0,
                end_type="num", end_value=1,
                color=DATA_BAR_COLOR, showValue=True,
            ),
        )


def read_workbook_audit(wb) -> dict[str, dict]:
    ws = wb["All Modules"]
    hdr = 4
    col_map = {name: find_col(ws, hdr, name) for name in [
        "Module ID", "Backend", "Frontend", "Overall Status", PREV_COL,
        "What's Done", "What's Pending", "API / Routes", "Notes",
    ]}
    audit: dict[str, dict] = {}
    for row in range(hdr + 1, ws.max_row + 1):
        mid = ws.cell(row, col_map["Module ID"]).value
        if not mid or not isinstance(mid, str) or "-" not in mid:
            continue
        mid = str(mid).strip()
        prev_pct = to_float(ws.cell(row, col_map[PREV_COL]).value) if col_map.get(PREV_COL) else 0.0
        prev_key = progress_col_key(PREV_COL)
        audit[mid] = {
            prev_key: prev_pct or 0.0,
            "backend": ws.cell(row, col_map["Backend"]).value,
            "frontend": ws.cell(row, col_map["Frontend"]).value,
            "overall": ws.cell(row, col_map["Overall Status"]).value,
            "whats_done": ws.cell(row, col_map["What's Done"]).value or "",
            "whats_pending": ws.cell(row, col_map["What's Pending"]).value or "",
            "api": ws.cell(row, col_map["API / Routes"]).value or "",
            "notes": ws.cell(row, col_map["Notes"]).value or "",
        }
    return audit


def merge_jul06_deltas(audit: dict[str, dict]) -> dict[str, dict]:
    for mid, delta in JUL06_DELTAS.items():
        entry = audit.setdefault(mid, {})
        patch = dict(delta)
        if append := patch.pop("whats_done_append", None):
            entry["whats_done"] = append_text(entry.get("whats_done", ""), append)
        entry.update(patch)
        if "jul06" in patch:
            entry["jul06"] = float(patch["jul06"])
    return audit


def merge_jul06_final_deltas(audit: dict[str, dict]) -> dict[str, dict]:
    for mid, delta in JUL06_FINAL_DELTAS.items():
        entry = audit.setdefault(mid, {})
        patch = dict(delta)
        if append := patch.pop("whats_done_append", None):
            entry["whats_done"] = append_text(entry.get("whats_done", ""), append)
        entry.update(patch)
        if "jul06" in patch:
            entry["jul06"] = float(patch["jul06"])
    return audit


def merge_jul07_deltas(audit: dict[str, dict]) -> dict[str, dict]:
    for mid, delta in JUL07_DELTAS.items():
        entry = audit.setdefault(mid, {})
        patch = dict(delta)
        if append := patch.pop("whats_done_append", None):
            entry["whats_done"] = append_text(entry.get("whats_done", ""), append)
        entry.update(patch)
        if "jul07" in patch:
            entry["jul07"] = float(patch["jul07"])
    return audit


def merge_cust_flow_deltas(audit: dict[str, dict]) -> dict[str, dict]:
    for mid, delta in CUST_FLOW_DELTAS.items():
        entry = audit.setdefault(mid, {})
        patch = dict(delta)
        if append := patch.pop("whats_done_append", None):
            entry["whats_done"] = append_text(entry.get("whats_done", ""), append)
        entry.update(patch)
        if "jul06" in patch:
            entry["jul06"] = float(patch["jul06"])
    return audit


def snapshot_module_cells(wb, module_ids: set[str]) -> dict[str, dict[str, object]]:
    ws = wb["All Modules"]
    hdr = 4
    fields = [
        "Backend", "Frontend", "Overall Status", COL_PROGRESS,
        "What's Done", "What's Pending", "API / Routes", "Notes",
    ]
    col_map = {name: find_col(ws, hdr, name) for name in ["Module ID", *fields]}
    snap: dict[str, dict[str, object]] = {}
    for row in range(hdr + 1, ws.max_row + 1):
        mid = ws.cell(row, col_map["Module ID"]).value
        if not mid or str(mid).strip() not in module_ids:
            continue
        mid = str(mid).strip()
        snap[mid] = {
            field: ws.cell(row, col_map[field]).value if col_map.get(field) else None
            for field in fields
        }
    return snap


def print_cell_diff(before: dict[str, dict], after: dict[str, dict], module_ids: set[str]) -> list[str]:
    lines: list[str] = []
    for mid in sorted(module_ids):
        b = before.get(mid, {})
        a = after.get(mid, {})
        for field in b.keys() | a.keys():
            old = b.get(field)
            new = a.get(field)
            if old != new:
                lines.append(f"{mid} | {field}: {old!r} -> {new!r}")
    return lines


def main_jul03():
    global SOURCE, OUTPUT, REPORT_DATE, PREV_COL, COL_PROGRESS
    SOURCE = ROOT / "ReserveBites_Progress_Report_Jul01_new.xlsx"
    OUTPUT = ROOT / "ReserveBites_Progress_Report_Jul03.xlsx"
    REPORT_DATE = "03-Jul-2026"
    PREV_COL = "01-Jul"
    COL_PROGRESS = "03-Jul"

    if not SOURCE.exists():
        raise SystemExit(f"Source workbook not found: {SOURCE}")
    if not AUDIT_BASE.exists():
        raise SystemExit(f"Audit base not found: {AUDIT_BASE}")

    audit = load_audit()
    shutil.copy2(SOURCE, OUTPUT)
    wb = openpyxl.load_workbook(OUTPUT)

    ensure_progress_columns(wb)

    rows_data = apply_audit_to_all_modules(wb, audit, updated_ids=set(JUL03_DELTAS))
    apply_audit_to_sheet(wb, "By User Role", audit)
    apply_audit_to_sheet(
        wb, "Critical Path", audit,
        {"whats_pending": "Pending", "api": "API", "notes": "Notes"},
    )
    ws_cp = wb["Critical Path"]
    ws_cp.cell(2, 1).value = f"High/Critical priority items — {REPORT_DATE}"
    ws_br = wb["By User Role"]
    ws_br.cell(2, 1).value = f"Per-role feature completion — {REPORT_DATE}"

    recompute_phase_overview(wb)
    recompute_dashboard(wb, rows_data, audit, updated_count=len(JUL03_DELTAS))
    update_sprint_backlog(wb)
    update_legend(wb)
    apply_formatting(wb)

    wb.save(OUTPUT)
    avg = sum(r["pct"] for r in rows_data) / len(rows_data) * 100
    done = sum(1 for r in rows_data if r["status"] == "done")
    partial = sum(1 for r in rows_data if r["status"] == "partial")
    print(f"Generated {OUTPUT}")
    print(f"  Modules: {len(rows_data)} | Updated this pass: {len(JUL03_DELTAS)}")
    print(f"  Average: {avg:.1f}% | Done: {done} | Partial: {partial} | Not started: {len(rows_data)-done-partial}")


def main_jul06():
    global SOURCE, OUTPUT, REPORT_DATE, PREV_COL, COL_PROGRESS
    SOURCE = ROOT / "ReserveBites_Progress_Report_Jul03.xlsx"
    OUTPUT = ROOT / "ReserveBites_Progress_Report_Jul06.xlsx"
    REPORT_DATE = "06-Jul-2026"
    PREV_COL = "03-Jul"
    COL_PROGRESS = "06-Jul"

    if not SOURCE.exists():
        raise SystemExit(f"Source workbook not found: {SOURCE}")

    shutil.copy2(SOURCE, OUTPUT)
    wb = openpyxl.load_workbook(OUTPUT)

    ensure_progress_columns(wb)

    audit = merge_jul06_deltas(read_workbook_audit(wb))
    updated_ids = set(JUL06_DELTAS)

    before = snapshot_module_cells(wb, updated_ids)
    rows_data = apply_audit_to_all_modules(
        wb, audit, progress_key="jul06", updated_ids=updated_ids,
    )
    after = snapshot_module_cells(wb, updated_ids)
    diff_lines = print_cell_diff(before, after, updated_ids)

    apply_audit_to_sheet(wb, "By User Role", audit, progress_key="jul06")
    apply_audit_to_sheet(
        wb, "Critical Path", audit,
        {"whats_pending": "Pending", "api": "API", "notes": "Notes"},
        progress_key="jul06",
    )
    wb["Critical Path"].cell(2, 1).value = f"High/Critical priority items — {REPORT_DATE}"
    wb["By User Role"].cell(2, 1).value = f"Per-role feature completion — {REPORT_DATE}"

    recompute_phase_overview(wb)
    recompute_dashboard(
        wb,
        rows_data,
        audit,
        updated_count=len(JUL06_DELTAS),
        tests_line="289 BE / 107 FE",
    )
    update_sprint_backlog(wb, SPRINT_BACKLOG_JUL06)
    update_legend(wb)
    apply_formatting(wb)

    print("=== Cell diff (All Modules) - modules updated this pass ===")
    if diff_lines:
        for line in diff_lines:
            text = line.replace("\u2192", "->").replace("\u2014", "-")
            try:
                print(text)
            except UnicodeEncodeError:
                print(text.encode("ascii", "replace").decode("ascii"))
    else:
        print("(no changes detected)")

    fe_complete = sum(1 for r in rows_data if r.get("frontend") in ("Done", "N/A"))
    avg = sum(r["pct"] for r in rows_data) / len(rows_data) * 100
    done = sum(1 for r in rows_data if r["status"] == "done")
    partial = sum(1 for r in rows_data if r["status"] == "partial")
    print()
    print(f"Saving {OUTPUT}")
    print(f"  Modules: {len(rows_data)} | Updated this pass: {len(JUL06_DELTAS)}")
    print(f"  Average: {avg:.1f}% | Done: {done} | Partial: {partial} | Not started: {len(rows_data)-done-partial}")
    print(f"  Frontend complete: {fe_complete}/158")

    wb.save(OUTPUT)


def main_jul06_final():
    """Apply final 06-Jul session deltas on top of existing Jul06 workbook."""
    global SOURCE, OUTPUT, REPORT_DATE, PREV_COL, COL_PROGRESS
    SOURCE = ROOT / "ReserveBites_Progress_Report_Jul06.xlsx"
    OUTPUT = ROOT / "ReserveBites_Progress_Report_Jul06.xlsx"
    REPORT_DATE = "06-Jul-2026 (final)"
    PREV_COL = "03-Jul"
    COL_PROGRESS = "06-Jul"

    if not SOURCE.exists():
        raise SystemExit(f"Source workbook not found: {SOURCE}")

    wb = openpyxl.load_workbook(SOURCE)
    ensure_progress_columns(wb)

    audit = merge_jul06_final_deltas(read_workbook_audit(wb))
    updated_ids = set(JUL06_FINAL_DELTAS)

    before = snapshot_module_cells(wb, updated_ids)
    rows_data = apply_audit_to_all_modules(
        wb, audit, progress_key="jul06", updated_ids=updated_ids,
    )
    after = snapshot_module_cells(wb, updated_ids)
    diff_lines = print_cell_diff(before, after, updated_ids)

    apply_audit_to_sheet(wb, "By User Role", audit, progress_key="jul06")
    apply_audit_to_sheet(
        wb, "Critical Path", audit,
        {"whats_pending": "Pending", "api": "API", "notes": "Notes"},
        progress_key="jul06",
    )
    wb["Critical Path"].cell(2, 1).value = f"High/Critical priority items — {REPORT_DATE}"
    wb["By User Role"].cell(2, 1).value = f"Per-role feature completion — {REPORT_DATE}"

    recompute_phase_overview(wb)
    recompute_dashboard(
        wb,
        rows_data,
        audit,
        updated_count=len(JUL06_FINAL_DELTAS),
        tests_line="292 BE / 107 FE",
    )
    update_sprint_backlog(wb, SPRINT_BACKLOG_JUL06_FINAL)
    update_legend(wb)
    apply_formatting(wb)

    diff_path = ROOT / "scripts" / "jul06_final_diff.txt"
    diff_path.write_text("\n".join(diff_lines), encoding="utf-8")

    fe_complete = sum(1 for r in rows_data if r.get("frontend") in ("Done", "N/A"))
    avg = sum(r["pct"] for r in rows_data) / len(rows_data) * 100
    done = sum(1 for r in rows_data if r["status"] == "done")
    partial = sum(1 for r in rows_data if r["status"] == "partial")
    print("=== Cell diff (All Modules) - final pass ===")
    for line in diff_lines[:40]:
        print(line.replace("\u2192", "->"))
    if len(diff_lines) > 40:
        print(f"... and {len(diff_lines) - 40} more (see {diff_path})")
    print()
    print(f"Saving {OUTPUT}")
    print(f"  Modules: {len(rows_data)} | Updated this pass: {len(JUL06_FINAL_DELTAS)}")
    print(f"  Average: {avg:.1f}% | Done: {done} | Partial: {partial} | Not started: {len(rows_data)-done-partial}")
    print(f"  Frontend complete: {fe_complete}/158")

    summary_path = ROOT / "scripts" / "jul06_module_summary.txt"
    summary_lines = [
        f"{'ID':<10} {'BE':<12} {'FE':<12} {'Overall':<12} {'06-Jul':>6}  Pending",
        "-" * 100,
    ]
    for row in sorted(rows_data, key=lambda r: r["id"]):
        pending = (audit.get(row["id"], {}).get("whats_pending") or "")[:60]
        summary_lines.append(
            f"{row['id']:<10} {str(row.get('backend','')):<12} {str(row.get('frontend','')):<12} "
            f"{str(row.get('overall','')):<12} {row['pct']*100:5.0f}%  {pending}"
        )
    summary_path.write_text("\n".join(summary_lines), encoding="utf-8")
    print(f"  Full summary: {summary_path}")

    wb.save(OUTPUT)


def main_cust_flow():
    """Apply customer-flow cleanup deltas on top of existing Jul06 workbook."""
    global SOURCE, OUTPUT, REPORT_DATE, PREV_COL, COL_PROGRESS
    SOURCE = ROOT / "ReserveBites_Progress_Report_Jul06.xlsx"
    OUTPUT = ROOT / "ReserveBites_Progress_Report_Jul06.xlsx"
    REPORT_DATE = "06-Jul-2026 (cust-flow)"
    PREV_COL = "03-Jul"
    COL_PROGRESS = "06-Jul"

    if not SOURCE.exists():
        raise SystemExit(f"Source workbook not found: {SOURCE}")

    wb = openpyxl.load_workbook(SOURCE)
    ensure_progress_columns(wb)

    audit = merge_cust_flow_deltas(read_workbook_audit(wb))
    updated_ids = set(CUST_FLOW_DELTAS)

    before = snapshot_module_cells(wb, updated_ids)
    rows_data = apply_audit_to_all_modules(
        wb, audit, progress_key="jul06", updated_ids=updated_ids,
    )
    after = snapshot_module_cells(wb, updated_ids)
    diff_lines = print_cell_diff(before, after, updated_ids)

    apply_audit_to_sheet(wb, "By User Role", audit, progress_key="jul06")
    apply_audit_to_sheet(
        wb, "Critical Path", audit,
        {"whats_pending": "Pending", "api": "API", "notes": "Notes"},
        progress_key="jul06",
    )
    wb["Critical Path"].cell(2, 1).value = f"High/Critical priority items — {REPORT_DATE}"
    wb["By User Role"].cell(2, 1).value = f"Per-role feature completion — {REPORT_DATE}"

    recompute_phase_overview(wb)
    recompute_dashboard(
        wb,
        rows_data,
        audit,
        updated_count=len(CUST_FLOW_DELTAS),
        tests_line="333 BE / 107 FE",
    )
    update_sprint_backlog(wb, SPRINT_BACKLOG_JUL06_FINAL)
    update_legend(wb)
    apply_formatting(wb)

    cust_ids = sorted(CUST_FLOW_DELTAS)
    summary_path = ROOT / "scripts" / "jul06_cust_section.txt"
    summary_lines = [f"{'ID':<10} {'Overall':<12} {'06-Jul':>6}  Pending", "-" * 90]
    for row in sorted(rows_data, key=lambda r: r["id"]):
        if row["id"] not in CUST_FLOW_DELTAS:
            continue
        pending = (audit.get(row["id"], {}).get("whats_pending") or "")[:70]
        summary_lines.append(
            f"{row['id']:<10} {str(row.get('overall','')):<12} {row['pct']*100:5.0f}%  {pending}"
        )
    summary_path.write_text("\n".join(summary_lines), encoding="utf-8")

    fe_complete = sum(1 for r in rows_data if r.get("frontend") in ("Done", "N/A"))
    avg = sum(r["pct"] for r in rows_data) / len(rows_data) * 100
    done = sum(1 for r in rows_data if r["status"] == "done")
    partial = sum(1 for r in rows_data if r["status"] == "partial")
    print("=== CUST-flow pass ===")
    for line in diff_lines[:30]:
        print(line.replace("\u2192", "->"))
    print()
    print(f"Saving {OUTPUT}")
    print(f"  Updated: {len(CUST_FLOW_DELTAS)} modules | Average: {avg:.1f}% | Done: {done} | Partial: {partial}")
    print(f"  Frontend complete: {fe_complete}/158")
    print(f"  CUST section: {summary_path}")
    wb.save(OUTPUT)


def merge_admin_batch_deltas(audit: dict) -> dict:
    for mid, delta in ADMIN_BATCH_DELTAS.items():
        entry = audit.setdefault(mid, {})
        for key, value in delta.items():
            if key == "whats_done_append":
                prev = entry.get("whats_done") or ""
                entry["whats_done"] = f"{prev} {value}".strip() if prev else value
            else:
                entry[key] = value
    return audit


def main_admin_batch():
    """Apply admin-batch deltas on top of existing Jul06 workbook."""
    global SOURCE, OUTPUT, REPORT_DATE, PREV_COL, COL_PROGRESS
    SOURCE = ROOT / "ReserveBites_Progress_Report_Jul06.xlsx"
    OUTPUT = ROOT / "ReserveBites_Progress_Report_Jul06.xlsx"
    REPORT_DATE = "06-Jul-2026 (admin-batch)"
    PREV_COL = "03-Jul"
    COL_PROGRESS = "06-Jul"

    if not SOURCE.exists():
        raise SystemExit(f"Source workbook not found: {SOURCE}")

    wb = openpyxl.load_workbook(SOURCE)
    ensure_progress_columns(wb)

    audit = merge_admin_batch_deltas(read_workbook_audit(wb))
    updated_ids = set(ADMIN_BATCH_DELTAS)

    before = snapshot_module_cells(wb, updated_ids)
    rows_data = apply_audit_to_all_modules(
        wb, audit, progress_key="jul06", updated_ids=updated_ids,
    )
    after = snapshot_module_cells(wb, updated_ids)
    diff_lines = print_cell_diff(before, after, updated_ids)

    apply_audit_to_sheet(wb, "By User Role", audit, progress_key="jul06")
    apply_audit_to_sheet(
        wb, "Critical Path", audit,
        {"whats_pending": "Pending", "api": "API", "notes": "Notes"},
        progress_key="jul06",
    )
    wb["Critical Path"].cell(2, 1).value = f"High/Critical priority items — {REPORT_DATE}"
    wb["By User Role"].cell(2, 1).value = f"Per-role feature completion — {REPORT_DATE}"

    recompute_phase_overview(wb)
    recompute_dashboard(
        wb,
        rows_data,
        audit,
        updated_count=len(ADMIN_BATCH_DELTAS),
        tests_line="337 BE / 107 FE",
    )
    update_sprint_backlog(wb, SPRINT_BACKLOG_JUL06_FINAL)
    update_legend(wb)
    apply_formatting(wb)

    summary_path = ROOT / "scripts" / "jul06_admin_batch_section.txt"
    summary_lines = [f"{'ID':<12} {'Overall':<12} {'06-Jul':>6}  Pending", "-" * 90]
    for row in sorted(rows_data, key=lambda r: r["id"]):
        if row["id"] not in ADMIN_BATCH_DELTAS:
            continue
        pending = (audit.get(row["id"], {}).get("whats_pending") or "")[:70]
        summary_lines.append(
            f"{row['id']:<12} {str(row.get('overall', '')):<12} {row['pct']*100:5.0f}%  {pending}"
        )
    summary_path.write_text("\n".join(summary_lines), encoding="utf-8")

    fe_complete = sum(1 for r in rows_data if r.get("frontend") in ("Done", "N/A"))
    avg = sum(r["pct"] for r in rows_data) / len(rows_data) * 100
    done = sum(1 for r in rows_data if r["status"] == "done")
    partial = sum(1 for r in rows_data if r["status"] == "partial")
    print("=== Admin-batch pass ===")
    for line in diff_lines[:40]:
        print(line.replace("\u2192", "->"))
    print()
    print(f"Saving {OUTPUT}")
    print(f"  Updated: {len(ADMIN_BATCH_DELTAS)} modules | Average: {avg:.1f}% | Done: {done} | Partial: {partial}")
    print(f"  Frontend complete: {fe_complete}/158")
    print(f"  Admin section: {summary_path}")
    wb.save(OUTPUT)


def flow_matches_module(mid: str, prefixes: list[str]) -> bool:
    return any(mid.startswith(p) if p.endswith("-") else mid == p for p in prefixes)


def build_flow_overview(wb, rows_data: list[dict], *, progress_col: str):
    """End-to-end business flow completion sheet."""
    from openpyxl.formatting.rule import DataBarRule

    title_fill = PatternFill("solid", fgColor="F97316")
    hdr_fill = PatternFill("solid", fgColor="1E293B")
    hdr_font = Font(name="Calibri", size=10, bold=True, color="FFFFFF")
    body_font = Font(name="Calibri", size=10, color="334155")
    bold_font = Font(name="Calibri", size=10, bold=True, color="334155")

    if "Flow Overview" in wb.sheetnames:
        del wb["Flow Overview"]
    ws = wb.create_sheet("Flow Overview", 2)

    ws.merge_cells("A1:J1")
    ws.cell(1, 1, "END-TO-END FLOW OVERVIEW").fill = title_fill
    ws.cell(1, 1).font = Font(name="Calibri", size=16, bold=True, color="FFFFFF")
    ws.row_dimensions[1].height = 30

    ws.merge_cells("A2:J2")
    ws.cell(2, 1, f"Business flow completion — {REPORT_DATE}  |  Avg % = mean of mapped sub-features")
    ws.cell(2, 1).fill = PatternFill("solid", fgColor="EA580C")
    ws.cell(2, 1).font = Font(name="Calibri", size=10, color="FFFFFF")

    headers = [
        "#", "Business Flow", "Steps", "Modules", "Done", "Partial",
        "Not Started", f"Avg {progress_col}", "Status", "Key Gaps",
    ]
    hr = 4
    for c, h in enumerate(headers, 1):
        cell = ws.cell(hr, c, h)
        cell.fill = hdr_fill
        cell.font = hdr_font
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
    ws.row_dimensions[hr].height = 28

    by_id = {r["id"]: r for r in rows_data}
    row = hr + 1
    flow_avgs: list[float] = []

    for idx, flow in enumerate(END_TO_END_FLOWS, 1):
        matched = [by_id[mid] for mid in by_id if flow_matches_module(mid, flow["prefixes"])]
        if not matched:
            continue
        done = sum(1 for m in matched if m["status"] == "done")
        partial = sum(1 for m in matched if m["status"] == "partial")
        ns = len(matched) - done - partial
        avg = sum(m["pct"] for m in matched) / len(matched)
        flow_avgs.append(avg)
        status = "Strong" if avg >= 0.85 else "On Track" if avg >= 0.60 else "Needs Work"

        gaps = []
        for m in sorted(matched, key=lambda x: x["pct"]):
            if m["pct"] < 0.85:
                entry = m.get("entry") or {}
                pending = (entry.get("whats_pending") or "").strip()
                if pending:
                    gaps.append(f"{m['id']}: {pending[:60]}")
                elif m["pct"] < 0.70:
                    gaps.append(m["id"])
            if len(gaps) >= 3:
                break
        gap_text = "; ".join(gaps) if gaps else "—"

        vals = [idx, flow["name"], flow["steps"], len(matched), done, partial, ns, round(avg, 2), status, gap_text]
        for c, v in enumerate(vals, 1):
            cell = ws.cell(row, c, v)
            cell.font = bold_font if c == 2 else body_font
            cell.alignment = Alignment(vertical="top", wrap_text=c in {2, 3, 10})
            if c == 8:
                cell.number_format = "0%"
                cell.alignment = Alignment(horizontal="center")
            if c in {4, 5, 6, 7, 9}:
                cell.alignment = Alignment(horizontal="center")
        row += 1

    if flow_avgs:
        ws.merge_cells(start_row=row + 1, start_column=1, end_row=row + 1, end_column=3)
        ws.cell(row + 1, 1, "PLATFORM OVERALL (flow average)").font = bold_font
        overall_cell = ws.cell(row + 1, 8, round(sum(flow_avgs) / len(flow_avgs), 2))
        overall_cell.number_format = "0%"
        overall_cell.font = Font(name="Calibri", size=12, bold=True, color="EA580C")

    ws.conditional_formatting.add(
        f"H{hr + 1}:H{row - 1}",
        DataBarRule(start_type="num", start_value=0, end_type="num", end_value=1, color=DATA_BAR_COLOR, showValue=True),
    )
    widths = [5, 34, 42, 10, 8, 8, 12, 12, 12, 48]
    for i, w in enumerate(widths, 1):
        ws.column_dimensions[get_column_letter(i)].width = w
    ws.freeze_panes = f"A{hr + 1}"


def update_dashboard_notes_jul07(wb):
    """Refresh Dashboard area notes for 07-Jul snapshot."""
    notes = {
        "Customer Marketplace": "public_api canonical; media URL host rewrite (backend done, 5 FE img gaps remain)",
        "Menu Management": "Category dedupe migrations; relative /media/ storage; KDS availability sync",
        "Restaurant Staff Panel": "KDS realtime WS + aggregation + ticket rail + eighty-six strip at 98%",
        "Orders & Checkout": "OrderDetail merge stable; order customer utils; cart multi-channel live",
        "Testing & QA": "62 BE test files / 36 FE vitest; KDS + order utils tests added",
        "DevOps / Production": "No CI/CD yet — highest infra gap",
    }
    ws = wb["Dashboard"]
    for row in range(9, ws.max_row + 1):
        area = ws.cell(row, 1).value
        if area in notes:
            ws.cell(row, 8).value = notes[area]


def main_jul07():
    global SOURCE, OUTPUT, REPORT_DATE, PREV_COL, COL_PROGRESS
    SOURCE = ROOT / "ReserveBites_Progress_Report_Jul06.xlsx"
    OUTPUT = ROOT / "ReserveBites_Progress_Report_Jul07.xlsx"
    REPORT_DATE = "07-Jul-2026"
    PREV_COL = "06-Jul"
    COL_PROGRESS = "07-Jul"

    if not SOURCE.exists():
        raise SystemExit(f"Source workbook not found: {SOURCE}")

    shutil.copy2(SOURCE, OUTPUT)
    wb = openpyxl.load_workbook(OUTPUT)

    ensure_progress_columns(wb)

    audit = merge_jul07_deltas(read_workbook_audit(wb))
    updated_ids = set(JUL07_DELTAS)

    before = snapshot_module_cells(wb, updated_ids)
    rows_data = apply_audit_to_all_modules(
        wb, audit, progress_key="jul07", updated_ids=updated_ids,
    )
    after = snapshot_module_cells(wb, updated_ids)
    diff_lines = print_cell_diff(before, after, updated_ids)

    apply_audit_to_sheet(wb, "By User Role", audit, progress_key="jul07")
    apply_audit_to_sheet(
        wb, "Critical Path", audit,
        {"whats_pending": "Pending", "api": "API", "notes": "Notes"},
        progress_key="jul07",
    )
    wb["Critical Path"].cell(2, 1).value = f"High/Critical priority items — {REPORT_DATE}"
    wb["By User Role"].cell(2, 1).value = f"Per-role feature completion — {REPORT_DATE}"

    recompute_phase_overview(wb)
    recompute_dashboard(
        wb,
        rows_data,
        audit,
        updated_count=len(JUL07_DELTAS),
        tests_line="62 BE files / 36 FE tests",
    )
    update_dashboard_notes_jul07(wb)
    build_flow_overview(wb, rows_data, progress_col=COL_PROGRESS)
    update_sprint_backlog(wb, SPRINT_BACKLOG_JUL07)
    update_legend(wb)
    apply_formatting(wb)

    print("=== 07-Jul pass ===")
    if diff_lines:
        for line in diff_lines[:40]:
            print(line.replace("\u2192", "->"))
    print()
    wb.save(OUTPUT)
    avg = sum(r["pct"] for r in rows_data) / len(rows_data) * 100
    done = sum(1 for r in rows_data if r["status"] == "done")
    partial = sum(1 for r in rows_data if r["status"] == "partial")
    fe_complete = sum(1 for r in rows_data if r.get("frontend") in ("Done", "N/A"))
    print(f"Generated {OUTPUT}")
    print(f"  Sheets: {', '.join(wb.sheetnames)}")
    print(f"  Modules: {len(rows_data)} | Updated this pass: {len(JUL07_DELTAS)}")
    print(f"  Average: {avg:.1f}% | Done: {done} | Partial: {partial} | Not started: {len(rows_data)-done-partial}")
    print(f"  Frontend complete: {fe_complete}/158")


def main():
    parser = argparse.ArgumentParser(description="Update ReserveBites progress tracker")
    parser.add_argument("--jul07", action="store_true", help="Generate 07-Jul snapshot from Jul06 workbook")
    parser.add_argument("--jul03", action="store_true", help="Regenerate 03-Jul snapshot only")
    parser.add_argument("--final", action="store_true", help="Apply final 06-Jul deltas to Jul06 workbook")
    parser.add_argument("--cust-flow", action="store_true", help="Apply customer-flow deltas to Jul06 workbook")
    parser.add_argument("--admin-batch", action="store_true", help="Apply admin-batch deltas to Jul06 workbook")
    args = parser.parse_args()
    if args.jul07:
        main_jul07()
    elif args.jul03:
        main_jul03()
    elif args.cust_flow:
        main_cust_flow()
    elif args.admin_batch:
        main_admin_batch()
    elif args.final:
        main_jul06_final()
    else:
        main_jul06()


if __name__ == "__main__":
    main()
