"""
Create ReserveBites_Progress_Report_Jul01.xlsx from Jun30 baseline.

01-Jul-2026 audit: codebase walk + alignment of stale admin tracker rows.
"""

from __future__ import annotations

import shutil
from pathlib import Path

import openpyxl
from openpyxl.formatting.rule import DataBarRule
from openpyxl.styles import Font, PatternFill
from openpyxl.utils import get_column_letter

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "ReserveBites_Progress_Report_Jun30.xlsx"
OUTPUT = ROOT / "ReserveBites_Progress_Report_Jul01.xlsx"

COL_PREV = "30-Jun"
COL_CUR = "01-Jul"
UPDATE_FILL = PatternFill(start_color="F9C74F", end_color="F9C74F", fill_type="solid")
UPDATE_FONT = Font(bold=True, color="1F2937")
DATA_BAR_COLOR = "638EC6"

NOTE_CART = (
    "Audit (01-Jul): Cart.service_type only supports delivery/dine_in; "
    "takeaway/drive-through bypass server cart or risk mode mismatch."
)
NOTE_LEGACY = (
    "Audit (01-Jul): Legacy /api/discover/ still used by Cart.tsx and TableOrderPage.tsx "
    "(public_api on Index, Search, RestaurantDetail, service browse pages)."
)
NOTE_MOCK = (
    "Audit (01-Jul): DineCollection.tsx and SavedRestaurants.tsx still use mockData; no favorites API."
)
NOTE_DOUBLE_NOTIF = (
    "01-Jul: Regression tests assert single NEW_ORDER on drive-through/POS "
    "(tests_payment_regression, tests_pos_razorpay); push notifications still pending."
)
NOTE_PAY_E2E = (
    "137 backend tests incl. checkout/payment/POS/kiosk; "
    "manual E2E with live Razorpay test keys still pending."
)
NOTE_PUBLIC_API = (
    "public_api live at /api/public/; Cart/table flows still on legacy discover URLs."
)
NOTE_ADMIN_LIVE = (
    "01-Jul audit: AdminPanelLayout pages wired to adminPlatformApi / adminRestaurantApi / "
    "adminDeliveryAgentApi — no longer mock-only."
)
NOTE_ORPHAN_ADMIN = (
    "Orphan/unrouted: AdminCoupons (mock), AdminQueue (seed), AdminTables (mock); "
    "AdminFoodItems/AdminCatalogRestaurants API-ready but not in App.tsx routes."
)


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


def append_note(existing: str | None, note: str) -> str:
    text = (existing or "").strip()
    if not text or text in ("—", "-", "…"):
        return note
    if note in text:
        return text
    return f"{text} | {note}"


def insert_col_after(ws, after_col: int, header_row: int, title: str) -> int:
    ws.insert_cols(after_col + 1)
    new_col = after_col + 1
    ws.cell(header_row, new_col).value = title
    return new_col


