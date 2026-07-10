"""
Generate ReserveBites module-wise progress Excel with hour estimates.
Excludes development/infrastructure modules. Auth marked Done (0h).
Hours use Cursor-assisted dev (~70% faster than manual) + 2h buffer per module.
"""

from __future__ import annotations

from datetime import date
from pathlib import Path

import openpyxl
from openpyxl.formatting.rule import DataBarRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "ReserveBites_Module_Time_Estimate_Jul09.xlsx"
REPORT_DATE = date(2026, 7, 9)

C_ORANGE = "F97316"
C_ORANGE_DARK = "EA580C"
C_NAVY = "1E293B"
C_SLATE = "334155"
C_LIGHT = "F8FAFC"
C_WHITE = "FFFFFF"
C_GREEN_BG = "DCFCE7"
C_GREEN_FG = "166534"
C_AMBER_BG = "FEF3C7"
C_AMBER_FG = "92400E"
C_RED_BG = "FEE2E2"
C_RED_FG = "991B1B"
C_BLUE_BAR = "638EC6"

THIN = Side(style="thin", color="E2E8F0")
BORDER = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)

FONT_TITLE = Font(name="Calibri", size=18, bold=True, color=C_WHITE)
FONT_SUB = Font(name="Calibri", size=11, color="CBD5E1")
FONT_HDR = Font(name="Calibri", size=10, bold=True, color=C_WHITE)
FONT_BODY = Font(name="Calibri", size=10, color=C_SLATE)
FONT_BOLD = Font(name="Calibri", size=10, bold=True, color=C_SLATE)
FONT_KPI = Font(name="Calibri", size=22, bold=True, color=C_ORANGE_DARK)
FONT_KPI_LBL = Font(name="Calibri", size=9, color=C_SLATE)

FILL_NAVY = PatternFill("solid", fgColor=C_NAVY)
FILL_ORANGE = PatternFill("solid", fgColor=C_ORANGE)
FILL_LIGHT = PatternFill("solid", fgColor=C_LIGHT)
FILL_PHASE = PatternFill("solid", fgColor="FFF7ED")

# Cursor cuts ~70% off manual estimates; each incomplete module gets +2h buffer.
CURSOR_FACTOR = 0.30
BUFFER_HOURS = 2


def cursor_hours(manual_hours: int) -> int:
    if manual_hours <= 0:
        return 0
    return max(BUFFER_HOURS + 1, round(manual_hours * CURSOR_FACTOR) + BUFFER_HOURS)


