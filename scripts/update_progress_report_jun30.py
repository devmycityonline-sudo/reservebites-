"""
Create ReserveBites_Progress_Report_Jun30.xlsx from Jun29 baseline.

Updates are sourced from the 30-Jun codebase audit (discrepancy report).
"""

from __future__ import annotations

import shutil
from copy import copy
from pathlib import Path

import openpyxl
from openpyxl.formatting.rule import DataBarRule
from openpyxl.styles import Font, PatternFill
from openpyxl.utils import get_column_letter

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "ReserveBites_Progress_Report_Jun29.xlsx"
OUTPUT = ROOT / "ReserveBites_Progress_Report_Jun30.xlsx"

COL_30 = "30-Jun"
UPDATE_FILL = PatternFill(start_color="F9C74F", end_color="F9C74F", fill_type="solid")
UPDATE_FONT = Font(bold=True, color="1F2937")
DATA_BAR_COLOR = "638EC6"

NOTE_CART = (
    "Audit (30-Jun): Cart.service_type only supports delivery/dine_in; "
    "takeaway/drive-through reuse cart items with a mode mismatch."
)
NOTE_LEGACY = (
    "Audit (30-Jun): Legacy /api/discover/ still used by Cart.tsx and TableOrderPage.tsx "
    "(public_api used on Index, Search, RestaurantDetail)."
)
NOTE_MOCK = (
    "Audit (30-Jun): DineCollection.tsx and SavedRestaurants.tsx still use mockData."
)
NOTE_DOUBLE_NOTIF = (
    "Known issue (30-Jun audit): drive-through/POS placement may fire BOTH "
    "notify_drive_through_new_order AND create_takeaway_order_notifications — "
    "duplicate owner NEW_ORDER; fix pending."
)
NOTE_PAY_E2E = (
    "Automated Razorpay tests complete (checkout, regression, POS); "
    "manual E2E with live Razorpay test keys still pending."
)
NOTE_PUBLIC_API = (
    "public_api live at /api/public/ (list, detail, branch menu); tests + frontend wired; "
    "Cart/table flows still on legacy discover URLs."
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


# jun30 %, status columns, text updates — audit-backed
MODULE_UPDATES: dict[str, dict] = {
    # 1. Stale BE/Overall labels aligned to existing completion %
    "ORD-01": {
        "jun30": 0.92,
        "overall": "Partial",
        "backend": "Done",
        "whats_done": "Order, OrderItem, Bill, checkout session models migrated; all 6 order channels",
        "whats_pending": "Admin platform-wide order views; edge-case status transitions",
        "api": "/api/orders/*, order_models.py",
        "notes_override": "Audit 30-Jun: order schema complete — used by all 6 order channels",
    },
    "ORD-02": {
        "jun30": 0.75,
        "overall": "Partial",
        "backend": "Done",
        "whats_done": "Cart/CartItem models + /api/cart/* CRUD wired to CartContext",
        "whats_pending": "Extend service_type for takeaway/drive-through; guest cart sync",
        "notes_override": NOTE_CART,
    },
    "ORD-04": {
        "jun30": 0.88,
        "overall": "Partial",
        "backend": "Done",
        "whats_done": "Status workflow in takeaway, drive-through, KDS, POS services",
        "whats_pending": "Real-time WebSocket updates; drive-through duplicate notification fix",
    },
    "CUST-02": {
        "jun30": 0.72,
        "overall": "Partial",
        "backend": "Partial",
        "whats_done": "publicApi.getPublicRestaurants on RestaurantListing; legacy discover still on Cart",
        "notes": [NOTE_LEGACY],
    },
    "CUST-03": {
        "jun30": 0.68,
        "overall": "Partial",
        "backend": "Partial",
        "whats_done": "SearchPage + CategoryPage use public_api restaurant list",
    },
    "CUST-04": {
        "jun30": 0.75,
        "overall": "Partial",
        "backend": "Partial",
        "whats_done": "RestaurantDetail uses publicApi detail + branch menu",
        "notes": [NOTE_LEGACY],
    },
    "CUST-05": {
        "jun30": 0.40,
        "overall": "Partial",
        "backend": "Partial",
        "whats_done": "Delivery browse via public_api; delivery-zone filtering partial",
    },
    "CUST-06": {
        "jun30": 0.78,
        "overall": "Partial",
        "backend": "Partial",
        "whats_done": "Takeaway listing via useServiceRestaurants + public_api",
    },
    "CUST-07": {
        "jun30": 0.45,
        "overall": "Partial",
        "backend": "Partial",
        "whats_done": "Dine-in listing partial via public_api",
        "notes": [NOTE_MOCK],
    },
    "CUST-08": {
        "jun30": 0.70,
        "overall": "Partial",
        "backend": "Partial",
        "whats_done": "Drive-through browse via public_api + RestaurantDriveThrough",
    },
    "CUST-09": {
        "jun30": 0.35,
        "overall": "Partial",
        "backend": "Not Started",
    },
    "CUST-10": {
        "jun30": 0.65,
        "overall": "Partial",
        "backend": "Partial",
        "whats_done": "cartApi ↔ CartContext ↔ /api/cart/* for delivery/dine-in",
        "notes": [NOTE_CART, NOTE_LEGACY],
    },
    "POS-01": {
        "jun30": 0.72,
        "overall": "Partial",
        "backend": "Partial",
        "whats_done": "POST /api/orders/pos/, bills, splits, amendments; PosRazorpayModal QR poll",
        "whats_pending": "Ticket printing; manual POS Razorpay E2E",
    },
    "KIOSK-02": {
        "jun30": 0.90,
        "overall": "Done",
        "backend": "Done",
        "whats_done": "Kiosk.tsx pulls live menu via kioskApi /api/kiosk/menu/",
    },
    "KIOSK-03": {
        "jun30": 0.82,
        "overall": "Partial",
        "backend": "Partial",
        "whats_done": "Razorpay UPI + webhook; KioskPaymentTests",
    },
    "INF-05": {
        "jun30": 0.58,
        "overall": "Partial",
        "backend": "Partial",
        "frontend": "Partial",
        "whats_done": "~126 backend tests: checkout, payment regression, POS Razorpay, kiosk, takeaway, public_api",
        "whats_pending": "Frontend tests; live payment E2E; drive-through notification test",
    },
    # 2. PAY-01 bump
    "PAY-01": {
        "jun30": 0.72,
        "overall": "Partial",
        "backend": "Partial",
        "whats_done": "Razorpay checkout (delivery/dine-in/takeaway/drive-through), POS payment-link poll, kiosk; 22+ payment tests",
        "whats_pending": "Manual E2E with live Razorpay test keys; customer checkout webhook optional",
        "api": "/api/checkout/payments/*",
        "notes": [NOTE_PAY_E2E],
    },
    # 3. MENU-08 + CUST-18
    "MENU-08": {
        "jun30": 0.85,
        "overall": "Partial",
        "backend": "Done",
        "whats_done": "public_api: GET restaurants, detail, branch menu; public_api/tests.py",
        "whats_pending": "Migrate Cart.tsx and TableOrderPage off legacy discover URLs",
        "api": "/api/public/restaurants/, /api/public/branches/<id>/menu/",
        "notes": [NOTE_PUBLIC_API],
    },
    "CUST-18": {
        "jun30": 0.85,
        "overall": "Partial",
        "backend": "Done",
        "whats_done": "Same public_api stack as MENU-08; Index, Search, RestaurantDetail wired",
        "whats_pending": "Remove mockData from DineCollection/SavedRestaurants; legacy cart paths",
        "api": "/api/public/*",
        "notes": [NOTE_PUBLIC_API, NOTE_MOCK],
    },
    # 4. ORD-09 bump + known issue
    "ORD-09": {
        "jun30": 0.58,
        "overall": "Partial",
        "backend": "Partial",
        "whats_done": "NEW_ORDER fires on placement for all 6 order types (delivery, dine-in, takeaway, drive-through, kiosk, POS)",
        "whats_pending": "Fix drive-through/POS duplicate NEW_ORDER; push notifications",
        "notes": [NOTE_DOUBLE_NOTIF],
    },
    "CUST-15": {
        "notes_override": NOTE_MOCK,
    },
    # 5. CUST-11 + PAY-02
    "CUST-11": {
        "jun30": 0.70,
        "overall": "Partial",
        "backend": "Partial",
        "whats_done": "Checkout.tsx: COD + Razorpay for delivery/dine-in/takeaway; drive-through in RestaurantDriveThrough",
        "whats_pending": "Past orders UI; full checkout edge cases",
        "api": "/checkout, /api/orders/place/, /api/checkout/payments/*",
        "notes_override": "Razorpay checkout wired; COD path uses real /api/orders/place/",
    },
    "PAY-02": {
        "jun30": 0.65,
        "overall": "Partial",
        "backend": "Partial",
        "frontend": "Partial",
        "whats_done": "COD + Pay online (UPI/Card) via Razorpay Checkout.js across customer flows",
        "whats_pending": "Manual Razorpay widget E2E",
        "notes_override": "COD + Pay online (UPI/Card) via Razorpay Checkout.js",
    },
}

DASHBOARD_AREA_UPDATES = {
    "Menu Management": {
        "backend": 0.97,
        "combined": 0.94,
        "jun30": 0.94,
        "notes": "Owner/admin CRUD done; public_api customer menu live (MENU-08)",
    },
    "Customer Marketplace": {
        "backend": 0.55,
        "combined": 0.58,
        "jun30": 0.58,
        "notes": "public_api wired on discovery pages; mockData remains on DineCollection/SavedRestaurants",
    },
    "Orders & Checkout": {
        "backend": 0.78,
        "frontend": 0.55,
        "combined": 0.66,
        "jun30": 0.72,
        "notes": "Order models + cart API + multi-channel placement; cart service_type gap for takeaway/drive-through",
    },
    "Payments": {
        "backend": 0.72,
        "frontend": 0.55,
        "combined": 0.64,
        "jun30": 0.68,
        "notes": "Razorpay across checkout + POS + kiosk; automated tests pass; manual E2E pending",
    },
    "POS": {
        "backend": 0.65,
        "combined": 0.54,
        "jun30": 0.62,
        "notes": "POS API + Razorpay QR poll wired; ticket printing pending",
    },
    "Kiosk": {
        "backend": 0.85,
        "combined": 0.68,
        "jun30": 0.88,
        "notes": "Live menu + Razorpay payments; tests cover core flow",
    },
    "Testing & QA": {
        "backend": 0.58,
        "combined": 0.58,
        "jun30": 0.58,
        "notes": "~126 backend tests incl. checkout/payment/POS/kiosk; no frontend E2E",
    },
    "Notifications": {
        "jun30": 0.68,
        "notes": "NEW_ORDER on all placement paths; known duplicate on drive-through/POS — fix pending",
    },
}

CRITICAL_PATH_UPDATES = {
    "ORD-01": {
        "status": "Partial",
        "jun30": 0.92,
        "pending": "Admin order views; polish status edge cases",
        "notes": "Audit 30-Jun: order schema exists and is used — no longer a foundation blocker",
    },
    "ORD-04": {
        "status": "Partial",
        "jun30": 0.88,
        "pending": "WebSocket real-time; fix duplicate NEW_ORDER on drive-through",
        "notes": "Status workflow implemented in services",
    },
    "PAY-01": {
        "status": "Partial",
        "jun30": 0.72,
        "pending": "Manual E2E with live Razorpay test keys (automated tests complete)",
        "notes": NOTE_PAY_E2E,
    },
    "ORD-03": {
        "status": "Partial",
        "jun30": 0.75,
        "pending": "Polish checkout edge cases",
        "notes": "Real order APIs for delivery/dine-in/takeaway/drive-through — no fake order IDs",
    },
    "PAY-02": {
        "status": "Partial",
        "jun30": 0.65,
        "pending": "Manual Razorpay widget E2E",
        "notes": "COD + Razorpay wired in Checkout.tsx and drive-through",
    },
    "CUST-18": {
        "status": "Partial",
        "jun30": 0.85,
        "pending": "Migrate Cart/table off legacy discover; remove mock browse pages",
        "notes": "RESOLVED as blocker: public_api live — " + NOTE_PUBLIC_API,
    },
    "MENU-08": {
        "status": "Partial",
        "jun30": 0.85,
        "pending": "Legacy discover URLs on Cart.tsx / TableOrderPage",
        "notes": "RESOLVED as blocker: public_api endpoints + tests exist",
    },
    "ORD-02": {
        "status": "Partial",
        "jun30": 0.75,
        "pending": "Cart service_type for takeaway/drive-through",
        "notes": "RESOLVED: server cart API wired — " + NOTE_CART,
    },
    "CUST-11": {
        "status": "Partial",
        "jun30": 0.70,
        "pending": "Past orders UI; checkout polish",
        "notes": "Razorpay checkout wired for delivery/dine-in/takeaway/drive-through",
    },
    "INF-05": {
        "status": "Partial",
        "jun30": 0.58,
        "pending": "Frontend tests; live payment E2E",
        "notes": "Backend test suite expanded — no longer zero coverage",
    },
}

NEW_CRITICAL_PATH_ROW = {
    "id": "NOTIF-03",
    "name": "Order Notifications",
    "sub": "Duplicate NEW_ORDER (drive-through/POS)",
    "role": "Owner",
    "status": "Partial",
    "jun24": 0.0,
    "jun29": 0.0,
    "jun30": 0.0,
    "pending": "Deduplicate: notify_drive_through_new_order + create_takeaway_order_notifications both fire on drive-through/POS placement",
    "api": "drive_through_serializers.py, pos_services.py",
    "priority": "High",
    "notes": NOTE_DOUBLE_NOTIF,
}


def apply_module_row(ws, row: int, cols: dict, upd: dict):
    jun29 = to_float(ws.cell(row, cols["29-Jun"]).value)
    jun30 = upd.get("jun30", jun29)
    if jun30 is not None:
        ws.cell(row, cols[COL_30]).value = round(jun30, 2)

    if cols.get("Change") and jun29 is not None and jun30 is not None:
        ws.cell(row, cols["Change"]).value = round(jun30 - jun29, 2)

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
            "29-Jun",
            COL_30,
            "Change",
            "What's Done",
            "What's Pending",
            "API / Routes",
            "Notes",
        ]
    }
    col_29 = cols["29-Jun"]
    col_30 = insert_col_after(ws, col_29, hdr, COL_30)
    cols[COL_30] = col_30
    cols["Change"] = find_col(ws, hdr, "Change")

    # subtitle
    sub = ws.cell(2, 1).value or ""
    if "29-Jun" in str(sub):
        ws.cell(2, 1).value = str(sub).replace(
            "Orange 29-Jun cells = progress increased since 24-Jun",
            "Orange 30-Jun cells = progress increased since 29-Jun",
        )

    jun30_values = []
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
            prev = to_float(ws.cell(row, col_29).value)
            if prev is not None:
                ws.cell(row, col_30).value = round(prev, 2)
            if cols["Change"] and prev is not None:
                ws.cell(row, cols["Change"]).value = 0

        val = to_float(ws.cell(row, col_30).value)
        if val is not None:
            jun30_values.append(val)

    return jun30_values


