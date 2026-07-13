"""Generate ReserveBites module time estimate Excel with Cursor-adjusted timeline."""

from datetime import date, timedelta

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

DEADLINE = date(2026, 7, 19)
REPORT_DATE = date(2026, 7, 13)
START_DATE = date(2026, 7, 13)

# (sno, group, name, desc, status, orig_h, cursor_h, pending, start, end)
modules = [
    (
        1,
        "Authentication",
        "Authentication & Authorization",
        "Customer OTP/Google, owner/admin/staff/delivery login, JWT, route guards, RBAC",
        "Done",
        0,
        0,
        "Complete",
        None,
        None,
    ),
    (2, "Customer App", "Home & Discovery", "Homepage, service cards, nearby restaurants", "Done", 0, 0, None, None, None),
    (
        3,
        "Customer App",
        "Search & Restaurant Browse",
        "Search, categories, restaurant listing/detail, saved restaurants, dish discovery",
        "In Progress",
        6,
        3,
        "Search relevance tuning, pure-veg filter, dish carousel polish",
        date(2026, 7, 13),
        date(2026, 7, 13),
    ),
    (
        4,
        "Customer App",
        "Delivery Ordering",
        "Browse, cart, checkout, place order, track delivery, menu discovery",
        "In Progress",
        8,
        4,
        "Live agent GPS map; delivery zone geofencing",
        date(2026, 7, 14),
        date(2026, 7, 14),
    ),
    (5, "Customer App", "Takeaway Ordering", "Takeaway browse, order placement, pickup tracking", "Done", 0, 0, None, None, None),
    (
        6,
        "Customer App",
        "Drive-Through Ordering",
        "Drive-through browse, vehicle capture, queue, I'm here",
        "Done",
        0,
        0,
        None,
        None,
        None,
    ),
    (
        7,
        "Customer App",
        "Dine-In, Reservations & Collections",
        "Dine-out discovery, collections, reservation wizard, mobile-app-only gates",
        "In Progress",
        0,
        2,
        "Booking wizard polish, table booking E2E QA",
        date(2026, 7, 13),
        date(2026, 7, 13),
    ),
    (8, "Customer App", "Walk-In Queue", "Join queue via branch QR, track status, cancel/seat", "Done", 0, 0, None, None, None),
    (9, "Customer App", "Table QR Ordering", "Scan table QR, order from branch menu at table", "Done", 0, 0, None, None, None),
    (
        10,
        "Customer App",
        "Cart, Checkout & Payments",
        "Multi-service cart, coupons, loyalty redemption, Razorpay + COD",
        "In Progress",
        7,
        4,
        "Production Razorpay E2E hardening, reconciliation edge cases",
        date(2026, 7, 14),
        date(2026, 7, 15),
    ),
    (
        11,
        "Customer App",
        "Orders, Reviews & Reorder",
        "Order history/detail, cancel flow, review, reorder, order detail UI",
        "In Progress",
        0,
        1,
        "Order detail compact UI + sticky actions QA",
        date(2026, 7, 13),
        date(2026, 7, 13),
    ),
    (
        12,
        "Customer App",
        "Profile & Onboarding",
        "Profile, addresses, vehicles, preferences, loyalty summary",
        "Done",
        0,
        0,
        None,
        None,
        None,
    ),
    (13, "Customer App", "Support Tickets", "Create/view/reply to support tickets with live chat", "Done", 0, 0, None, None, None),
    (14, "Customer App", "In-App Notifications", "Notification bell, mark read", "Done", 0, 0, None, None, None),
    (
        15,
        "Customer App",
        "Push & SMS Notifications",
        "FCM/APNs push for order status and agent assignment",
        "Not Started",
        8,
        5,
        "Firebase/FCM integration, SMS templates",
        date(2026, 7, 17),
        date(2026, 7, 18),
    ),
    (
        16,
        "Restaurant Owner",
        "Partner Onboarding",
        "Multi-step registration, documents, admin approval",
        "Done",
        0,
        0,
        None,
        None,
        None,
    ),
    (
        17,
        "Restaurant Owner",
        "Dashboard & Core Operations",
        "Owner dashboard, branch management, settings",
        "Done",
        0,
        0,
        None,
        None,
        None,
    ),
    (
        18,
        "Restaurant Owner",
        "Live Orders & KDS",
        "Live order kanban, KDS queue, WebSocket updates",
        "Done",
        0,
        0,
        None,
        None,
        None,
    ),
    (
        19,
        "Restaurant Owner",
        "Menu Management",
        "Categories, items, variants, add-ons, import, images",
        "Done",
        0,
        0,
        None,
        None,
        None,
    ),
    (
        20,
        "Restaurant Owner",
        "Inventory",
        "Stock, ingredients, purchase requests, GRN, audits",
        "Done",
        0,
        0,
        None,
        None,
        None,
    ),
    (
        21,
        "Restaurant Owner",
        "Tables & Floors",
        "Floor plan, table CRUD, QR codes, merge/split",
        "Done",
        0,
        0,
        None,
        None,
        None,
    ),
    (
        22,
        "Restaurant Owner",
        "Walk-In & Reservations",
        "Walk-in queue, reservation list, time-slot config",
        "Done",
        0,
        0,
        None,
        None,
        None,
    ),
    (
        23,
        "Restaurant Owner",
        "Takeaway, Pickup & Drive-Through Ops",
        "Takeaway queue, pickup/drive-through settings",
        "Done",
        0,
        0,
        None,
        None,
        None,
    ),
    (
        24,
        "Restaurant Owner",
        "Analytics, Reviews & Settlements",
        "Revenue analytics, review reply, settlement history, payout bank",
        "In Progress",
        6,
        3,
        "Automated payout flow (ties to Payments module)",
        date(2026, 7, 17),
        date(2026, 7, 17),
    ),
    (
        25,
        "Restaurant Owner",
        "Offers & Deals",
        "Restaurant promo codes and time-bound deals on customer pages",
        "In Progress",
        4,
        2,
        "Deals in owner nav + customer restaurant page",
        date(2026, 7, 13),
        date(2026, 7, 13),
    ),
    (
        26,
        "Restaurant Owner",
        "Staff Management",
        "Create/edit staff, branch assignment, permissions",
        "Done",
        0,
        0,
        None,
        None,
        None,
    ),
    (
        27,
        "Restaurant Staff",
        "Staff Panel",
        "Permission-gated portal: orders/KDS, menu, tables, inventory",
        "Done",
        0,
        0,
        None,
        None,
        None,
    ),
    (
        28,
        "POS & Kiosk",
        "Point of Sale (POS)",
        "Table floor, menu grid, hold/recall, split bills, KOT/receipt",
        "Done",
        0,
        0,
        None,
        None,
        None,
    ),
    (29, "POS & Kiosk", "Kiosk", "Device setup, menu display, order creation, Razorpay payments", "Done", 0, 0, None, None, None),
    (
        30,
        "Delivery Agent",
        "Portal & Operations",
        "Registration, login, go online, accept/update orders, auto-dispatch",
        "Done",
        0,
        0,
        None,
        None,
        None,
    ),
    (
        31,
        "Delivery Agent",
        "Earnings, COD & Payouts",
        "Earnings, COD collect/deposit, payout history",
        "Done",
        0,
        0,
        None,
        None,
        None,
    ),
    (
        32,
        "Admin Platform",
        "Dashboard & Regional (Area Admin)",
        "Super-admin dashboard, area-admin regional dashboard, KPIs",
        "In Progress",
        4,
        2,
        "Area scoping on all admin list views",
        date(2026, 7, 15),
        date(2026, 7, 15),
    ),
    (
        33,
        "Admin Platform",
        "User Management",
        "User list/detail/update, loyalty adjustments, bulk update",
        "In Progress",
        4,
        2,
        "Bulk ops UX, deeper drill-downs",
        date(2026, 7, 15),
        date(2026, 7, 15),
    ),
    (
        34,
        "Admin Platform",
        "Restaurant & Application Management",
        "Pending/approved/suspended restaurants, drafts, branch oversight",
        "In Progress",
        6,
        3,
        "Unified approved-restaurant detail, branches tab polish",
        date(2026, 7, 15),
        date(2026, 7, 16),
    ),
    (
        35,
        "Admin Platform",
        "Orders, Bookings & Observability",
        "Platform order oversight, reservations, walk-in queues",
        "Done",
        0,
        0,
        None,
        None,
        None,
    ),
    (
        36,
        "Admin Platform",
        "Financials & Settlements",
        "Platform financials, settlement generate/approve/hold/mark-paid, agent payouts",
        "In Progress",
        9,
        5,
        "RazorpayX automated payouts — manual mark-paid today",
        date(2026, 7, 18),
        date(2026, 7, 19),
    ),
    (
        37,
        "Admin Platform",
        "Delivery Agent Management",
        "Agent list/detail, approve/reject, unified applications",
        "In Progress",
        4,
        2,
        "Unify legacy vs portal agent list UX",
        date(2026, 7, 16),
        date(2026, 7, 16),
    ),
    (
        38,
        "Admin Platform",
        "Marketing (Banners, Offers, Coupons)",
        "Platform banners, marketing offers, coupon codes, A/B experiments",
        "In Progress",
        5,
        3,
        "Campaign scheduling polish",
        date(2026, 7, 16),
        date(2026, 7, 16),
    ),
    (39, "Admin Platform", "Loyalty Program", "Program settings, tiers, campaigns, adjustments", "Done", 0, 0, None, None, None),
    (
        40,
        "Admin Platform",
        "Support",
        "Support ticket queue, assign admins, reply, live WebSocket chat",
        "In Progress",
        4,
        2,
        "SLA tracking UI",
        date(2026, 7, 16),
        date(2026, 7, 16),
    ),
    (
        41,
        "Admin Platform",
        "Catalog, Categories & Branch Menus",
        "Platform food categories, curated catalog, branch menu moderation",
        "Done",
        0,
        0,
        None,
        None,
        None,
    ),
    (42, "Admin Platform", "RBAC & Area Admins", "Roles, permissions, area-admin CRUD", "Done", 0, 0, None, None, None),
    (
        43,
        "Admin Platform",
        "Analytics & Platform Settings",
        "Platform analytics, global settings, geo cities/areas",
        "In Progress",
        5,
        3,
        "Custom date ranges, more platform config fields",
        date(2026, 7, 16),
        date(2026, 7, 17),
    ),
    (
        44,
        "Payments",
        "Payment Collection (Razorpay)",
        "Customer checkout, kiosk, POS bill payments via Razorpay; webhooks",
        "In Progress",
        7,
        4,
        "Production E2E validation, edge-case recovery",
        date(2026, 7, 17),
        date(2026, 7, 17),
    ),
    (
        45,
        "Payments",
        "Payouts & Settlement Automation",
        "Weekly settlement generation, restaurant/agent payout automation",
        "In Progress",
        7,
        4,
        "RazorpayX integration scoped but not built",
        date(2026, 7, 19),
        date(2026, 7, 19),
    ),
    (
        46,
        "Cross-Cutting",
        "Marketing & Loyalty (Customer-Facing)",
        "Home banners, platform offers, coupon redemption, loyalty earn/redeem",
        "Done",
        0,
        0,
        None,
        None,
        None,
    ),
    (
        47,
        "Cross-Cutting",
        "Reviews & Ratings",
        "Customer submit review, owner reply, public restaurant reviews",
        "Done",
        0,
        0,
        None,
        None,
        None,
    ),
    (
        48,
        "Cross-Cutting",
        "Email Notifications",
        "Transactional emails: OTP, welcome, application status, reservations",
        "Done",
        0,
        0,
        None,
        None,
        None,
    ),
    (
        49,
        "Cross-Cutting",
        "Real-Time (WebSockets)",
        "Live order status, branch order feed, KDS updates, support chat",
        "In Progress",
        4,
        2,
        "Uniform real-time push across all order channels",
        date(2026, 7, 13),
        date(2026, 7, 13),
    ),
]

