"""
Generate ReserveBites_Module_Role_Matrix.xlsx from Jul13 module list + codebase RBAC.

Reads module names/order/groups from ReserveBites_Module_Time_Estimate_Jul13.xlsx.
Role task cells are derived from permission checks and staff ROLE_PRESETS
(rb-frontend/src/pages/restaurant-panel/staffFormShared.tsx) and backend
restaurant_permissions / TaxAdminPermission / panel routes.
"""

from __future__ import annotations

from pathlib import Path

from openpyxl import Workbook, load_workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "ReserveBites_Module_Time_Estimate_Jul13.xlsx"
OUTPUT = ROOT / "ReserveBites_Module_Role_Matrix.xlsx"

ROLES = [
    "Super Admin",
    "Restaurant Owner",
    "Manager",
    "Customer / User",
    "Kitchen Staff",
    "Waiter",
]

HEADERS = ["Module Name", *ROLES]

# Styling
C_HEADER = "2C3E50"
C_TITLE = "E8441A"
C_LEGEND = "34495E"
C_SECTION = "FFF7ED"
C_SECTION_FG = "9A3412"
C_TBD = "FEF3C7"
C_WHITE = "FFFFFF"
C_SLATE = "334155"

THIN = Side(style="thin", color="E2E8F0")
BORDER = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)

FONT_TITLE = Font(name="Calibri", size=16, bold=True, color=C_WHITE)
FONT_LEGEND = Font(name="Calibri", size=10, color=C_WHITE)
FONT_HDR = Font(name="Calibri", size=10, bold=True, color=C_WHITE)
FONT_SECTION = Font(name="Calibri", size=11, bold=True, color=C_SECTION_FG)
FONT_MODULE = Font(name="Calibri", size=10, bold=True, color=C_SLATE)
FONT_BODY = Font(name="Calibri", size=9, color=C_SLATE)
FONT_TBD = Font(name="Calibri", size=9, italic=True, color="92400E")

FILL_HEADER = PatternFill("solid", fgColor=C_HEADER)
FILL_TITLE = PatternFill("solid", fgColor=C_TITLE)
FILL_LEGEND = PatternFill("solid", fgColor=C_LEGEND)
FILL_SECTION = PatternFill("solid", fgColor=C_SECTION)
FILL_TBD = PatternFill("solid", fgColor=C_TBD)

ALIGN_WRAP = Alignment(horizontal="left", vertical="top", wrap_text=True)
ALIGN_CENTER = Alignment(horizontal="center", vertical="center", wrap_text=True)
ALIGN_LEFT = Alignment(horizontal="left", vertical="center")

TBD = "TBD — verify"