# 01-Jul %, status, and text — audit-backed (Jul 1, 2026)
MODULE_UPDATES: dict[str, dict] = {
    # ── Orders & cart ──────────────────────────────────────────────────────
    "ORD-01": {
        "jul01": 0.92,
        "overall": "Partial",
        "backend": "Done",
        "whats_done": "Order, OrderItem, Bill, checkout session models; all 6 order channels",
        "whats_pending": "Admin platform-wide order polish; edge-case status transitions",
        "api": "/api/orders/*, order_models.py",
    },
    "ORD-02": {
        "jul01": 0.75,
        "overall": "Partial",
        "backend": "Done",
        "whats_pending": "Extend service_type for takeaway/drive-through; guest cart sync",
        "notes_override": NOTE_CART,
    },
    "ORD-04": {
        "jul01": 0.88,
        "overall": "Partial",
        "backend": "Done",
        "whats_pending": "WebSocket real-time updates",
    },
    "ORD-07": {
        "jul01": 0.85,
        "overall": "Partial",
        "backend": "Done",
        "frontend": "Partial",
        "whats_done": "AdminOrders.tsx → adminPlatformApi.orders + orderDetail; filters/pagination",
        "whats_pending": "Bulk actions; export",
        "api": "/api/admin/orders/",
        "notes_override": NOTE_ADMIN_LIVE,
    },
    "ORD-09": {
        "jul01": 0.61,
        "overall": "Partial",
        "backend": "Partial",
        "whats_done": "NEW_ORDER on all 6 placement paths; regression tests enforce count=1",
        "whats_pending": "Push notifications; SMS",
        "notes_override": NOTE_DOUBLE_NOTIF,
    },
    # ── Customer marketplace ─────────────────────────────────────────────────
    "CUST-02": {
        "jul01": 0.72,
        "notes": [NOTE_LEGACY],
    },
    "CUST-04": {"jul01": 0.75, "notes": [NOTE_LEGACY]},
    "CUST-07": {"jul01": 0.45, "notes": [NOTE_MOCK]},
    "CUST-09": {
        "jul01": 0.35,
        "overall": "Partial",
        "backend": "Not Started",
        "whats_pending": "Favorites/saved-restaurants API + wire SavedRestaurants.tsx",
        "notes_override": NOTE_MOCK,
    },
    "CUST-10": {"jul01": 0.65, "notes": [NOTE_CART, NOTE_LEGACY]},
    "CUST-11": {
        "jul01": 0.70,
        "whats_done": "Checkout: COD + Razorpay for delivery/dine-in/takeaway; drive-through in RestaurantDriveThrough",
        "whats_pending": "Past orders polish; checkout edge cases",
    },
    "CUST-15": {"notes_override": NOTE_MOCK},
    "CUST-18": {
        "jul01": 0.85,
        "whats_pending": "Migrate Cart/table off legacy discover; remove mock browse pages",
        "notes": [NOTE_PUBLIC_API, NOTE_MOCK],
    },
    # ── Payments ─────────────────────────────────────────────────────────────
    "PAY-01": {
        "jul01": 0.72,
        "whats_pending": "Manual E2E with live Razorpay test keys",
        "notes": [NOTE_PAY_E2E],
    },
    "PAY-02": {
        "jul01": 0.65,
        "whats_pending": "Manual Razorpay widget E2E",
    },
    # ── Menu / public API ────────────────────────────────────────────────────
    "MENU-08": {
        "jul01": 0.85,
        "whats_pending": "Migrate Cart.tsx and TableOrderPage off legacy discover URLs",
        "notes": [NOTE_PUBLIC_API],
    },
    # ── POS / Kiosk ──────────────────────────────────────────────────────────
    "POS-01": {
        "jul01": 0.72,
        "whats_done": "POST /api/orders/pos/, bills, splits, amendments; PosRazorpayModal; browser KOT/bill print",
        "whats_pending": "Hardware ticket printer; manual POS Razorpay E2E",
    },
    "KIOSK-02": {"jul01": 0.90, "overall": "Done", "backend": "Done"},
    "KIOSK-03": {"jul01": 0.82},
    # ── Admin platform (stale rows corrected 01-Jul) ─────────────────────────
    "ADM-02": {
        "jul01": 0.88,
        "overall": "Partial",
        "backend": "Done",
        "frontend": "Partial",
        "whats_done": "AdminDashboard → adminPlatformApi.dashboard(); live KPIs + revenue chart",
        "whats_pending": "Deeper drill-downs",
        "api": "/api/admin/dashboard/",
        "notes_override": NOTE_ADMIN_LIVE,
    },
    "ADM-03": {
        "jul01": 0.85,
        "overall": "Partial",
        "backend": "Done",
        "frontend": "Partial",
        "whats_done": "AdminUsers list/detail; block/unblock; role change via adminPlatformApi",
        "api": "/api/admin/users/",
        "notes_override": NOTE_ADMIN_LIVE,
    },
    "ADM-04": {
        "jul01": 0.88,
        "overall": "Partial",
        "backend": "Done",
        "frontend": "Partial",
        "whats_done": "AdminRestaurants: pending approvals + live all-restaurants tab via adminRestaurantApi",
        "whats_pending": "Bulk ops",
        "notes_override": NOTE_ADMIN_LIVE,
    },
    "ADM-05": {
        "jul01": 0.82,
        "overall": "Partial",
        "backend": "Done",
        "frontend": "Partial",
        "whats_done": "AdminRestaurantDetail + incomplete draft detail panels with live APIs",
        "notes_override": NOTE_ADMIN_LIVE,
    },
    "ADM-06": {
        "jul01": 0.82,
        "overall": "Partial",
        "backend": "Done",
        "frontend": "Partial",
        "whats_done": "AdminRestaurants branches route → adminRestaurantApi branch list",
        "api": "/admin/restaurants/branches",
        "notes_override": NOTE_ADMIN_LIVE,
    },
    "ADM-08": {
        "jul01": 0.85,
        "overall": "Partial",
        "backend": "Done",
        "frontend": "Partial",
        "whats_done": "AdminOrders live list + detail + filters",
        "api": "/api/admin/orders/",
        "notes_override": NOTE_ADMIN_LIVE,
    },
    "ADM-09": {
        "jul01": 0.82,
        "overall": "Partial",
        "backend": "Done",
        "frontend": "Partial",
        "whats_done": "AdminFinancials → adminPlatformApi.financials",
        "api": "/api/admin/financials/",
        "notes_override": NOTE_ADMIN_LIVE,
    },
    "ADM-10": {
        "jul01": 0.82,
        "overall": "Partial",
        "backend": "Done",
        "frontend": "Partial",
        "whats_done": "AdminAgents + AdminAddDeliveryAgent → adminDeliveryAgentApi",
        "api": "/api/admin/delivery-agents/",
        "notes_override": NOTE_ADMIN_LIVE,
    },
    "ADM-11": {
        "jul01": 0.78,
        "overall": "Partial",
        "backend": "Done",
        "frontend": "Partial",
        "whats_done": "AdminMarketing banners/offers CRUD via adminPlatformApi",
        "notes_override": NOTE_ADMIN_LIVE,
    },
    "ADM-12": {
        "jul01": 0.75,
        "overall": "Partial",
        "backend": "Done",
        "frontend": "Partial",
        "whats_done": "AdminAnalytics charts from adminPlatformApi.analytics",
        "notes_override": NOTE_ADMIN_LIVE,
    },
    "ADM-13": {
        "jul01": 0.78,
        "overall": "Partial",
        "backend": "Done",
        "frontend": "Partial",
        "whats_done": "AdminSupport tickets list/detail/reply",
        "notes_override": NOTE_ADMIN_LIVE,
    },
    "ADM-14": {
        "jul01": 0.72,
        "overall": "Partial",
        "backend": "Done",
        "frontend": "Partial",
        "whats_done": "AdminSettings load/save via adminPlatformApi",
        "notes_override": NOTE_ADMIN_LIVE,
    },
    "ADM-15": {
        "jul01": 0.35,
        "overall": "Partial",
        "backend": "Partial",
        "frontend": "Partial",
        "whats_done": "Routed admin panel 20+ pages on AdminPanelLayout",
        "whats_pending": "Wire/remove orphan pages: Coupons, Queue, Tables; route catalog admin pages",
        "notes_override": NOTE_ORPHAN_ADMIN,
    },
    # ── Marketing / reservations ─────────────────────────────────────────────
    "MKT-02": {
        "jul01": 0.78,
        "overall": "Partial",
        "backend": "Done",
        "frontend": "Partial",
        "whats_done": "AdminMarketing + AdminAddOfferBanner live",
        "notes_override": NOTE_ADMIN_LIVE,
    },
    "MKT-03": {
        "jul01": 0.15,
        "overall": "Partial",
        "backend": "Not Started",
        "frontend": "Partial",
        "whats_pending": "AdminCoupons mock page unrouted; needs backend + route",
        "notes_override": "AdminCoupons.tsx local mock only — not in App.tsx routes",
    },
    "RES-06": {
        "jul01": 0.82,
        "overall": "Partial",
        "backend": "Done",
        "frontend": "Partial",
        "whats_done": "AdminBookings → useAdminReservations hook (live API)",
        "api": "/api/admin/reservations/",
        "notes_override": NOTE_ADMIN_LIVE,
    },
    # ── Inventory ────────────────────────────────────────────────────────────
    "INV-01": {
        "jul01": 0.58,
        "overall": "Partial",
        "backend": "Done",
        "frontend": "Partial",
        "whats_done": "inventory Django app: items, ingredients, stock, purchase requests; owner+staff UI",
        "whats_pending": "inventory/tests.py empty; admin inventory view",
    },
    # ── Testing / infra ──────────────────────────────────────────────────────
    "INF-05": {
        "jul01": 0.60,
        "overall": "Partial",
        "backend": "Partial",
        "frontend": "Not Started",
        "whats_done": "137 backend test methods (checkout, payment regression, POS, kiosk, reservations, public_api)",
        "whats_pending": "Frontend E2E; live payment manual E2E",
        "notes_override": NOTE_PAY_E2E,
    },
    "INF-06": {
        "jul01": 0.05,
        "overall": "Not Started",
        "whats_pending": "CI/CD pipeline, staging deploy, monitoring",
    },
    # ── Notifications ────────────────────────────────────────────────────────
    "NOTIF-01": {"jul01": 0.72},
    "NOTIF-02": {
        "jul01": 0.05,
        "overall": "Not Started",
        "whats_pending": "FCM/APNs push notifications",
    },
}