pending = [m for m in modules if m[6] > 0]
total_orig = sum(m[5] for m in pending)
total_cursor = sum(m[6] for m in pending)

header_font = Font(bold=True, color="FFFFFF", size=11)
header_fill = PatternFill("solid", fgColor="F05A28")
group_fill = PatternFill("solid", fgColor="FFF4EE")
group_font = Font(bold=True, color="F05A28", size=10)
done_fill = PatternFill("solid", fgColor="ECFDF5")
progress_fill = PatternFill("solid", fgColor="FFFBEB")
notstarted_fill = PatternFill("solid", fgColor="FEF2F2")
thin = Side(style="thin", color="E5E7EB")
border = Border(left=thin, right=thin, top=thin, bottom=thin)
wrap = Alignment(wrap_text=True, vertical="top")


def style_header_row(ws, row: int, cols: int) -> None:
    for col in range(1, cols + 1):
        cell = ws.cell(row=row, column=col)
        cell.font = header_font
        cell.fill = header_fill
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        cell.border = border


def fmt_date(value: date | None) -> str:
    return value.strftime("%d-%b-%Y") if value else "—"


def main() -> None:
    wb = Workbook()

    # Sheet 1: Modules
    ws = wb.active
    ws.title = "Modules"
    ws.merge_cells("A1:K1")
    ws["A1"] = "RESERVEBITES — MODULE STATUS, TIME & TIMELINE (Cursor-Assisted)"
    ws["A1"].font = Font(bold=True, size=14, color="F05A28")

    ws.merge_cells("A2:K2")
    ws["A2"] = (
        f"Report date: {fmt_date(REPORT_DATE)}  |  Deadline: {fmt_date(DEADLINE)}  |  "
        f"Cursor-adjusted hours (~50% reduction vs Jul-09 manual estimate)  |  "
        f"Pending: {len(pending)} modules  |  {total_orig}h → {total_cursor}h"
    )
    ws["A2"].font = Font(size=10, color="6B7280")

    headers = [
        "S.No",
        "Module Group",
        "Module Name",
        "Description",
        "Status",
        "Original Hrs",
        "Cursor Hrs",
        "Start Date",
        "End Date",
        "Days",
        "Pending Work",
    ]
    for col, header in enumerate(headers, 1):
        ws.cell(row=4, column=col, value=header)
    style_header_row(ws, 4, len(headers))

    row = 5
    current_group = None
    for module in modules:
        sno, group, name, desc, status, orig, cursor, pending_work, start, end = module
        if group != current_group:
            ws.merge_cells(start_row=row, start_column=1, end_row=row, end_column=11)
            cell = ws.cell(row=row, column=1, value=group.upper())
            cell.font = group_font
            cell.fill = group_fill
            cell.border = border
            row += 1
            current_group = group

        days = (end - start).days + 1 if start and end else "—"
        values = [
            sno,
            group,
            name,
            desc,
            status,
            orig if orig else 0,
            cursor,
            fmt_date(start),
            fmt_date(end),
            days,
            pending_work or "—",
        ]
        status_fill = (
            done_fill
            if status == "Done"
            else progress_fill
            if status == "In Progress"
            else notstarted_fill
        )
        for col, value in enumerate(values, 1):
            cell = ws.cell(row=row, column=col, value=value)
            cell.border = border
            cell.alignment = wrap
            if col == 5:
                cell.fill = status_fill
        row += 1

    row += 1
    ws.cell(row=row, column=2, value="TOTAL (pending only)").font = Font(bold=True)
    ws.cell(row=row, column=5, value=f"{len(pending)} modules").font = Font(bold=True)
    ws.cell(row=row, column=6, value=total_orig).font = Font(bold=True)
    ws.cell(row=row, column=7, value=total_cursor).font = Font(bold=True, color="F05A28")
    ws.cell(row=row, column=8, value=fmt_date(START_DATE)).font = Font(bold=True)
    ws.cell(row=row, column=9, value=fmt_date(DEADLINE)).font = Font(bold=True, color="F05A28")

    widths = [5, 18, 28, 42, 12, 10, 10, 12, 12, 6, 38]
    for index, width in enumerate(widths, 1):
        ws.column_dimensions[get_column_letter(index)].width = width
    ws.freeze_panes = "A5"

    # Sheet 2: Daily Timeline
    ws2 = wb.create_sheet("Daily Timeline")
    ws2.merge_cells("A1:G1")
    ws2["A1"] = f"DAILY SPRINT PLAN — {fmt_date(START_DATE)} to {fmt_date(DEADLINE)}"
    ws2["A1"].font = Font(bold=True, size=13, color="F05A28")

    timeline_headers = [
        "Date",
        "Day",
        "Target Hours",
        "Planned Modules",
        "Module Groups",
        "Cursor Hrs",
        "Notes",
    ]
    for col, header in enumerate(timeline_headers, 1):
        ws2.cell(row=3, column=col, value=header)
    style_header_row(ws2, 3, len(timeline_headers))

    daily: dict[date, list] = {}
    for module in pending:
        start = module[8]
        end = module[9]
        if not start or not end:
            continue
        current = start
        while current <= end:
            daily.setdefault(current, []).append(module)
            current += timedelta(days=1)

    day_names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    notes_map = {
        date(2026, 7, 13): "Customer UX polish + quick wins (search, dine-in booking, orders UI, websockets)",
        date(2026, 7, 14): "Delivery tracking + cart/checkout Razorpay hardening",
        date(2026, 7, 15): "Admin core: dashboard, users, restaurants",
        date(2026, 7, 16): "Admin: agents, marketing, support, analytics settings",
        date(2026, 7, 17): "Payments E2E + owner settlements + push notifications start",
        date(2026, 7, 18): "FCM push completion + admin financials (settlements)",
        date(2026, 7, 19): "DEADLINE — Payout automation + final QA & buffer",
    }

    row = 4
    current_date = START_DATE
    while current_date <= DEADLINE:
        day_modules = daily.get(current_date, [])
        hours = sum(module[6] for module in day_modules)
        module_names = "; ".join(module[2] for module in day_modules)
        groups = ", ".join(sorted({module[1] for module in day_modules})) if day_modules else "—"

        ws2.cell(row=row, column=1, value=fmt_date(current_date)).border = border
        ws2.cell(row=row, column=2, value=day_names[current_date.weekday()]).border = border
        ws2.cell(row=row, column=3, value=8).border = border
        ws2.cell(row=row, column=4, value=module_names or "Buffer / QA").border = border
        ws2.cell(row=row, column=5, value=groups).border = border
        hour_cell = ws2.cell(row=row, column=6, value=hours if hours else 4)
        hour_cell.border = border
        if hours > 8:
            hour_cell.font = Font(bold=True, color="DC2626")
        ws2.cell(row=row, column=7, value=notes_map.get(current_date, "")).border = border

        if current_date == DEADLINE:
            highlight = PatternFill("solid", fgColor="FFF4EE")
            for col in range(1, 8):
                ws2.cell(row=row, column=col).fill = highlight

        row += 1
        current_date += timedelta(days=1)

    ws2.column_dimensions["A"].width = 12
    ws2.column_dimensions["B"].width = 6
    ws2.column_dimensions["C"].width = 12
    ws2.column_dimensions["D"].width = 45
    ws2.column_dimensions["E"].width = 22
    ws2.column_dimensions["F"].width = 10
    ws2.column_dimensions["G"].width = 42
    ws2.freeze_panes = "A4"

    # Sheet 3: Summary
    ws3 = wb.create_sheet("Summary")
    summary = [
        ("Project", "ReserveBites Platform"),
        ("Report Date", fmt_date(REPORT_DATE)),
        ("Hard Deadline", fmt_date(DEADLINE)),
        ("Working Days Remaining", "7 days (13-Jul to 19-Jul)"),
        ("Development Tool", "Cursor AI-assisted (Composer/Agent)"),
        ("Hour Reduction Assumption", "~50% vs Jul-09 manual estimate"),
        ("", ""),
        ("Total Modules", len(modules)),
        ("Completed Modules", sum(1 for module in modules if module[4] == "Done")),
        ("In Progress", sum(1 for module in modules if module[4] == "In Progress")),
        ("Not Started", sum(1 for module in modules if module[4] == "Not Started")),
        ("", ""),
        ("Original Pending Hours (Jul-09)", f"{total_orig}h"),
        ("Cursor-Adjusted Pending Hours", f"{total_cursor}h"),
        ("Hours Saved with Cursor", f"{total_orig - total_cursor}h"),
        ("Daily Target (avg)", f"{round(total_cursor / 7, 1)}h/day"),
        ("Recommended Daily Capacity", "8h/day (with Cursor)"),
        ("", ""),
        (
            "Priority Order",
            "1) Customer delivery/payments  2) Admin financials  3) Push notifications  4) QA on Jul 19",
        ),
        ("Risk", "RazorpayX payouts + FCM need external credentials — start early Jul 17"),
    ]
    for index, (key, value) in enumerate(summary, 1):
        ws3.cell(row=index, column=1, value=key).font = Font(bold=True)
        ws3.cell(row=index, column=2, value=value)
        if key == "Hard Deadline":
            ws3.cell(row=index, column=2).font = Font(bold=True, color="F05A28")
    ws3.column_dimensions["A"].width = 32
    ws3.column_dimensions["B"].width = 55

    output = "ReserveBites_Module_Time_Estimate_Jul13.xlsx"
    wb.save(output)
    print(f"Saved {output}")
    print(f"Pending modules: {len(pending)}")
    print(f"Hours: {total_orig}h -> {total_cursor}h")


if __name__ == "__main__":
    main()
