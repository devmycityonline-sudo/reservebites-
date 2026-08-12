"""Simple tab-wise role Excel: Module + Status (Done / Partial / Not Done)."""
from __future__ import annotations

from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

OUT = Path(__file__).resolve().parent / "ReserveBites_Role_Status.xlsx"

HDR = PatternFill("solid", fgColor="F05A28")
HDR_FONT = Font(bold=True, color="FFFFFF", name="Calibri", size=11)
FONT = Font(name="Calibri", size=10)
THIN = Border(
    left=Side(style="thin", color="E2E8F0"),
    right=Side(style="thin", color="E2E8F0"),
    top=Side(style="thin", color="E2E8F0"),
    bottom=Side(style="thin", color="E2E8F0"),
)
FILL = {
    "Done": PatternFill("solid", fgColor="BBF7D0"),
    "Partial": PatternFill("solid", fgColor="FDE68A"),
    "Not Done": PatternFill("solid", fgColor="FECACA"),
}

# Each tab: list of (Module, Status)
# Status: Done | Partial | Not Done

CUSTOMER = [
    ("Home page", "Done"),
    ("Search restaurants / dishes", "Done"),
    ("Category browse", "Done"),
    ("Restaurants listing + filters", "Done"),
    ("Delivery mode page", "Done"),
    ("Takeaway mode page", "Done"),
    ("Dine-in mode page", "Done"),
    ("Dine-in collections", "Done"),
    ("Drive-through mode page", "Done"),
    ("Marketplace offers page", "Done"),
    ("Restaurant detail page", "Done"),
    ("Restaurant menu browse", "Done"),
    ("Menu item customize (variants / add-ons)", "Done"),
    ("Restaurant offers page", "Done"),
    ("Book table / reservation flow", "Done"),
    ("Takeaway order from restaurant", "Done"),
    ("Drive-through order from restaurant", "Done"),
    ("Save / favourite restaurant", "Done"),
    ("Cart", "Done"),
    ("Checkout", "Done"),
    ("Online payment (Razorpay)", "Done"),
    ("Loyalty points earn / redeem", "Done"),
    ("Order tracking (delivery)", "Done"),
    ("Pickup tracking", "Done"),
    ("Order detail", "Done"),
    ("My Orders (history / reorder / help)", "Done"),
    ("Cancel order", "Done"),
    ("Order review / rating", "Done"),
    ("My Reservations", "Done"),
    ("Reservation detail / cancel", "Done"),
    ("Walk-in join queue", "Done"),
    ("Walk-in status", "Done"),
    ("QR table ordering", "Done"),
    ("Login (email OTP)", "Done"),
    ("Register / Sign up", "Done"),
    ("Continue with Google", "Done"),
    ("Forgot password", "Not Done"),
    ("Logout", "Done"),
    ("Profile overview", "Done"),
    ("Edit profile / photo", "Done"),
    ("Loyalty / rewards on profile", "Done"),
    ("Saved addresses", "Done"),
    ("My vehicles", "Done"),
    ("Support tickets", "Done"),
    ("Saved restaurants", "Done"),
    ("My reviews", "Done"),
    ("Preferences / onboarding", "Done"),
    ("Help center", "Done"),
    ("About / Privacy / Terms / Sitemap", "Done"),
    ("Careers page", "Partial"),
    ("Blog page", "Partial"),
    ("Push notifications (full FCM)", "Not Done"),
]

OWNER = [
    ("Partner landing page", "Done"),
    ("Owner login (email OTP)", "Done"),
    ("Owner register / apply restaurant", "Done"),
    ("Continue with Google", "Not Done"),
    ("Forgot password", "Not Done"),
    ("Application status / view", "Done"),
    ("Owner logout", "Done"),
    ("Owner dashboard", "Done"),
    ("Branches list / add / edit", "Done"),
    ("Live orders / KDS", "Done"),
    ("All orders history", "Done"),
    ("POS (open POS app)", "Done"),
    ("Menu management", "Done"),
    ("Add menu item", "Done"),
    ("Inventory stock", "Done"),
    ("Inventory purchasing / vendors / PO", "Done"),
    ("Inventory transfers", "Done"),
    ("Inventory audits", "Done"),
    ("Table management", "Done"),
    ("Add table", "Done"),
    ("Walk-in queue", "Done"),
    ("Reservations management", "Done"),
    ("Pickup / takeaway orders", "Done"),
    ("Drive-through queue", "Done"),
    ("Drive-through settings", "Done"),
    ("Analytics", "Done"),
    ("Settlements", "Done"),
    ("SaaS billing overview", "Done"),
    ("Billing plans", "Done"),
    ("Billing add-ons", "Done"),
    ("Billing devices", "Done"),
    ("Billing checkout / pay", "Done"),
    ("Billing history", "Done"),
    ("Owner account", "Done"),
    ("Reviews moderation", "Done"),
    ("Offers list / create / edit", "Done"),
    ("Deals list / create / edit", "Done"),
    ("Staff management list", "Done"),
    ("Add / edit staff", "Done"),
    ("Reset staff password", "Done"),
    ("Set staff POS PIN", "Done"),
    ("Restaurant settings", "Done"),
    ("Owner chatbot / help", "Done"),
    ("Kiosk QR / device settings", "Done"),
]