def update_by_user_role(wb):
    ws = wb["By User Role"]
    hdr = 4
    col_29 = find_col(ws, hdr, "29-Jun")
    col_30 = insert_col_after(ws, col_29, hdr, COL_30)
    col_change = find_col(ws, hdr, "Change")
    col_id = find_col(ws, hdr, "Module ID")
    col_status = find_col(ws, hdr, "Status")

    for row in range(hdr + 1, ws.max_row + 1):
        mid = ws.cell(row, col_id).value
        if not mid:
            continue
        mid = str(mid)
        jun29 = to_float(ws.cell(row, col_29).value)
        upd = MODULE_UPDATES.get(mid)
        if upd:
            jun30 = upd.get("jun30", jun29)
            ws.cell(row, col_30).value = round(jun30, 2) if jun30 is not None else None
            if col_change and jun29 is not None and jun30 is not None:
                ws.cell(row, col_change).value = round(jun30 - jun29, 2)
            if "overall" in upd and col_status:
                ws.cell(row, col_status).value = upd["overall"]
        else:
            if jun29 is not None:
                ws.cell(row, col_30).value = round(jun29, 2)
            if col_change:
                ws.cell(row, col_change).value = 0


def update_critical_path(wb):
    ws = wb["Critical Path"]
    hdr = 4
    col_29 = find_col(ws, hdr, "29-Jun")
    col_30 = insert_col_after(ws, col_29, hdr, COL_30)
    col_change = find_col(ws, hdr, "Change")
    col_map = {name: find_col(ws, hdr, name) for name in ["Module ID", "Status", "Pending", "Notes", "24-Jun"]}

    for row in range(hdr + 1, ws.max_row + 1):
        mid = ws.cell(row, col_map["Module ID"]).value
        if not mid:
            continue
        mid = str(mid)
        upd = CRITICAL_PATH_UPDATES.get(mid)
        jun29 = to_float(ws.cell(row, col_29).value)
        if upd:
            jun30 = upd.get("jun30", jun29)
            ws.cell(row, col_30).value = round(jun30, 2) if jun30 is not None else None
            if col_change and jun29 is not None and jun30 is not None:
                ws.cell(row, col_change).value = round(jun30 - jun29, 2)
            for key, col in [("status", "Status"), ("pending", "Pending"), ("notes", "Notes")]:
                if key in upd and col_map.get(col):
                    ws.cell(row, col_map[col]).value = upd[key]
        else:
            if jun29 is not None:
                ws.cell(row, col_30).value = round(jun29, 2)
            if col_change:
                ws.cell(row, col_change).value = 0

    # Insert new critical-path item after PAY-01 row (or after header block)
    insert_at = hdr + 2
    for row in range(hdr + 1, ws.max_row + 1):
        if ws.cell(row, col_map["Module ID"]).value == "PAY-01":
            insert_at = row + 1
            break
    ws.insert_rows(insert_at)
    r = NEW_CRITICAL_PATH_ROW
    values = [
        r["id"],
        r["name"],
        r["sub"],
        r["role"],
        r["status"],
        r["jun24"],
        r["jun29"],
        r["jun30"],
        r["jun30"] - r["jun29"],
        r["priority"],
        r["pending"],
        r["api"],
        r["notes"],
    ]
    for c, val in enumerate(values, 1):
        cell = ws.cell(insert_at, c, val)
        if c in (6, 7, 8, 9) and isinstance(val, (int, float)):
            cell.number_format = "0%" if c != 9 else "+0%;-0%;—"