# Module Name -> {role_column: short task}. Omit role or use None for blank.
# Based on: User.Role, RestaurantStaff ROLE_PRESETS, TaxAdminPermission,
# IsBranchStaffOrOwnerForTables, PanelLayout admin/owner/staff nav.
ROLE_TASKS: dict[str, dict[str, str]] = {
    # --- Authentication ---
    "Authentication & Authorization": {
        "Super Admin": "Admin JWT login; platform RBAC",
        "Restaurant Owner": "Owner portal login with JWT",
        "Manager": "Staff portal login with JWT",
        "Customer / User": "OTP/Google customer auth",
        "Kitchen Staff": "Staff portal login with JWT",
        "Waiter": "Staff portal login with JWT",
    },
    # --- Customer App ---
    "Home & Discovery": {
        "Customer / User": "Browse home, services, nearby",
    },
    "Search & Restaurant Browse": {
        "Customer / User": "Search and open restaurant pages",
    },
    "Delivery Ordering": {
        "Super Admin": "Oversees delivery orders in admin",
        "Restaurant Owner": "Accept/reject branch delivery",
        "Manager": "Operate delivery via orders module",
        "Customer / User": "Place, track, cancel delivery",
        "Waiter": "Handle delivery via orders module",
    },
    "Takeaway Ordering": {
        "Restaurant Owner": "Run takeaway queue and settings",
        "Manager": "Operate takeaway queue (preset)",
        "Customer / User": "Place and track takeaway orders",
        "Kitchen Staff": "Prep takeaway via takeaway module",
    },
    "Drive-Through Ordering": {
        "Restaurant Owner": "Drive-through settings and queue",
        "Manager": "Operate DT queue (takeaway perm)",
        "Customer / User": "Order, vehicle, I'm-here flow",
        "Kitchen Staff": "Prep DT via takeaway module",
    },
    "Dine-In, Reservations & Collections": {
        "Super Admin": "Admin bookings list and updates",
        "Restaurant Owner": "Manage branch reservations hub",
        "Manager": "Manage bookings (reservations perm)",
        "Customer / User": "Book, list, cancel reservations",
    },
    "Walk-In Queue": {
        "Super Admin": "Read-only platform walk-in queues",
        "Restaurant Owner": "Manage queue; entrance QR",
        "Manager": "Call/seat/cancel via tables module",
        "Customer / User": "Join/status via public QR",
        "Waiter": "Manage queue via tables module",
    },
    "Table QR Ordering": {
        "Restaurant Owner": "Table QR ops via tables module",
        "Manager": "Floor ops; receive unassigned calls",
        "Customer / User": "Scan QR, order, call waiter",
        "Waiter": "Serve assigned tables; get calls",
    },
    "Cart, Checkout & Payments": {
        "Customer / User": "Cart, coupons, pay at checkout",
    },
    "Orders, Reviews & Reorder": {
        "Restaurant Owner": "Reply to reviews; view orders",
        "Manager": "View order history (orders module)",
        "Customer / User": "History, review, reorder, tip",
        "Waiter": "View order history (orders module)",
    },
    "Profile & Onboarding": {
        "Customer / User": "Profile, addresses, preferences",
    },
    "Support Tickets": {
        "Super Admin": "Assign and reply in admin support",
        "Customer / User": "Create tickets; live chat",
    },
    "In-App Notifications": {
        "Super Admin": "Receives platform notifications",
        "Restaurant Owner": "Owner/staff notification feed",
        "Manager": "Staff personal notifications",
        "Customer / User": "Bell feed; mark notifications read",
        "Kitchen Staff": "Staff personal notifications",
        "Waiter": "Staff personal notifications",
    },
    "Push & SMS Notifications": {
        "Customer / User": TBD,  # FCM not fully built per Jul13 notes
        "Restaurant Owner": TBD,
        "Manager": TBD,
        "Waiter": TBD,
        "Kitchen Staff": TBD,
        "Super Admin": TBD,
    },
    # --- Restaurant Owner ---
    "Partner Onboarding": {
        "Super Admin": "Approve/reject partner applications",
        "Restaurant Owner": "Multi-step registration and docs",
    },
    "Dashboard & Core Operations": {
        "Restaurant Owner": "Owner dashboard; branch settings",
        "Manager": "Staff home for permitted modules",
        "Kitchen Staff": "Staff home for permitted modules",
        "Waiter": "Staff home for permitted modules",
    },
    "Live Orders & KDS": {
        "Restaurant Owner": "Live kanban and full KDS",
        "Manager": "Live orders + KDS (preset)",
        "Kitchen Staff": "Bump/prep on KDS (preset)",
        "Waiter": TBD,  # needs kds grant; preset off
    },
    "Menu Management": {
        "Super Admin": "Platform catalog and branch menus",
        "Restaurant Owner": "CRUD categories, items, variants",
        "Manager": "Edit menu when menu perm on",
        "Kitchen Staff": "Edit menu when menu perm on",
        "Customer / User": "Browse public restaurant menu",
    },
    "Inventory": {
        "Restaurant Owner": "Stock, POs, transfers, audits",
        "Manager": "Inventory writes (manager/inventory)",
        "Kitchen Staff": "View stock; log wastage (preset)",
    },
    "Tables & Floors": {
        "Super Admin": "Platform tables observability",
        "Restaurant Owner": "Floors, QR, merge/split, assign",
        "Manager": "Floor manager merge/split/assign",
        "Waiter": "Status/guests on assigned tables",
    },
    "Walk-In & Reservations": {
        "Restaurant Owner": "Queue + reservation time slots",
        "Manager": "Walk-in (tables) + reservations",
        "Waiter": "Walk-in queue via tables module",
    },
    "Takeaway, Pickup & Drive-Through Ops": {
        "Restaurant Owner": "Queues, pickup/DT settings",
        "Manager": "Operate takeaway/DT queues",
        "Kitchen Staff": "Prep takeaway/DT (preset)",
    },
    "Analytics, Reviews & Settlements": {
        "Restaurant Owner": "Analytics, review reply, payouts",
        "Super Admin": "Platform financials oversight",
    },
    "Offers & Deals": {
        "Restaurant Owner": "Create restaurant promos/deals",
        "Super Admin": "Platform offers and coupons",
        "Customer / User": "Apply offers at checkout",
    },
    "Staff Management": {
        "Restaurant Owner": "Create staff; role presets/perms",
    },
    # --- Restaurant Staff ---
    "Staff Panel": {
        "Manager": "Full staff panel per manager preset",
        "Kitchen Staff": "KDS/menu/takeaway/inventory panel",
        "Waiter": "Orders + tables staff panel",
        "Restaurant Owner": "Owns staff accounts for panel",
    },
    # --- POS & Kiosk ---
    "Point of Sale (POS)": {
        "Restaurant Owner": "Open POS; bill, pay, KOT/print",
        "Manager": "Run POS; approve deep discounts",
        "Waiter": TBD,  # pos preset off; grantable
        "Kitchen Staff": TBD,
        "Customer / User": TBD,  # guest at POS counter only informal
    },
    "Kiosk": {
        "Restaurant Owner": "Provision/manage branch kiosks",
        "Customer / User": "Order and pay on kiosk device",
    },
    # --- Delivery Agent ---
    "Portal & Operations": {
        "Super Admin": "Approve agents; oversee ops",
        # Delivery Agent role not in columns — leave others blank
    },
    "Earnings, COD & Payouts": {
        "Super Admin": "Agent payouts in admin financials",
    },
    # --- Admin Platform ---
    "Dashboard & Regional (Area Admin)": {
        "Super Admin": "Platform KPI dashboard",
    },
    "User Management": {
        "Super Admin": "List/update users; loyalty tweaks",
    },
    "Restaurant & Application Management": {
        "Super Admin": "Approve, suspend, oversee restaurants",
        "Restaurant Owner": "Submits application (partner side)",
    },
    "Orders, Bookings & Observability": {
        "Super Admin": "Orders, bookings, walk-in, tables",
    },
    "Financials & Settlements": {
        "Super Admin": "Settlements, mark-paid, partner pay",
        "Restaurant Owner": "Views own settlement history",
    },
    "Delivery Agent Management": {
        "Super Admin": "Approve/reject delivery agents",
    },
    "Marketing (Banners, Offers, Coupons)": {
        "Super Admin": "Banners, platform offers, coupons",
        "Customer / User": "Sees banners/offers on home",
    },
    "Loyalty Program": {
        "Super Admin": "Program, tiers, adjustments",
        "Customer / User": "Earn and redeem loyalty points",
        "Restaurant Owner": TBD,  # owner visibility of customer loyalty unclear
    },
    "Support": {
        "Super Admin": "Ticket queue, assign, reply, chat",
        "Customer / User": "Opens tickets from customer app",
    },
    "Catalog, Categories & Branch Menus": {
        "Super Admin": "Food categories and catalog admin",
        "Restaurant Owner": "Branch menu under owner panel",
    },
    "RBAC & Area Admins": {
        "Super Admin": "Roles, permissions, area admins",
    },
    "Analytics & Platform Settings": {
        "Super Admin": "Analytics; GST/platform settings",
    },
    # --- Payments ---
    "Payment Collection (Razorpay)": {
        "Super Admin": "Webhook/reconcile oversight",
        "Restaurant Owner": "POS/kiosk bill payment flows",
        "Manager": "POS bill pay when pos enabled",
        "Customer / User": "Pay online at checkout/kiosk",
    },
    "Payouts & Settlement Automation": {
        "Super Admin": "Generate/approve settlements",
        "Restaurant Owner": "Receive settlement payouts",
    },
    # --- Cross-Cutting ---
    "Marketing & Loyalty (Customer-Facing)": {
        "Super Admin": "Configures banners and loyalty",
        "Customer / User": "Sees banners; redeem loyalty",
        "Restaurant Owner": "Restaurant deals on customer UX",
    },
    "Reviews & Ratings": {
        "Restaurant Owner": "Reply to restaurant reviews",
        "Customer / User": "Submit ratings and reviews",
        "Super Admin": TBD,  # moderation surface unclear
    },
    "Email Notifications": {
        "Super Admin": "Receives admin/system emails",
        "Restaurant Owner": "Application and ops emails",
        "Customer / User": "OTP, order, reservation emails",
        "Manager": TBD,
        "Kitchen Staff": TBD,
        "Waiter": TBD,
    },
    "Real-Time (WebSockets)": {
        "Super Admin": "Support chat WebSocket",
        "Restaurant Owner": "Live orders/KDS/staff sockets",
        "Manager": "Staff realtime + live order feed",
        "Customer / User": "Order status WebSocket updates",
        "Kitchen Staff": "KDS realtime updates",
        "Waiter": "Staff realtime; waiter-call alerts",
    },
}