DASHBOARD_AREA_UPDATES = {
    "Admin Panel (Approvals + RBAC)": {
        "backend": 0.88,
        "frontend": 0.82,
        "combined": 0.85,
        "jul01": 0.85,
        "notes": "Platform admin pages live via adminPlatformApi; orphan mock pages remain",
    },
    "Customer Marketplace": {
        "backend": 0.55,
        "combined": 0.58,
        "jul01": 0.58,
        "notes": "public_api on discovery; mockData on DineCollection/SavedRestaurants; legacy cart paths",
    },
    "Orders & Checkout": {
        "backend": 0.78,
        "frontend": 0.55,
        "combined": 0.66,
        "jul01": 0.72,
        "notes": "6 channels live; cart service_type gap for takeaway/drive-through",
    },
    "Payments": {
        "backend": 0.72,
        "frontend": 0.55,
        "combined": 0.64,
        "jul01": 0.68,
        "notes": NOTE_PAY_E2E,
    },
    "POS": {
        "backend": 0.65,
        "combined": 0.62,
        "jul01": 0.62,
        "notes": "POS API + Razorpay QR poll + browser print; hardware printer pending",
    },
    "Kiosk": {
        "backend": 0.85,
        "combined": 0.88,
        "jul01": 0.88,
        "notes": "Live menu + Razorpay; 16 kiosk tests",
    },
    "Testing & QA": {
        "backend": 0.60,
        "combined": 0.58,
        "jul01": 0.60,
        "notes": "137 backend tests; 1 frontend test file",
    },
    "Notifications": {
        "jul01": 0.70,
        "notes": "In-app NEW_ORDER all channels; duplicate issue test-covered; push not started",
    },
    "Menu Management": {
        "jul01": 0.94,
        "notes": "Owner/admin CRUD + public_api customer menu (MENU-08)",
    },
}