# Generic staff (waiter default)
WAITER = [
    ("Staff login (username + password)", "Done"),
    ("Self register", "Not Done"),
    ("Continue with Google", "Not Done"),
    ("Forgot password (self)", "Not Done"),
    ("Logout", "Done"),
    ("Staff home / dashboard", "Done"),
    ("Table management (floor / captain)", "Done"),
    ("Live orders (view / table orders)", "Done"),
    ("Walk-in queue", "Done"),
    ("Reservations", "Partial"),
    ("Takeaway orders", "Partial"),
    ("Menu management", "Not Done"),
    ("KDS kitchen board", "Not Done"),
    ("POS billing", "Not Done"),
    ("Inventory", "Not Done"),
    ("Order history", "Done"),
]

KITCHEN_KDS = [
    ("Staff login (username + password)", "Done"),
    ("Self register", "Not Done"),
    ("Continue with Google", "Not Done"),
    ("Forgot password (self)", "Not Done"),
    ("Logout", "Done"),
    ("Staff home", "Done"),
    ("KDS / Live kitchen orders board", "Done"),
    ("Accept / start cooking / ready / serve", "Done"),
    ("Menu management", "Done"),
    ("Takeaway / drive-through kitchen view", "Done"),
    ("Inventory (kitchen stock)", "Done"),
    ("Table management", "Not Done"),
    ("Reservations", "Not Done"),
    ("Walk-in queue", "Not Done"),
    ("POS billing", "Not Done"),
    ("Order history", "Done"),
    ("KOT print / ticket routing", "Partial"),
]

POS_MANAGER = [
    ("Staff login (username + password)", "Done"),
    ("Self register", "Not Done"),
    ("Continue with Google", "Not Done"),
    ("Forgot password (self)", "Not Done"),
    ("Logout", "Done"),
    ("Staff home", "Done"),
    ("POS app open", "Done"),
    ("POS PIN unlock", "Done"),
    ("POS billing / payments", "Done"),
    ("POS table / dine-in bill", "Done"),
    ("POS KOT to kitchen", "Partial"),
    ("Live orders", "Done"),
    ("Menu management", "Done"),
    ("Table management", "Done"),
    ("Takeaway orders", "Done"),
    ("Order history", "Done"),
    ("Reservations", "Partial"),
    ("Walk-in queue", "Partial"),
    ("KDS board", "Partial"),
    ("Inventory", "Partial"),
]

MANAGER = [
    ("Staff login (username + password)", "Done"),
    ("Self register", "Not Done"),
    ("Continue with Google", "Not Done"),
    ("Forgot password (self)", "Not Done"),
    ("Logout", "Done"),
    ("Staff home", "Done"),
    ("Live orders / KDS", "Done"),
    ("Menu management", "Done"),
    ("Table management", "Done"),
    ("Walk-in queue", "Done"),
    ("Reservations", "Done"),
    ("Takeaway / drive-through", "Done"),
    ("Order history", "Done"),
    ("Inventory", "Done"),
    ("POS app + PIN", "Done"),
    ("Full module permissions", "Done"),
]

KIOSK = [
    ("Kiosk device setup / activate (PIN / QR)", "Done"),
    ("User login / register / Google", "Not Done"),
    ("Forgot password", "Not Done"),
    ("Kiosk menu browse", "Done"),
    ("Kiosk cart", "Done"),
    ("Kiosk place order", "Done"),
    ("Kiosk payment (Razorpay)", "Done"),
    ("Kiosk logout with PIN", "Done"),
    ("Standalone captain mobile app", "Not Done"),
]

DELIVERY = [
    ("Delivery landing page", "Done"),
    ("Register / apply", "Done"),
    ("Resubmit application", "Done"),
    ("Login (email OTP)", "Done"),
    ("Login (username/password legacy)", "Partial"),
    ("Continue with Google", "Not Done"),
    ("Forgot password", "Not Done"),
    ("Logout", "Done"),
    ("Approval status dashboard", "Done"),
    ("Active jobs home", "Done"),
    ("Accept / decline / deliver order", "Done"),
    ("Delivery history", "Done"),
    ("Earnings", "Done"),
    ("Profile / online toggle", "Done"),
    ("Notifications", "Done"),
]