def load_modules_from_jul13() -> list[tuple[str, str | None]]:
    """
    Return ordered rows as (kind, value):
      ("section", "AUTHENTICATION") or ("module", "Authentication & Authorization")
    """
    wb = load_workbook(SOURCE, data_only=True)
    ws = wb["Modules"]
    rows: list[tuple[str, str | None]] = []
    for row in ws.iter_rows(min_row=5, max_row=ws.max_row, max_col=3, values_only=True):
        a, b, c = row[0], row[1], row[2]
        if a is None and b is None and c is None:
            continue
        if isinstance(b, str) and b.startswith("TOTAL"):
            break
        # Section header: group name in col A, B/C empty (e.g. AUTHENTICATION)
        if isinstance(a, str) and a.isupper() and b is None and c is None:
            rows.append(("section", a.strip()))
            continue
        # Module row: S.No, Module Group, Module Name
        if isinstance(c, str) and c.strip():
            rows.append(("module", c.strip()))
    return rows


def build_workbook(structure: list[tuple[str, str | None]]) -> tuple[Workbook, int, int]:
    wb = Workbook()
    ws = wb.active
    ws.title = "Role Matrix"

    cols = len(HEADERS)

    # Title
    ws.merge_cells(start_row=1, start_column=1, end_row=1, end_column=cols)
    title = ws.cell(1, 1, "RESERVEBITES — MODULE × ROLE RESPONSIBILITY MATRIX")
    title.fill = FILL_TITLE
    title.font = FONT_TITLE
    title.alignment = ALIGN_LEFT
    ws.row_dimensions[1].height = 28

    # Legend
    ws.merge_cells(start_row=2, start_column=1, end_row=2, end_column=cols)
    legend = ws.cell(
        2,
        1,
        "Legend: blank cell = no involvement in module  |  "
        "filled cell = that role’s specific task  |  "
        "yellow “TBD — verify” = needs manual confirmation from code review",
    )
    legend.fill = FILL_LEGEND
    legend.font = FONT_LEGEND
    legend.alignment = Alignment(horizontal="left", vertical="center", wrap_text=True)
    ws.row_dimensions[2].height = 32

    # Header
    header_row = 3
    for col, name in enumerate(HEADERS, start=1):
        cell = ws.cell(header_row, col, name)
        cell.fill = FILL_HEADER
        cell.font = FONT_HDR
        cell.alignment = ALIGN_CENTER
        cell.border = BORDER
    ws.row_dimensions[header_row].height = 24

    tbd_module_count = 0
    module_count = 0
    r = header_row + 1

    for kind, value in structure:
        if kind == "section":
            ws.merge_cells(start_row=r, start_column=1, end_row=r, end_column=cols)
            cell = ws.cell(r, 1, value)
            cell.fill = FILL_SECTION
            cell.font = FONT_SECTION
            cell.alignment = ALIGN_LEFT
            for col in range(1, cols + 1):
                c = ws.cell(r, col)
                c.fill = FILL_SECTION
                c.border = BORDER
            ws.row_dimensions[r].height = 22
            r += 1
            continue

        module_count += 1
        module_name = value or ""
        tasks = ROLE_TASKS.get(module_name, {})
        row_has_tbd = False

        name_cell = ws.cell(r, 1, module_name)
        name_cell.font = FONT_MODULE
        name_cell.alignment = ALIGN_WRAP
        name_cell.border = BORDER

        for col, role in enumerate(ROLES, start=2):
            text = tasks.get(role)
            cell = ws.cell(r, col)
            cell.border = BORDER
            cell.alignment = ALIGN_WRAP
            if not text:
                cell.value = None
                cell.font = FONT_BODY
            elif text == TBD:
                cell.value = TBD
                cell.fill = FILL_TBD
                cell.font = FONT_TBD
                row_has_tbd = True
            else:
                cell.value = text
                cell.font = FONT_BODY

        if row_has_tbd:
            tbd_module_count += 1
        ws.row_dimensions[r].height = 36
        r += 1

    # Column widths
    ws.column_dimensions["A"].width = 34
    for i in range(2, cols + 1):
        ws.column_dimensions[get_column_letter(i)].width = 22

    # Freeze: header row + Module Name column
    ws.freeze_panes = "B4"

    return wb, module_count, tbd_module_count


def main() -> None:
    if not SOURCE.exists():
        raise SystemExit(f"Missing source workbook: {SOURCE}")
    structure = load_modules_from_jul13()
    if not structure:
        raise SystemExit("No modules parsed from Jul13 workbook")
    wb, module_count, tbd_count = build_workbook(structure)
    wb.save(OUTPUT)
    print(f"Wrote {OUTPUT}")
    print(f"Modules: {module_count}")
    print(f"Modules with at least one TBD cell: {tbd_count}")
    sections = sum(1 for k, _ in structure if k == "section")
    print(f"Section groups: {sections}")
    print(
        "Note: Jul13 workbook has no GST & Tax Compliance / GST Critical / "
        "Discount-Funding / Display Estimate Drift groups — those were not invented."
    )


if __name__ == "__main__":
    main()