CRITICAL_PATH_UPDATES = {
    "CUST-18": {
        "status": "Partial",
        "jul01": 0.85,
        "pending": "Migrate Cart.tsx + TableOrderPage to public_api; remove mock browse pages",
        "notes": "NEXT: highest-impact customer gap — " + NOTE_PUBLIC_API,
    },
    "ORD-02": {
        "status": "Partial",
        "jul01": 0.75,
        "pending": "Cart service_type for takeaway/drive-through",
        "notes": "NEXT: unified cart — " + NOTE_CART,
    },
    "PAY-01": {
        "status": "Partial",
        "jul01": 0.72,
        "pending": "Manual E2E with live Razorpay test keys",
        "notes": NOTE_PAY_E2E,
    },
    "PAY-02": {
        "status": "Partial",
        "jul01": 0.65,
        "pending": "Manual Razorpay widget E2E",
    },
    "ORD-04": {
        "status": "Partial",
        "jul01": 0.88,
        "pending": "WebSocket real-time order updates",
    },
    "INF-05": {
        "status": "Partial",
        "jul01": 0.60,
        "pending": "Frontend E2E tests; live payment manual validation",
        "notes": "137 backend tests — expanded since Jun",
    },
    "INF-06": {
        "status": "Not Started",
        "jul01": 0.05,
        "pending": "CI/CD, staging, prod secrets, monitoring",
        "notes": "NEXT: production readiness blocker",
    },
    "NOTIF-03": {
        "status": "Partial",
        "jul01": 0.25,
        "pending": "Push notifications (FCM/APNs); in-app dedup covered by tests",
        "notes": NOTE_DOUBLE_NOTIF,
    },
    "DEL-06": {
        "status": "Partial",
        "jul01": 0.82,
        "pending": "Auto-dispatch, zone assignment, real-time agent push",
        "notes": "Agent portal + active delivery APIs exist; dispatch automation pending",
    },
    "CUST-09": {
        "status": "Partial",
        "jul01": 0.35,
        "pending": "Saved restaurants / favorites API + frontend",
        "notes": "NEXT: SavedRestaurants.tsx uses mockData only",
    },
    "MENU-08": {
        "status": "Partial",
        "jul01": 0.85,
        "pending": "Legacy discover URLs on Cart.tsx / TableOrderPage",
    },
    "RBAC-03": {
        "status": "Partial",
        "jul01": 0.45,
        "pending": "Granular permission enforcement on all API views",
        "notes": "Admin RBAC UI exists; full API enforcement incomplete",
    },
}