# (group, module_name, description, status, manual_hours, pending_notes)
MODULES_RAW = [
    # Auth — user override: Done, 0h (no extra security items)
    (
        "Authentication",
        "Authentication & Authorization",
        "Customer OTP/Google, owner/admin/staff/delivery login, JWT, route guards, RBAC",
        "Done",
        0,
        "Complete — no additional security work counted",
    ),
    # Customer
    (
        "Customer App",
        "Home & Discovery",
        "Homepage, service cards (delivery/dine-in/takeaway/drive-through), nearby restaurants",
        "Done",
        0,
        "",
    ),
    (
        "Customer App",
        "Search & Restaurant Browse",
        "Search, categories, restaurant listing/detail, saved restaurants",
        "In Progress",
        12,
        "Search relevance tuning, personalization",
    ),
    (
        "Customer App",
        "Delivery Ordering",
        "Browse, cart, checkout, place order, track delivery",
        "In Progress",
        20,
        "Live agent GPS map on tracking page; delivery zone geofencing",
    ),
    (
        "Customer App",
        "Takeaway Ordering",
        "Takeaway browse, order placement, pickup tracking",
        "Done",
        0,
        "",
    ),
    (
        "Customer App",
        "Drive-Through Ordering",
        "Drive-through browse, vehicle capture, queue, I'm here",
        "Done",
        0,
        "",
    ),
    (
        "Customer App",
        "Dine-In, Reservations & Collections",
        "Dine-out discovery, collections, table reservation wizard, my reservations",
        "Done",
        0,
        "",
    ),
    (
        "Customer App",
        "Walk-In Queue",
        "Join queue via branch QR, track status, cancel/seat",
        "Done",
        0,
        "",
    ),
    (
        "Customer App",
        "Table QR Ordering",
        "Scan table QR, order from branch menu at table",
        "Done",
        0,
        "",
    ),
    (
        "Customer App",
        "Cart, Checkout & Payments",
        "Multi-service cart, coupons, loyalty redemption, Razorpay + COD",
        "In Progress",
        16,
        "Production Razorpay E2E hardening, reconciliation edge cases",
    ),
    (
        "Customer App",
        "Orders, Reviews & Reorder",
        "Order history/detail, cancel, review, reorder, active order, delivery tip",
        "Done",
        0,
        "",
    ),
    (
        "Customer App",
        "Profile & Onboarding",
        "Profile, addresses, vehicles, cuisine/city preferences, loyalty summary",
        "Done",
        0,
        "",
    ),
    (
        "Customer App",
        "Support Tickets",
        "Create/view/reply to support tickets with live chat",
        "Done",
        0,
        "",
    ),
    (
        "Customer App",
        "In-App Notifications",
        "Notification bell, mark read",
        "Done",
        0,
        "",
    ),
    (
        "Customer App",
        "Push & SMS Notifications",
        "FCM/APNs push for order status and agent assignment",
        "Not Started",
        48,
        "Firebase/FCM integration not yet built",
    ),
    # Restaurant Owner
    (
        "Restaurant Owner",
        "Partner Onboarding",
        "Multi-step registration, documents, draft resume, admin approval workflow",
        "Done",
        0,
        "",
    ),
    (
        "Restaurant Owner",
        "Dashboard & Core Operations",
        "Owner dashboard, branch management, settings, notification prefs",
        "Done",
        0,
        "",
    ),
    (
        "Restaurant Owner",
        "Live Orders & KDS",
        "Live order kanban, KDS queue, bump/status, batch prep, WebSocket updates",
        "Done",
        0,
        "",
    ),
    (
        "Restaurant Owner",
        "Menu Management",
        "Categories, items, variants, add-ons, import, images, availability",
        "Done",
        0,
        "",
    ),
    (
        "Restaurant Owner",
        "Inventory",
        "Stock items, ingredients, stock in/out, purchase requests, low-stock alerts",
        "Done",
        0,
        "",
    ),
    (
        "Restaurant Owner",
        "Tables & Floors",
        "Floor plan, table CRUD, QR codes, merge/split, waiter assign",
        "Done",
        0,
        "",
    ),
    (
        "Restaurant Owner",
        "Walk-In & Reservations",
        "Walk-in queue management, reservation list, time-slot config",
        "Done",
        0,
        "",
    ),
    (
        "Restaurant Owner",
        "Takeaway, Pickup & Drive-Through Ops",
        "Takeaway queue, pickup settings, drive-through settings & queue",
        "Done",
        0,
        "",
    ),
    (
        "Restaurant Owner",
        "Analytics, Reviews & Settlements",
        "Revenue analytics, review reply, settlement history, payout bank",
        "In Progress",
        12,
        "Automated payout flow (ties to Payments module)",
    ),
    (
        "Restaurant Owner",
        "Offers & Deals",
        "Restaurant promo codes and time-bound deals",
        "In Progress",
        8,
        "Deals missing from owner nav; not shown on customer restaurant page",
    ),
    (
        "Restaurant Owner",
        "Staff Management",
        "Create/edit staff, branch assignment, permissions, password reset",
        "Done",
        0,
        "",
    ),
    # Staff
    (
        "Restaurant Staff",
        "Staff Panel",
        "Permission-gated portal: orders/KDS, menu, tables, walk-in, reservations, inventory",
        "Done",
        0,
        "",
    ),
    # POS & Kiosk
    (
        "POS & Kiosk",
        "Point of Sale (POS)",
        "Table floor, menu grid, hold/recall, discounts, split bills, bill/pay, KOT/receipt",
        "Done",
        0,
        "",
    ),
    (
        "POS & Kiosk",
        "Kiosk",
        "Device setup, menu display, order creation, Razorpay payments",
        "Done",
        0,
        "",
    ),
    # Delivery
    (
        "Delivery Agent",
        "Portal & Operations",
        "Registration, login, go online, accept/update orders, auto-dispatch",
        "Done",
        0,
        "",
    ),
    (
        "Delivery Agent",
        "Earnings, COD & Payouts",
        "Earnings today/week/history, COD collect/deposit, payout history",
        "Done",
        0,
        "",
    ),
    # Admin
    (
        "Admin Platform",
        "Dashboard & Regional (Area Admin)",
        "Super-admin dashboard, area-admin regional dashboard, KPIs",
        "In Progress",
        8,
        "Area scoping on all admin list views",
    ),
    (
        "Admin Platform",
        "User Management",
        "User list/detail/update, loyalty adjustments, bulk update",
        "In Progress",
        8,
        "Bulk ops UX, deeper drill-downs",
    ),
    (
        "Admin Platform",
        "Restaurant & Application Management",
        "Pending/approved/suspended restaurants, drafts, branch oversight",
        "In Progress",
        12,
        "Unified approved-restaurant detail, branches tab polish",
    ),
    (
        "Admin Platform",
        "Orders, Bookings & Observability",
        "Platform order oversight, reservations, walk-in queues, table observability",
        "Done",
        0,
        "",
    ),
    (
        "Admin Platform",
        "Financials & Settlements",
        "Platform financials, settlement generate/approve/hold/mark-paid, agent payouts",
        "In Progress",
        24,
        "RazorpayX automated payouts — manual mark-paid today",
    ),
    (
        "Admin Platform",
        "Delivery Agent Management",
        "Agent list/detail, approve/reject, unified applications",
        "In Progress",
        6,
        "Unify legacy vs portal agent list UX",
    ),
    (
        "Admin Platform",
        "Marketing (Banners, Offers, Coupons)",
        "Platform banners, marketing offers, coupon codes, A/B experiments",
        "In Progress",
        10,
        "Campaign scheduling polish",
    ),
    (
        "Admin Platform",
        "Loyalty Program",
        "Program settings, tiers, campaigns, customer lookup, adjustments",
        "Done",
        0,
        "",
    ),
    (
        "Admin Platform",
        "Support",
        "Support ticket queue, assign admins, reply, live WebSocket chat",
        "In Progress",
        8,
        "SLA tracking UI",
    ),
    (
        "Admin Platform",
        "Catalog, Categories & Branch Menus",
        "Platform food categories, curated catalog, branch menu moderation",
        "Done",
        0,
        "",
    ),
    (
        "Admin Platform",
        "RBAC & Area Admins",
        "Roles, permissions, area-admin CRUD, permission-gated routes",
        "Done",
        0,
        "",
    ),
    (
        "Admin Platform",
        "Analytics & Platform Settings",
        "Platform analytics, global settings, geo cities/areas",
        "In Progress",
        10,
        "Custom date ranges, more platform config fields",
    ),
    # Payments
    (
        "Payments",
        "Payment Collection (Razorpay)",
        "Customer checkout, kiosk, POS bill payments via Razorpay; webhooks",
        "In Progress",
        16,
        "Production E2E validation, edge-case recovery",
    ),
    (
        "Payments",
        "Payouts & Settlement Automation",
        "Weekly settlement generation, restaurant/agent payout automation",
        "In Progress",
        32,
        "RazorpayX integration scoped but not built",
    ),
    # Cross-cutting
    (
        "Cross-Cutting",
        "Marketing & Loyalty (Customer-Facing)",
        "Home banners, platform offers, coupon redemption, loyalty earn/redeem",
        "Done",
        0,
        "",
    ),
    (
        "Cross-Cutting",
        "Reviews & Ratings",
        "Customer submit review, owner reply, public restaurant reviews",
        "Done",
        0,
        "",
    ),
    (
        "Cross-Cutting",
        "Email Notifications",
        "Transactional emails: OTP, welcome, application status, reservations, orders",
        "Done",
        0,
        "",
    ),
    (
        "Cross-Cutting",
        "Real-Time (WebSockets)",
        "Live order status, branch order feed, KDS updates, support chat",
        "In Progress",
        8,
        "Uniform real-time push across all order channels",
    ),
]