SUPER = [
    ("Admin login (email OTP)", "Done"),
    ("Public admin register", "Not Done"),
    ("Continue with Google", "Not Done"),
    ("Forgot password", "Not Done"),
    ("Logout", "Done"),
    ("Super admin dashboard", "Done"),
    ("Admin profile", "Done"),
    ("Users management", "Done"),
    ("Area admins", "Done"),
    ("Roles", "Done"),
    ("Permissions", "Done"),
    ("Platform settings", "Done"),
    ("Device allocations", "Done"),
    ("SaaS billing (plans / addons / offers)", "Done"),
    ("Loyalty config", "Done"),
    ("Categories", "Done"),
    ("Tax / GST", "Done"),
    ("Branch menus", "Done"),
    ("Catalog restaurants", "Done"),
    ("Catalog food items", "Done"),
    ("Restaurants list", "Done"),
    ("Pending restaurant applications", "Done"),
    ("Incomplete drafts", "Done"),
    ("Add restaurant", "Done"),
    ("Restaurant detail / approve", "Done"),
    ("Platform orders", "Done"),
    ("Platform bookings", "Done"),
    ("Walk-in queues overview", "Done"),
    ("Platform tables", "Done"),
    ("Delivery agents list / add / detail", "Done"),
    ("Delivery earnings / payouts", "Done"),
    ("Restaurant settlements", "Done"),
    ("Financials", "Done"),
    ("Marketing banners", "Done"),
    ("Coupons", "Done"),
    ("Analytics", "Done"),
    ("Customer support inbox", "Done"),
    ("Owner chatbot tickets", "Done"),
]

AREA = [
    ("Admin login (email OTP)", "Done"),
    ("Public register", "Not Done"),
    ("Continue with Google", "Not Done"),
    ("Forgot password", "Not Done"),
    ("Logout", "Done"),
    ("Area admin dashboard", "Done"),
    ("Admin profile", "Done"),
    ("Users", "Done"),
    ("Restaurants (area)", "Done"),
    ("Restaurant detail / approve", "Done"),
    ("Orders", "Done"),
    ("Bookings", "Done"),
    ("Walk-in queues", "Done"),
    ("Tables", "Done"),
    ("Delivery agents", "Done"),
    ("Marketing (if permission)", "Partial"),
    ("Coupons (if permission)", "Partial"),
    ("Analytics (if permission)", "Partial"),
    ("Support (if permission)", "Partial"),
    ("Financials (if permission)", "Partial"),
    ("SaaS billing admin", "Not Done"),
    ("Loyalty admin", "Not Done"),
    ("Roles / permissions admin", "Not Done"),
    ("Settlements admin", "Not Done"),
    ("Delivery earnings admin", "Not Done"),
    ("Device allocations", "Not Done"),
    ("Platform settings", "Not Done"),
]

PLATFORM = [
    ("Customer Razorpay payments", "Done"),
    ("Kiosk Razorpay payments", "Done"),
    ("POS bill / split-bill payments", "Done"),
    ("SaaS subscription payments", "Done"),
    ("In-app notifications", "Done"),
    ("WebSocket live updates", "Done"),
    ("Media proxy", "Done"),
    ("Geo cities / areas", "Done"),
    ("RBAC seed roles/permissions", "Done"),
    ("Site access gate", "Done"),
    ("Mode switch cart guard", "Done"),
    ("Inventory system", "Done"),
    ("Loyalty system", "Done"),
    ("Offers / deals / promotions", "Done"),
    ("Walk-in waiting queue", "Done"),
    ("QR menu / table order", "Done"),
    ("Advance booking / reservations", "Done"),
    ("Multi mode (delivery/takeaway/dine-in/DT)", "Done"),
    ("Staff management", "Done"),
    ("Feedback / reviews", "Done"),
    ("Customer support tickets", "Done"),
    ("Full CRM product", "Not Done"),
    ("Dedicated captain mobile app", "Not Done"),
    ("Full mobile push (FCM)", "Not Done"),
]

TABS = [
    ("1_Customer", "Customer", CUSTOMER),
    ("2_Restaurant_Owner", "Restaurant Owner", OWNER),
    ("3_Waiter_Staff", "Waiter / Staff", WAITER),
    ("4_Kitchen_KDS", "Kitchen / KDS", KITCHEN_KDS),
    ("5_POS_Manager", "POS Manager", POS_MANAGER),
    ("6_Manager", "Manager (Staff)", MANAGER),
    ("7_Kiosk", "Kiosk", KIOSK),
    ("8_Delivery_Agent", "Delivery Agent", DELIVERY),
    ("9_Super_Admin", "Super Admin", SUPER),
    ("10_Area_Admin", "Area Admin", AREA),
    ("11_Platform", "Platform / Shared", PLATFORM),
]