SPRINT_BACKLOG_ITEMS = [
    (1, "Migrate Cart + TableOrder to public_api", "Remove dual discovery stack; unify customer menu fetch"),
    (2, "Cart service_type: takeaway + drive-through", "Enable unified server cart across all order modes (ORD-02)"),
    (3, "Saved restaurants / favorites API", "Replace mockData in SavedRestaurants + DineCollection (CUST-09)"),
    (4, "Manual Razorpay E2E validation", "Live test keys for checkout, POS QR, kiosk (PAY-01/02)"),
    (5, "Delivery auto-dispatch flow", "Zone-based assignment + agent notifications (DEL-06)"),
    (6, "WebSocket real-time order updates", "KDS, owner live orders, customer tracking (ORD-04)"),
    (7, "Frontend E2E + CI/CD pipeline", "Playwright/Cypress suite + GitHub Actions (INF-05/06)"),
    (8, "Admin orphan pages cleanup", "Route or remove AdminCoupons/Queue/Tables mock pages (ADM-15)"),
]


def apply_module_row(ws, row: int, cols: dict, upd: dict):
    prev = to_float(ws.cell(row, cols[COL_PREV]).value)
    jul01 = upd.get("jul01", prev)
    if jul01 is not None:
        ws.cell(row, cols[COL_CUR]).value = round(jul01, 2)

    if cols.get("Change") and prev is not None and jul01 is not None:
        ws.cell(row, cols["Change"]).value = round(jul01 - prev, 2)

    for key, col_name in [
        ("overall", "Overall Status"),
        ("backend", "Backend"),
        ("frontend", "Frontend"),
    ]:
        if key in upd and col_name in cols:
            ws.cell(row, cols[col_name]).value = upd[key]

    for key, col_name in [
        ("whats_done", "What's Done"),
        ("whats_pending", "What's Pending"),
        ("api", "API / Routes"),
    ]:
        if key in upd and col_name in cols:
            ws.cell(row, cols[col_name]).value = upd[key]

    if "notes_override" in upd and "Notes" in cols:
        ws.cell(row, cols["Notes"]).value = upd["notes_override"]
    elif "notes" in upd and "Notes" in cols:
        cell = ws.cell(row, cols["Notes"])
        text = cell.value
        for note in upd["notes"]:
            text = append_note(text, note)
        cell.value = text