def update_phase_overview(wb):
    ws = wb["Phase Overview"]
    hdr = 4
    col_29 = find_col(ws, hdr, "Avg 29-Jun")
    col_30 = insert_col_after(ws, col_29, hdr, f"Avg {COL_30}")
    col_change = find_col(ws, hdr, "Change")

    # Recompute from All Modules
    am = wb["All Modules"]
    am_hdr = 4
    c_phase = find_col(am, am_hdr, "Phase")
    c_id = find_col(am, am_hdr, "Module ID")
    c_status = find_col(am, am_hdr, "Overall Status")
    c_30 = find_col(am, am_hdr, COL_30)
    c_24 = find_col(am, am_hdr, "24-Jun")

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
        jun30 = to_float(am.cell(row, c_30).value)
        jun24 = to_float(am.cell(row, c_24).value)
        status = (am.cell(row, c_status).value or "").strip().lower()
        if current_phase not in phase_stats:
            phase_stats[current_phase] = {"vals": [], "vals24": [], "done": 0, "partial": 0, "ns": 0, "count": 0}
        st = phase_stats[current_phase]
        st["count"] += 1
        if jun30 is not None:
            st["vals"].append(jun30)
        if jun24 is not None:
            st["vals24"].append(jun24)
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
        # match phase by substring
        stats = None
        for key, st in phase_stats.items():
            if key and (str(phase_name) in key or key in str(phase_name)):
                stats = st
                break
        if not stats or not stats["vals"]:
            prev29 = to_float(ws.cell(row, col_29).value)
            if prev29 is not None:
                ws.cell(row, col_30).value = round(prev29, 2)
            continue
        avg30 = sum(stats["vals"]) / len(stats["vals"])
        avg24 = sum(stats["vals24"]) / len(stats["vals24"]) if stats["vals24"] else avg30
        ws.cell(row, 3, stats["done"])
        ws.cell(row, 4, stats["partial"])
        ws.cell(row, 5, stats["ns"])
        ws.cell(row, col_30).value = round(avg30, 2)
        ws.cell(row, col_30).number_format = "0%"
        if col_change:
            ws.cell(row, col_change).value = round(avg30 - avg24, 2)
            ws.cell(row, col_change).number_format = "+0%;-0%;—"