MODULES = [
    (g, n, d, s, cursor_hours(mh), mh, p)
    for g, n, d, s, mh, p in MODULES_RAW
]


def status_style(status: str):
    s = status.strip().lower()
    if s == "done":
        return PatternFill("solid", fgColor=C_GREEN_BG), Font(
            name="Calibri", size=10, bold=True, color=C_GREEN_FG
        )
    if s == "in progress":
        return PatternFill("solid", fgColor=C_AMBER_BG), Font(
            name="Calibri", size=10, bold=True, color=C_AMBER_FG
        )
    if s == "not started":
        return PatternFill("solid", fgColor=C_RED_BG), Font(
            name="Calibri", size=10, bold=True, color=C_RED_FG
        )
    return PatternFill("solid", fgColor=C_LIGHT), FONT_BODY


def style_header_row(ws, row: int, cols: int):
    for c in range(1, cols + 1):
        cell = ws.cell(row, c)
        cell.fill = FILL_NAVY
        cell.font = FONT_HDR
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        cell.border = BORDER


def style_title_block(ws, title: str, subtitle: str, merge_to_col: int = 8):
    ws.merge_cells(start_row=1, start_column=1, end_row=1, end_column=merge_to_col)
    ws.merge_cells(start_row=2, start_column=1, end_row=2, end_column=merge_to_col)
    t = ws.cell(1, 1, title)
    t.fill = PatternFill("solid", fgColor=C_ORANGE)
    t.font = FONT_TITLE
    t.alignment = Alignment(horizontal="left", vertical="center")
    ws.row_dimensions[1].height = 34
    s = ws.cell(2, 1, subtitle)
    s.fill = PatternFill("solid", fgColor=C_ORANGE_DARK)
    s.font = FONT_SUB
    s.alignment = Alignment(horizontal="left", vertical="center")
    ws.row_dimensions[2].height = 22