def update_all_modules(wb) -> list[float]:
    ws = wb["All Modules"]
    hdr = 4
    cols = {
        name: find_col(ws, hdr, name)
        for name in [
            "Module ID",
            "Backend",
            "Frontend",
            "Overall Status",
            COL_PREV,
            COL_CUR,
            "Change",
            "What's Done",
            "What's Pending",
            "API / Routes",
            "Notes",
        ]
    }
    col_prev = cols[COL_PREV]
    col_cur = insert_col_after(ws, col_prev, hdr, COL_CUR)
    cols[COL_CUR] = col_cur
    cols["Change"] = find_col(ws, hdr, "Change")

    sub = ws.cell(2, 1).value or ""
    if "30-Jun" in str(sub):
        ws.cell(2, 1).value = str(sub).replace(
            "Orange 30-Jun cells = progress increased since 29-Jun",
            "Orange 01-Jul cells = progress increased since 30-Jun",
        )

    jul01_values = []
    for row in range(hdr + 1, ws.max_row + 1):
        mid = ws.cell(row, cols["Module ID"]).value
        if not mid or not isinstance(mid, str):
            continue
        mid = str(mid).strip()
        if len(mid) < 3 or " " in mid:
            continue

        upd = MODULE_UPDATES.get(mid)
        if upd:
            apply_module_row(ws, row, cols, upd)
        else:
            p = to_float(ws.cell(row, col_prev).value)
            if p is not None:
                ws.cell(row, col_cur).value = round(p, 2)
            if cols["Change"] and p is not None:
                ws.cell(row, cols["Change"]).value = 0

        val = to_float(ws.cell(row, col_cur).value)
        if val is not None:
            jul01_values.append(val)

    return jul01_values


def update_by_user_role(wb):
    ws = wb["By User Role"]
    hdr = 4
    col_prev = find_col(ws, hdr, COL_PREV)
    col_cur = insert_col_after(ws, col_prev, hdr, COL_CUR)
    col_change = find_col(ws, hdr, "Change")
    col_id = find_col(ws, hdr, "Module ID")
    col_status = find_col(ws, hdr, "Status")

    for row in range(hdr + 1, ws.max_row + 1):
        mid = ws.cell(row, col_id).value
        if not mid:
            continue
        mid = str(mid)
        prev = to_float(ws.cell(row, col_prev).value)
        upd = MODULE_UPDATES.get(mid)
        if upd:
            jul01 = upd.get("jul01", prev)
            ws.cell(row, col_cur).value = round(jul01, 2) if jul01 is not None else None
            if col_change and prev is not None and jul01 is not None:
                ws.cell(row, col_change).value = round(jul01 - prev, 2)
            if "overall" in upd and col_status:
                ws.cell(row, col_status).value = upd["overall"]
        else:
            if prev is not None:
                ws.cell(row, col_cur).value = round(prev, 2)
            if col_change:
                ws.cell(row, col_change).value = 0


def update_critical_path(wb):
    ws = wb["Critical Path"]
    hdr = 4
    col_prev = find_col(ws, hdr, COL_PREV)
    col_cur = insert_col_after(ws, col_prev, hdr, COL_CUR)
    col_change = find_col(ws, hdr, "Change")
    col_map = {
        name: find_col(ws, hdr, name)
        for name in ["Module ID", "Status", "Pending", "Notes", "24-Jun"]
    }

    for row in range(hdr + 1, ws.max_row + 1):
        mid = ws.cell(row, col_map["Module ID"]).value
        if not mid:
            continue
        mid = str(mid)
        upd = CRITICAL_PATH_UPDATES.get(mid)
        prev = to_float(ws.cell(row, col_prev).value)
        if upd:
            jul01 = upd.get("jul01", prev)
            ws.cell(row, col_cur).value = round(jul01, 2) if jul01 is not None else None
            if col_change and prev is not None and jul01 is not None:
                ws.cell(row, col_change).value = round(jul01 - prev, 2)
            for key, col in [("status", "Status"), ("pending", "Pending"), ("notes", "Notes")]:
                if key in upd and col_map.get(col):
                    ws.cell(row, col_map[col]).value = upd[key]
        else:
            if prev is not None:
                ws.cell(row, col_cur).value = round(prev, 2)
            if col_change:
                ws.cell(row, col_change).value = 0