def update_dashboard(wb, jun30_values: list[float]):
    ws = wb["Dashboard"]
    sub = ws.cell(2, 1).value or ""
    if "29-Jun" in str(sub):
        ws.cell(2, 1).value = str(sub).replace("29-Jun-2026", "30-Jun-2026")

    avg = sum(jun30_values) / len(jun30_values) if jun30_values else 0
    ws.cell(4, 1).value = f"{avg * 100:.0f}%"
    ws.cell(6, 1).value = "30-Jun snapshot"

    # KPI counts from All Modules statuses
    am = wb["All Modules"]
    hdr = 4
    c_status = find_col(am, hdr, "Overall Status")
    c_id = find_col(am, hdr, "Module ID")
    done = partial = ns = improved = 0
    c_29 = find_col(am, hdr, "29-Jun")
    c_30 = find_col(am, hdr, COL_30)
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
        j29 = to_float(am.cell(row, c_29).value)
        j30 = to_float(am.cell(row, c_30).value)
        if j29 is not None and j30 is not None and j30 > j29 + 0.004:
            improved += 1

    ws.cell(4, 3).value = str(done)
    ws.cell(4, 5).value = str(partial)
    ws.cell(4, 7).value = str(ns)
    ws.cell(4, 9).value = str(improved)
    ws.cell(6, 9).value = "Orange cells in detail sheets"

    # Area table
    row_hdr = 8
    col_29 = find_col(ws, row_hdr, "29-Jun")
    col_30 = insert_col_after(ws, col_29, row_hdr, COL_30)
    col_change = find_col(ws, row_hdr, "Change")
    col_notes = find_col(ws, row_hdr, "Notes")

    for row in range(row_hdr + 1, ws.max_row + 1):
        area = ws.cell(row, 1).value
        if not area or area == "Top areas":
            break
        upd = DASHBOARD_AREA_UPDATES.get(str(area))
        jun29 = to_float(ws.cell(row, col_29).value)
        if upd:
            for key, col_idx in [
                ("backend", 2),
                ("frontend", 3),
                ("combined", 4),
            ]:
                if key in upd:
                    ws.cell(row, col_idx).value = upd[key]
                    ws.cell(row, col_idx).number_format = "0%"
            jun30 = upd.get("jun30", jun29)
            ws.cell(row, col_30).value = jun30
            ws.cell(row, col_30).number_format = "0%"
            if col_change and jun29 is not None and jun30 is not None:
                ws.cell(row, col_change).value = jun30 - jun29
                ws.cell(row, col_change).number_format = "+0%;-0%;—"
            if "notes" in upd and col_notes:
                ws.cell(row, col_notes).value = upd["notes"]
        else:
            if jun29 is not None:
                ws.cell(row, col_30).value = jun29
                ws.cell(row, col_30).number_format = "0%"
            if col_change:
                ws.cell(row, col_change).value = 0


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
        col_29 = find_col(ws, hdr, "29-Jun") or find_col(ws, hdr, "Avg 29-Jun")
        col_30 = find_col(ws, hdr, COL_30) or find_col(ws, hdr, f"Avg {COL_30}")
        if not col_30:
            continue
        last_row = ws.max_row
        letter = get_column_letter(col_30)
        for row in range(start, last_row + 1):
            cell = ws.cell(row, col_30)
            val = to_float(cell.value)
            if val is None:
                continue
            cell.number_format = "0%"
            prev = to_float(ws.cell(row, col_29).value) if col_29 else None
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

    jun30_values = update_all_modules(wb)
    update_by_user_role(wb)
    update_critical_path(wb)
    update_phase_overview(wb)
    update_dashboard(wb, jun30_values)
    apply_formatting(wb)

    wb.save(OUTPUT)
    print(f"Saved {OUTPUT}")
    print(f"Modules updated: {len(MODULE_UPDATES)}")
    print(f"Average 30-Jun progress: {sum(jun30_values) / len(jun30_values) * 100:.1f}%")


if __name__ == "__main__":
    main()