def build_summary_sheet(wb, modules):
    ws = wb.active
    ws.title = "Summary"

    total = len(modules)
    done = sum(1 for m in modules if m[3] == "Done")
    in_progress = sum(1 for m in modules if m[3] == "In Progress")
    not_started = sum(1 for m in modules if m[3] == "Not Started")
    remaining = total - done
    total_hours = sum(m[4] for m in modules)
    manual_hours = sum(m[5] for m in modules)

    style_title_block(
        ws,
        "RESERVEBITES — MODULE TIME ESTIMATE",
        f"Django REST + React/TS  |  Report: {REPORT_DATE.strftime('%d-%b-%Y')}  |  "
        f"Cursor-assisted estimates (+{BUFFER_HOURS}h buffer/module)  |  Auth = Done",
        merge_to_col=6,
    )

    kpis = [
        ("Total Modules", total),
        ("Modules Done", done),
        ("Modules Left", remaining),
        ("In Progress", in_progress),
        ("Not Started", not_started),
        ("Cursor Hours Left", total_hours),
    ]

    row = 4
    for i, (label, value) in enumerate(kpis):
        col = 1 + (i % 3) * 2
        if i > 0 and i % 3 == 0:
            row += 4
        ws.merge_cells(start_row=row, start_column=col, end_row=row + 2, end_column=col)
        ws.merge_cells(start_row=row, start_column=col + 1, end_row=row + 2, end_column=col + 1)
        lbl = ws.cell(row, col, label)
        lbl.font = FONT_KPI_LBL
        lbl.alignment = Alignment(horizontal="center", vertical="bottom")
        val = ws.cell(row, col + 1, value)
        val.font = FONT_KPI
        val.alignment = Alignment(horizontal="center", vertical="top")
        if label == "Cursor Hours Left":
            val.font = Font(name="Calibri", size=22, bold=True, color=C_RED_FG)
        ws.row_dimensions[row].height = 20
        ws.row_dimensions[row + 1].height = 28
        ws.row_dimensions[row + 2].height = 20

    # Group summary table
    row = 16
    ws.cell(row, 1, "Module Group Summary").font = Font(
        name="Calibri", size=12, bold=True, color=C_ORANGE_DARK
    )
    row += 1
    headers = ["Module Group", "Total", "Done", "Left", "Cursor Hours", "Manual Hours"]
    for c, h in enumerate(headers, 1):
        ws.cell(row, c, h)
    style_header_row(ws, row, len(headers))
    row += 1

    groups: dict[str, dict] = {}
    for group, _, _, status, hours, manual, _ in modules:
        g = groups.setdefault(group, {"total": 0, "done": 0, "hours": 0, "manual": 0})
        g["total"] += 1
        if status == "Done":
            g["done"] += 1
        else:
            g["hours"] += hours
            g["manual"] += manual

    for group in sorted(groups.keys(), key=lambda x: (
        ["Authentication", "Customer App", "Restaurant Owner", "Restaurant Staff",
         "POS & Kiosk", "Delivery Agent", "Admin Platform", "Payments", "Cross-Cutting"].index(x)
        if x in ["Authentication", "Customer App", "Restaurant Owner", "Restaurant Staff",
                 "POS & Kiosk", "Delivery Agent", "Admin Platform", "Payments", "Cross-Cutting"]
        else 99
    )):
        g = groups[group]
        left = g["total"] - g["done"]
        ws.cell(row, 1, group).font = FONT_BOLD
        ws.cell(row, 2, g["total"]).alignment = Alignment(horizontal="center")
        ws.cell(row, 3, g["done"]).alignment = Alignment(horizontal="center")
        ws.cell(row, 4, left).alignment = Alignment(horizontal="center")
        hcell = ws.cell(row, 5, g["hours"])
        hcell.alignment = Alignment(horizontal="center")
        if g["hours"] > 0:
            hcell.font = Font(name="Calibri", size=10, bold=True, color=C_AMBER_FG)
        mcell = ws.cell(row, 6, g["manual"])
        mcell.alignment = Alignment(horizontal="center")
        mcell.font = Font(name="Calibri", size=10, color="64748B")
        for c in range(1, 7):
            ws.cell(row, c).border = BORDER
        row += 1

    # Totals row
    ws.cell(row, 1, "TOTAL").font = FONT_BOLD
    ws.cell(row, 2, total).font = FONT_BOLD
    ws.cell(row, 3, done).font = FONT_BOLD
    ws.cell(row, 4, remaining).font = FONT_BOLD
    ws.cell(row, 5, total_hours).font = Font(name="Calibri", size=10, bold=True, color=C_RED_FG)
    ws.cell(row, 6, manual_hours).font = Font(name="Calibri", size=10, color="64748B")
    for c in range(1, 7):
        ws.cell(row, c).border = BORDER
        ws.cell(row, c).alignment = Alignment(horizontal="center")
    ws.cell(row, 1).alignment = Alignment(horizontal="left")

    # Notes
    row += 2
    notes = [
        "Notes:",
        "• Development/infrastructure modules excluded (CI/CD, testing, OpenAPI, project setup).",
        "• Authentication marked Done — extra security hardening not counted.",
        f"• Cursor hours = round(manual × {CURSOR_FACTOR:.0%}) + {BUFFER_HOURS}h buffer per incomplete module.",
        "• Manual hours shown for reference only (without Cursor speedup).",
        "• Done modules show 0 hours.",
    ]
    for note in notes:
        ws.cell(row, 1, note).font = FONT_BODY
        row += 1

    ws.column_dimensions["A"].width = 28
    ws.column_dimensions["B"].width = 14
    ws.column_dimensions["C"].width = 14
    ws.column_dimensions["D"].width = 14
    ws.column_dimensions["E"].width = 14
    ws.column_dimensions["F"].width = 14