def update_phase_overview(wb):
    ws = wb["Phase Overview"]
    hdr = 4
    col_prev = find_col(ws, hdr, f"Avg {COL_PREV}")
    col_cur = insert_col_after(ws, col_prev, hdr, f"Avg {COL_CUR}")
    col_change = find_col(ws, hdr, "Change")

    am = wb["All Modules"]
    am_hdr = 4
    c_phase = find_col(am, am_hdr, "Phase")
    c_id = find_col(am, am_hdr, "Module ID")
    c_status = find_col(am, am_hdr, "Overall Status")
    c_cur = find_col(am, am_hdr, COL_CUR)
    c_prev = find_col(am, am_hdr, COL_PREV)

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
        cur = to_float(am.cell(row, c_cur).value)
        prev = to_float(am.cell(row, c_prev).value)
        status = (am.cell(row, c_status).value or "").strip().lower()
        if current_phase not in phase_stats:
            phase_stats[current_phase] = {"vals": [], "vals_prev": [], "done": 0, "partial": 0, "ns": 0, "count": 0}
        st = phase_stats[current_phase]
        st["count"] += 1
        if cur is not None:
            st["vals"].append(cur)
        if prev is not None:
            st["vals_prev"].append(prev)
        if status == "done":
            st["done"] += 1
        elif status == "partial":
            st["partial"] += 1
        else:
            st["ns"] += 1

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
            p = to_float(ws.cell(row, col_prev).value)
            if p is not None:
                ws.cell(row, col_cur).value = round(p, 2)
            continue
        avg_cur = sum(stats["vals"]) / len(stats["vals"])
        avg_prev = sum(stats["vals_prev"]) / len(stats["vals_prev"]) if stats["vals_prev"] else avg_cur
        ws.cell(row, 3, stats["done"])
        ws.cell(row, 4, stats["partial"])
        ws.cell(row, 5, stats["ns"])
        ws.cell(row, col_cur).value = round(avg_cur, 2)
        ws.cell(row, col_cur).number_format = "0%"
        if col_change:
            ws.cell(row, col_change).value = round(avg_cur - avg_prev, 2)
            ws.cell(row, col_change).number_format = "+0%;-0%;—"


def update_dashboard(wb, jul01_values: list[float]):
    ws = wb["Dashboard"]
    sub = ws.cell(2, 1).value or ""
    if "30-Jun" in str(sub):
        ws.cell(2, 1).value = str(sub).replace("30-Jun-2026", "01-Jul-2026")

    avg = sum(jul01_values) / len(jul01_values) if jul01_values else 0
    ws.cell(4, 1).value = f"{avg * 100:.0f}%"
    ws.cell(6, 1).value = "01-Jul snapshot"

    am = wb["All Modules"]
    hdr = 4
    c_status = find_col(am, hdr, "Overall Status")
    c_id = find_col(am, hdr, "Module ID")
    done = partial = ns = improved = 0
    c_prev = find_col(am, hdr, COL_PREV)
    c_cur = find_col(am, hdr, COL_CUR)
    for row in range(hdr + 1, am.max_row + 1):
        if not am.cell(row, c_id).value:
            continue
        status = (am.cell(row, c_status).value or "").lower()
        if status == "done":
            done += 1
        elif status == "partial":
            partial += 1
        else:
            ns += 1
        p = to_float(am.cell(row, c_prev).value)
        c = to_float(am.cell(row, c_cur).value)
        if p is not None and c is not None and c > p + 0.004:
            improved += 1

    ws.cell(4, 3).value = str(done)
    ws.cell(4, 5).value = str(partial)
    ws.cell(4, 7).value = str(ns)
    ws.cell(4, 9).value = str(improved)
    ws.cell(6, 9).value = "Orange cells in detail sheets"

    row_hdr = 8
    col_prev = find_col(ws, row_hdr, COL_PREV)
    col_cur = insert_col_after(ws, col_prev, row_hdr, COL_CUR)
    col_change = find_col(ws, row_hdr, "Change")
    col_notes = find_col(ws, row_hdr, "Notes")

    for row in range(row_hdr + 1, ws.max_row + 1):
        area = ws.cell(row, 1).value
        if not area or area == "Top areas":
            break
        upd = DASHBOARD_AREA_UPDATES.get(str(area))
        prev = to_float(ws.cell(row, col_prev).value)
        if upd:
            for key, col_idx in [
                ("backend", 2),
                ("frontend", 3),
                ("combined", 4),
            ]:
                if key in upd:
                    ws.cell(row, col_idx).value = upd[key]
                    ws.cell(row, col_idx).number_format = "0%"
            jul01 = upd.get("jul01", prev)
            ws.cell(row, col_cur).value = jul01
            ws.cell(row, col_cur).number_format = "0%"
            if col_change and prev is not None and jul01 is not None:
                ws.cell(row, col_change).value = jul01 - prev
                ws.cell(row, col_change).number_format = "+0%;-0%;—"
            if "notes" in upd and col_notes:
                ws.cell(row, col_notes).value = upd["notes"]
        else:
            if prev is not None:
                ws.cell(row, col_cur).value = prev
                ws.cell(row, col_cur).number_format = "0%"
            if col_change:
                ws.cell(row, col_change).value = 0