def write_role_sheet(wb: Workbook, sheet_name: str, role_label: str, rows: list[tuple[str, str]]):
    ws = wb.create_sheet(sheet_name)
    ws.append(["Role", "Module", "Status"])
    for module, status in rows:
        ws.append([role_label, module, status])

    for c in range(1, 4):
        cell = ws.cell(1, c)
        cell.fill = HDR
        cell.font = HDR_FONT
        cell.alignment = Alignment(horizontal="center", vertical="center")
        cell.border = THIN
    ws.row_dimensions[1].height = 24
    ws.freeze_panes = "A2"
    ws.auto_filter.ref = ws.dimensions

    for r in range(2, len(rows) + 2):
        for c in range(1, 4):
            cell = ws.cell(r, c)
            cell.font = FONT
            cell.border = THIN
            cell.alignment = Alignment(vertical="center", wrap_text=True)
        st = ws.cell(r, 3).value
        if st in FILL:
            ws.cell(r, 3).fill = FILL[st]
            ws.cell(r, 3).alignment = Alignment(horizontal="center", vertical="center")

    ws.column_dimensions["A"].width = 22
    ws.column_dimensions["B"].width = 48
    ws.column_dimensions["C"].width = 14

    dv = DataValidation(type="list", formula1='"Done,Partial,Not Done"', allow_blank=False)
    ws.add_data_validation(dv)
    dv.add(f"C2:C{len(rows) + 1}")

    # counts at bottom
    done = sum(1 for _, s in rows if s == "Done")
    partial = sum(1 for _, s in rows if s == "Partial")
    not_done = sum(1 for _, s in rows if s == "Not Done")
    total = len(rows)
    foot = len(rows) + 3
    ws.cell(foot, 1, "TOTAL")
    ws.cell(foot, 2, f"Done {done} | Partial {partial} | Not Done {not_done} | All {total}")
    ws.cell(foot, 1).font = Font(bold=True, name="Calibri", size=10)
    ws.cell(foot, 2).font = Font(bold=True, name="Calibri", size=10)


def main():
    wb = Workbook()
    # remove default; create tabs in order
    default = wb.active
    wb.remove(default)

    all_rows: list[tuple[str, str, str]] = []
    for sheet_name, role_label, rows in TABS:
        write_role_sheet(wb, sheet_name, role_label, rows)
        for module, status in rows:
            all_rows.append((role_label, module, status))

    # All-in-one tab at end for filter
    ws = wb.create_sheet("0_ALL_Roles")
    # move to first
    wb.move_sheet(ws, offset=-len(wb.sheetnames) + 1)
    ws.append(["Role", "Module", "Status"])
    for role, module, status in all_rows:
        ws.append([role, module, status])
    for c in range(1, 4):
        cell = ws.cell(1, c)
        cell.fill = HDR
        cell.font = HDR_FONT
        cell.alignment = Alignment(horizontal="center", vertical="center")
        cell.border = THIN
    ws.freeze_panes = "A2"
    ws.auto_filter.ref = ws.dimensions
    for r in range(2, len(all_rows) + 2):
        for c in range(1, 4):
            cell = ws.cell(r, c)
            cell.font = FONT
            cell.border = THIN
        st = ws.cell(r, 3).value
        if st in FILL:
            ws.cell(r, 3).fill = FILL[st]
            ws.cell(r, 3).alignment = Alignment(horizontal="center", vertical="center")
    ws.column_dimensions["A"].width = 22
    ws.column_dimensions["B"].width = 48
    ws.column_dimensions["C"].width = 14
    dv = DataValidation(type="list", formula1='"Done,Partial,Not Done"', allow_blank=False)
    ws.add_data_validation(dv)
    dv.add(f"C2:C{len(all_rows) + 1}")

    OUT.parent.mkdir(parents=True, exist_ok=True)
    try:
        wb.save(OUT)
    except PermissionError:
        alt = OUT.with_name("ReserveBites_Role_Status_NEW.xlsx")
        wb.save(alt)
        print(f"Locked; wrote {alt}")
        print(f"Total modules: {len(all_rows)}")
        return
    print(f"Wrote {OUT}")
    print(f"Tabs: {len(TABS)} roles + ALL")
    print(f"Total modules: {len(all_rows)}")


if __name__ == "__main__":
    main()