def build_modules_sheet(wb, modules):
    ws = wb.create_sheet("Modules")

    style_title_block(
        ws,
        "MODULE-WISE STATUS & TIME ESTIMATES",
        f"Report date: {REPORT_DATE.strftime('%d-%b-%Y')}  |  "
        f"Cursor-assisted hours (+{BUFFER_HOURS}h buffer per module)",
        merge_to_col=8,
    )

    headers = [
        "S.No",
        "Module Group",
        "Module Name",
        "Description",
        "Status",
        "Cursor Hours",
        "Manual Hours",
        "Pending Work",
    ]
    hdr_row = 4
    for c, h in enumerate(headers, 1):
        ws.cell(hdr_row, c, h)
    style_header_row(ws, hdr_row, len(headers))

    data_start = hdr_row + 1
    current_group = None
    row = data_start

    for idx, (group, name, desc, status, hours, manual, pending) in enumerate(modules, 1):
        if group != current_group:
            current_group = group
            ws.merge_cells(start_row=row, start_column=1, end_row=row, end_column=len(headers))
            phase_cell = ws.cell(row, 1, group.upper())
            phase_cell.fill = FILL_PHASE
            phase_cell.font = Font(name="Calibri", size=11, bold=True, color=C_ORANGE_DARK)
            phase_cell.alignment = Alignment(horizontal="left", vertical="center")
            ws.row_dimensions[row].height = 22
            row += 1

        ws.cell(row, 1, idx).alignment = Alignment(horizontal="center")
        ws.cell(row, 2, group)
        ws.cell(row, 3, name).font = FONT_BOLD
        ws.cell(row, 4, desc)
        status_cell = ws.cell(row, 5, status)
        fill, font = status_style(status)
        status_cell.fill = fill
        status_cell.font = font
        status_cell.alignment = Alignment(horizontal="center")
        hcell = ws.cell(row, 6, hours)
        hcell.alignment = Alignment(horizontal="center")
        if hours > 0:
            hcell.font = Font(name="Calibri", size=10, bold=True, color=C_AMBER_FG)
        mcell = ws.cell(row, 7, manual)
        mcell.alignment = Alignment(horizontal="center")
        if manual > 0:
            mcell.font = Font(name="Calibri", size=10, color="64748B")
        ws.cell(row, 8, pending)

        for c in range(1, len(headers) + 1):
            cell = ws.cell(row, c)
            cell.border = BORDER
            cell.alignment = Alignment(
                horizontal=cell.alignment.horizontal or "left",
                vertical="top",
                wrap_text=c in {3, 4, 8},
            )
        row += 1

    # Totals
    ws.cell(row, 1, "").border = BORDER
    ws.cell(row, 2, "TOTAL").font = FONT_BOLD
    ws.merge_cells(start_row=row, start_column=2, end_row=row, end_column=4)
    ws.cell(row, 5, f"{sum(1 for m in modules if m[3] != 'Done')} modules left").font = FONT_BOLD
    ws.cell(row, 5).alignment = Alignment(horizontal="center")
    total_h = sum(m[4] for m in modules)
    ws.cell(row, 6, total_h).font = Font(name="Calibri", size=11, bold=True, color=C_RED_FG)
    ws.cell(row, 6).alignment = Alignment(horizontal="center")
    for c in range(1, len(headers) + 1):
        ws.cell(row, c).border = BORDER

    ws.column_dimensions["A"].width = 6
    ws.column_dimensions["B"].width = 18
    ws.column_dimensions["C"].width = 32
    ws.column_dimensions["D"].width = 48
    ws.column_dimensions["E"].width = 14
    ws.column_dimensions["F"].width = 12
    ws.column_dimensions["G"].width = 12
    ws.column_dimensions["H"].width = 42

    ws.freeze_panes = "A5"
    ws.auto_filter.ref = f"A{hdr_row}:H{row - 1}"