def update_sprint_backlog(wb):
    ws = wb["Sprint Backlog"]
    sub = ws.cell(2, 1).value or ""
    if "29-Jun" in str(sub) or "30-Jun" in str(sub) or "MVP" in str(sub):
        ws.cell(
            2,
            1,
            "Prioritized next build items — 01-Jul-2026 audit  |  Focus: customer polish + production readiness",
        )
    hr = 4
    row = hr + 1
    for priority, epic, why in SPRINT_BACKLOG_ITEMS:
        ws.cell(row, 1, priority).alignment = openpyxl.styles.Alignment(horizontal="center")
        ws.cell(row, 2, epic)
        ws.cell(row, 3, why)
        row += 1
    for clear_row in range(row, row + 5):
        for c in range(1, 4):
            ws.cell(clear_row, c).value = None


def update_legend(wb):
    ws = wb["Legend"]
    for row in range(4, 12):
        label = ws.cell(row, 1).value
        if label and "29-Jun" in str(label):
            ws.cell(row, 1).value = str(label).replace("29-Jun", "01-Jul")
        desc = ws.cell(row, 2).value
        if desc and "24-Jun" in str(desc):
            ws.cell(row, 2).value = str(desc).replace("24-Jun", "30-Jun")


def apply_formatting(wb):
    sheets_config = [
        ("All Modules", 4, 4),
        ("By User Role", 4, 4),
        ("Critical Path", 4, 5),
        ("Dashboard", 8, 9),
        ("Phase Overview", 4, 5),
    ]
    for sheet_name, hdr, start in sheets_config:
        ws = wb[sheet_name]
        col_prev = find_col(ws, hdr, COL_PREV) or find_col(ws, hdr, f"Avg {COL_PREV}")
        col_cur = find_col(ws, hdr, COL_CUR) or find_col(ws, hdr, f"Avg {COL_CUR}")
        if not col_cur:
            continue
        last_row = ws.max_row
        letter = get_column_letter(col_cur)
        for row in range(start, last_row + 1):
            cell = ws.cell(row, col_cur)
            val = to_float(cell.value)
            if val is None:
                continue
            cell.number_format = "0%"
            prev = to_float(ws.cell(row, col_prev).value) if col_prev else None
            if prev is not None and val > prev + 0.004:
                cell.fill = UPDATE_FILL
                cell.font = UPDATE_FONT
        ws.conditional_formatting.add(
            f"{letter}{start}:{letter}{last_row}",
            DataBarRule(
                start_type="num",
                start_value=0,
                end_type="num",
                end_value=1,
                color=DATA_BAR_COLOR,
                showValue=True,
            ),
        )


def main():
    if not SOURCE.exists():
        raise SystemExit(f"Missing source workbook: {SOURCE}")
    shutil.copy2(SOURCE, OUTPUT)
    wb = openpyxl.load_workbook(OUTPUT)

    jul01_values = update_all_modules(wb)
    update_by_user_role(wb)
    update_critical_path(wb)
    update_phase_overview(wb)
    update_dashboard(wb, jul01_values)
    update_sprint_backlog(wb)
    update_legend(wb)
    apply_formatting(wb)

    wb.save(OUTPUT)
    avg = sum(jul01_values) / len(jul01_values) * 100 if jul01_values else 0
    print(f"Saved {OUTPUT}")
    print(f"Modules explicitly updated: {len(MODULE_UPDATES)}")
    print(f"Average 01-Jul progress: {avg:.1f}%")


if __name__ == "__main__":
    main()