def build_remaining_sheet(wb, modules):
    """Sheet listing only modules that are not Done."""
    ws = wb.create_sheet("Modules Left")

    style_title_block(
        ws,
        "MODULES LEFT — WITH TIME ESTIMATES",
        f"Cursor-assisted estimates (+{BUFFER_HOURS}h buffer)  |  {REPORT_DATE.strftime('%d-%b-%Y')}",
        merge_to_col=7,
    )

    headers = [
        "Priority",
        "Module Group",
        "Module Name",
        "Status",
        "Cursor Hours",
        "Manual Hours",
        "Pending Work",
    ]
    hdr_row = 4
    for c, h in enumerate(headers, 1):
        ws.cell(hdr_row, c, h)
    style_header_row(ws, hdr_row, len(headers))

    remaining = [(g, n, s, h, mh, p) for g, n, _, s, h, mh, p in modules if s != "Done"]
    remaining.sort(key=lambda x: (-x[3], x[0], x[1]))  # cursor hours desc

    row = hdr_row + 1
    for priority, (group, name, status, hours, manual, pending) in enumerate(remaining, 1):
        ws.cell(row, 1, priority).alignment = Alignment(horizontal="center")
        ws.cell(row, 2, group)
        ws.cell(row, 3, name).font = FONT_BOLD
        status_cell = ws.cell(row, 4, status)
        fill, font = status_style(status)
        status_cell.fill = fill
        status_cell.font = font
        status_cell.alignment = Alignment(horizontal="center")
        ws.cell(row, 5, hours).alignment = Alignment(horizontal="center")
        ws.cell(row, 5).font = Font(name="Calibri", size=10, bold=True, color=C_AMBER_FG)
        ws.cell(row, 6, manual).alignment = Alignment(horizontal="center")
        ws.cell(row, 6).font = Font(name="Calibri", size=10, color="64748B")
        ws.cell(row, 7, pending)
        for c in range(1, len(headers) + 1):
            ws.cell(row, c).border = BORDER
            ws.cell(row, c).alignment = Alignment(
                horizontal="center" if c in {1, 4, 5, 6} else "left",
                vertical="top",
                wrap_text=c in {3, 7},
            )
        row += 1

    ws.cell(row, 2, "TOTAL HOURS").font = FONT_BOLD
    ws.merge_cells(start_row=row, start_column=2, end_row=row, end_column=4)
    total_h = sum(m[4] for m in modules if m[3] != "Done")
    total_manual = sum(m[5] for m in modules if m[3] != "Done")
    ws.cell(row, 5, total_h).font = Font(name="Calibri", size=12, bold=True, color=C_RED_FG)
    ws.cell(row, 5).alignment = Alignment(horizontal="center")
    ws.cell(row, 6, total_manual).font = Font(name="Calibri", size=10, color="64748B")
    ws.cell(row, 6).alignment = Alignment(horizontal="center")
    ws.cell(row, 7, f"{len(remaining)} modules remaining").font = FONT_BOLD
    for c in range(1, len(headers) + 1):
        ws.cell(row, c).border = BORDER

    ws.column_dimensions["A"].width = 10
    ws.column_dimensions["B"].width = 18
    ws.column_dimensions["C"].width = 36
    ws.column_dimensions["D"].width = 14
    ws.column_dimensions["E"].width = 12
    ws.column_dimensions["F"].width = 12
    ws.column_dimensions["G"].width = 48
    ws.freeze_panes = "A5"


def main():
    wb = openpyxl.Workbook()
    build_summary_sheet(wb, MODULES)
    build_modules_sheet(wb, MODULES)
    build_remaining_sheet(wb, MODULES)
    wb.save(OUTPUT)
    total = len(MODULES)
    done = sum(1 for m in MODULES if m[3] == "Done")
    cursor = sum(m[4] for m in MODULES)
    manual = sum(m[5] for m in MODULES)
    print(f"Saved: {OUTPUT}")
    print(
        f"Total modules: {total} | Done: {done} | Left: {total - done} | "
        f"Cursor hours: {cursor} (manual ref: {manual}h)"
    )


if __name__ == "__main__":
    main()
