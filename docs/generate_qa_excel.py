"""Generate ReserveBites module-wise / role-wise QA Excel workbook."""

from __future__ import annotations

from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

HEADERS = [
    "TC ID",
    "Role",
    "Module",
    "Submodule",
    "Case Type",
    "Severity",
    "Priority",
    "Title",
    "Preconditions",
    "Input / Test Data",
    "Steps",
    "Expected Output",
    "Actual Output",
    "Status",
    "Bug Ref",
    "Notes",
]

# Case Type: Best | Worst | Edge
# Severity: Critical | Major | Minor


def tc(
    tid: str,
    role: str,
    module: str,
    sub: str,
    case_type: str,
    severity: str,
    priority: str,
    title: str,
    pre: str,
    inp: str,
    steps: str,
    expected: str,
    notes: str = "",
) -> dict:
    return {
        "TC ID": tid,
        "Role": role,
        "Module": module,
        "Submodule": sub,
        "Case Type": case_type,
        "Severity": severity,
        "Priority": priority,
        "Title": title,
        "Preconditions": pre,
        "Input / Test Data": inp,
        "Steps": steps,
        "Expected Output": expected,
        "Actual Output": "",
        "Status": "Not Run",
        "Bug Ref": "",
        "Notes": notes,
    }


def build_cases() -> list[dict]:
    rows: list[dict] = []

    # ═══════════════════════════════════════════════════════════
    # CUSTOMER
    # ═══════════════════════════════════════════════════════════
    R = "Customer"

    rows += [
        tc("CUS-AUTH-B01", R, "Auth", "Login", "Best", "Critical", "P0",
           "Customer login with valid OTP succeeds",
           "Registered customer phone exists",
           "Valid phone + correct OTP",
           "1. Open app\n2. Login\n3. Enter phone\n4. Enter OTP\n5. Submit",
           "Session created; redirected to home; profile accessible"),
        tc("CUS-AUTH-W01", R, "Auth", "Login", "Worst", "Critical", "P0",
           "Login with wrong OTP is rejected",
           "Registered customer",
           "Valid phone + wrong OTP",
           "1. Login\n2. Enter phone\n3. Enter incorrect OTP\n4. Submit",
           "Error shown; no session; cannot open /orders"),
        tc("CUS-AUTH-W02", R, "Auth", "Login", "Worst", "Major", "P1",
           "Login with unregistered phone fails gracefully",
           "None",
           "Unregistered phone number",
           "1. Login with unknown phone\n2. Request OTP",
           "Clear error or signup prompt; no crash"),
        tc("CUS-AUTH-E01", R, "Auth", "Protected routes", "Edge", "Major", "P1",
           "Unauthenticated user blocked from protected pages",
           "Logged out",
           "Direct URL: /orders, /profile, /reservations, /saved",
           "1. Open each protected URL while logged out",
           "Auth modal/gate; no private data leaked"),
        tc("CUS-AUTH-B02", R, "Auth", "Google OAuth", "Best", "Major", "P1",
           "Google login completes successfully",
           "Valid Google account",
           "Google OAuth credentials",
           "1. Click Google login\n2. Complete OAuth\n3. Return to /auth/google/callback",
           "Logged in; lands on home"),
        tc("CUS-AUTH-W03", R, "Auth", "Google OAuth", "Worst", "Major", "P2",
           "Google OAuth cancel/deny handled",
           "None",
           "User cancels Google consent",
           "1. Start Google login\n2. Cancel on Google screen",
           "Return to app with error/cancel message; no broken session"),
    ]

    rows += [
        tc("CUS-DISC-B01", R, "Discovery", "Home", "Best", "Critical", "P0",
           "Home loads restaurants for selected location",
           "Location set; restaurants in city",
           "City with active restaurants",
           "1. Open /\n2. Allow/set location",
           "Featured restaurants/categories visible"),
        tc("CUS-DISC-W01", R, "Discovery", "Home", "Worst", "Major", "P1",
           "Home empty state when no restaurants nearby",
           "Location with zero restaurants",
           "Remote/empty city",
           "1. Set location to empty zone\n2. Open home",
           "Friendly empty state; no spinner forever"),
        tc("CUS-DISC-B02", R, "Discovery", "Mode switch", "Best", "Critical", "P0",
           "Switch order mode with empty cart",
           "Empty cart",
           "Switch Delivery → Takeaway → Dine-in → Drive-through",
           "1. Open OrderModeTabBar\n2. Click each mode",
           "Navigates to correct hub; cart unchanged"),
        tc("CUS-DISC-W02", R, "Discovery", "Mode switch", "Worst", "Major", "P0",
           "Switch mode with items asks confirm modal then clears cart",
           "Cart has items in Delivery mode",
           "Cart items + switch to Takeaway",
           "1. Add items in Delivery\n2. Switch to Takeaway\n3. Confirm modal",
           "In-app confirm modal (not window.confirm); cart cleared; navigates"),
        tc("CUS-DISC-E01", R, "Discovery", "Mode switch", "Edge", "Minor", "P2",
           "Cancel mode-switch confirm keeps cart and mode",
           "Cart has items",
           "Click switch → Cancel on modal",
           "1. Attempt mode switch\n2. Cancel",
           "Stay on current mode; cart intact"),
        tc("CUS-DISC-B03", R, "Discovery", "Search", "Best", "Major", "P1",
           "Search returns matching restaurants/items",
           "Indexed data exists",
           "Valid search keyword e.g. 'pizza'",
           "1. Open /search\n2. Type keyword",
           "Relevant results shown"),
        tc("CUS-DISC-W03", R, "Discovery", "Search", "Worst", "Minor", "P2",
           "Search with no match shows empty state",
           "None",
           "Nonsense keyword 'zzzzxxqq'",
           "1. Search nonsense",
           "Empty state; no crash"),
        tc("CUS-DISC-B04", R, "Discovery", "Restaurant detail", "Best", "Critical", "P0",
           "Open restaurant detail and view menu",
           "Active restaurant with menu",
           "Valid restaurant ID",
           "1. Open /restaurant/:id",
           "Menu, hours, offers visible; can add items"),
        tc("CUS-DISC-W04", R, "Discovery", "Restaurant detail", "Worst", "Major", "P1",
           "Invalid restaurant ID shows not found",
           "None",
           "restaurant ID = 99999999",
           "1. Open /restaurant/99999999",
           "404/error UI; no blank white page"),
    ]

    rows += [
        tc("CUS-CART-B01", R, "Cart & Checkout", "Cart", "Best", "Critical", "P0",
           "Add item with variant and addon to cart",
           "Logged in optional; restaurant open",
           "Item + variant + addon selections",
           "1. Open menu\n2. Customize item\n3. Add to cart\n4. Open /cart",
           "Correct price/qty; line items match selection"),
        tc("CUS-CART-W01", R, "Cart & Checkout", "Cart", "Worst", "Major", "P1",
           "Cannot add item from second restaurant without confirm",
           "Cart has Restaurant A items",
           "Try add from Restaurant B",
           "1. Add from A\n2. Open B\n3. Add item",
           "Confirm switch restaurant; old cart cleared only after confirm"),
        tc("CUS-CART-B02", R, "Cart & Checkout", "Checkout Delivery", "Best", "Critical", "P0",
           "Place delivery order with in-zone address and COD",
           "Logged in; in-zone address; cart ready",
           "Delivery address in zone; payment=COD",
           "1. Checkout\n2. Select address\n3. Place order",
           "Order created; tracking URL; cart cleared"),
        tc("CUS-CART-W02", R, "Cart & Checkout", "Checkout Delivery", "Worst", "Critical", "P0",
           "Out-of-zone address blocked or warned via modal",
           "Logged in; address outside delivery city",
           "Out-of-zone address selected",
           "1. Checkout\n2. Pick out-of-zone address\n3. Confirm",
           "In-app confirm/warn modal; order rejected or warned clearly"),
        tc("CUS-CART-W03", R, "Cart & Checkout", "Checkout", "Worst", "Critical", "P0",
           "Checkout with empty cart blocked",
           "Empty cart",
           "None",
           "1. Open /checkout with empty cart",
           "Redirect/error; cannot place order"),
        tc("CUS-CART-B03", R, "Cart & Checkout", "Payment UPI", "Best", "Critical", "P0",
           "Successful UPI/Razorpay payment places order",
           "UPI enabled; cart ready",
           "Valid Razorpay test payment success",
           "1. Checkout → UPI\n2. Complete payment",
           "Order paid/placed; confirmation shown"),
        tc("CUS-CART-W04", R, "Cart & Checkout", "Payment UPI", "Worst", "Critical", "P0",
           "Failed/cancelled payment does not create paid order",
           "Cart ready",
           "Cancel Razorpay payment",
           "1. Start UPI\n2. Cancel payment",
           "No paid order; user can retry; cart retained where designed"),
        tc("CUS-CART-E01", R, "Cart & Checkout", "Promo", "Edge", "Major", "P1",
           "Invalid promo code rejected",
           "Cart with payable amount",
           "Invalid code 'FAKE100'",
           "1. Apply promo at checkout",
           "Error toast; total unchanged"),
        tc("CUS-CART-B04", R, "Cart & Checkout", "Promo", "Best", "Major", "P1",
           "Valid promo reduces payable amount",
           "Active coupon matching rules",
           "Valid promo code",
           "1. Apply code\n2. Place order",
           "Discount applied; order total correct"),
        tc("CUS-CART-B05", R, "Cart & Checkout", "Takeaway", "Best", "Critical", "P0",
           "Place takeaway order successfully",
           "Restaurant supports takeaway",
           "Takeaway mode cart",
           "1. Order via takeaway flow\n2. Checkout",
           "Order type=takeaway; pickup tracking available"),
        tc("CUS-CART-B06", R, "Cart & Checkout", "Drive-through", "Best", "Major", "P1",
           "Place drive-through order successfully",
           "Restaurant supports DT",
           "DT cart + vehicle if required",
           "1. Drive-through restaurant flow\n2. Checkout",
           "Order type=drive-through; appears in owner DT queue"),
    ]

    rows += [
        tc("CUS-ORD-B01", R, "Orders", "History", "Best", "Critical", "P0",
           "Order history lists past orders",
           "Customer has past orders",
           "Auth session",
           "1. Open /orders",
           "Orders listed with status and totals"),
        tc("CUS-ORD-W01", R, "Orders", "History", "Worst", "Minor", "P2",
           "Empty order history shows empty state",
           "New customer with no orders",
           "None",
           "1. Open /orders",
           "Empty state CTA; no error"),
        tc("CUS-ORD-B02", R, "Orders", "Tracking", "Best", "Critical", "P0",
           "Live delivery tracking shows status progression",
           "Active delivery order",
           "Valid order id",
           "1. Open /order-tracking/:id",
           "Status timeline updates; agent info when assigned"),
        tc("CUS-ORD-W02", R, "Orders", "Detail", "Worst", "Major", "P1",
           "Cannot view another customer's order",
           "Logged in as Customer A",
           "Order ID belonging to Customer B",
           "1. Open /orders/{B's id}",
           "403/404; no data leak"),
        tc("CUS-ORD-B03", R, "Orders", "Pickup tracking", "Best", "Major", "P1",
           "Pickup tracking for takeaway order",
           "Takeaway order placed",
           "Order id",
           "1. Open /pickup-tracking/:id",
           "Ready/picked statuses visible"),
    ]

    rows += [
        tc("CUS-RES-B01", R, "Reservations", "Book", "Best", "Critical", "P0",
           "Book reservation with available slot and party size",
           "Branch has active slots/tables",
           "Date=tomorrow; party=2; available slot",
           "1. /restaurant/:id/reserve\n2. Select date/party/slot\n3. Submit",
           "Booking created; confirmation code shown; listed in /reservations"),
        tc("CUS-RES-W01", R, "Reservations", "Book", "Worst", "Critical", "P0",
           "Cannot book full/capacity-exhausted slot",
           "Slot remaining capacity = 0 for party size",
           "Party size larger than remaining tables",
           "1. Select full slot\n2. Attempt book",
           "Slot disabled/full; booking rejected with clear message"),
        tc("CUS-RES-W02", R, "Reservations", "Book", "Worst", "Major", "P1",
           "Cannot book past date/time",
           "None",
           "Past date selected",
           "1. Try select yesterday",
           "Past dates disabled or validation error"),
        tc("CUS-RES-B02", R, "Reservations", "Cancel", "Best", "Major", "P1",
           "Cancel upcoming reservation when allowed",
           "Upcoming reservation with can_cancel=true",
           "Reservation id",
           "1. Open detail\n2. Cancel\n3. Confirm modal",
           "Status=cancelled; capacity freed; modal not window.confirm"),
        tc("CUS-RES-W03", R, "Reservations", "Cancel", "Worst", "Minor", "P2",
           "Cannot cancel non-cancellable reservation",
           "Reservation already seated/completed",
           "Reservation id",
           "1. Open detail\n2. Look for cancel",
           "Cancel hidden/disabled"),
        tc("CUS-RES-E01", R, "Reservations", "Capacity", "Edge", "Critical", "P0",
           "Remaining capacity reflects free tables not raw booking count",
           "Tables + overlapping bookings",
           "Party size that needs multiple seats",
           "1. Book until tables exhausted\n2. Check remaining on slots",
           "'X left' matches free table capacity for party size"),
    ]

    rows += [
        tc("CUS-TBL-B01", R, "Table QR", "Order", "Best", "Critical", "P0",
           "Scan active table QR and place dine-in order",
           "Active table QR token",
           "Valid /table/:token; menu items",
           "1. Open table URL\n2. Add items\n3. Place order",
           "Order linked to table; appears on KDS/POS"),
        tc("CUS-TBL-W01", R, "Table QR", "Order", "Worst", "Critical", "P0",
           "Inactive/invalid table token blocked",
           "Inactive table or bad token",
           "Invalid token",
           "1. Open /table/badtoken",
           "Blocked/error screen; cannot order"),
        tc("CUS-WI-B01", R, "Walk-in", "Join", "Best", "Critical", "P0",
           "Guest joins walk-in queue successfully",
           "Branch walk-in enabled",
           "Name; phone 10-digit IN; party 2",
           "1. Open /walkin/:branchToken\n2. Submit form",
           "Status page with position; waiting status"),
        tc("CUS-WI-W01", R, "Walk-in", "Join", "Worst", "Major", "P1",
           "Party size >20 rejected",
           "Walk-in enabled",
           "Party size=21",
           "1. Enter party 21\n2. Submit",
           "Validation error; not joined"),
        tc("CUS-WI-W02", R, "Walk-in", "Join", "Worst", "Major", "P1",
           "Invalid phone rejected",
           "Walk-in enabled",
           "Phone='123'",
           "1. Submit invalid phone",
           "Validation error"),
        tc("CUS-WI-B02", R, "Walk-in", "Status", "Best", "Major", "P1",
           "Guest sees called status and can confirm seat",
           "Staff called the guest",
           "Status token",
           "1. Open status page\n2. Confirm seat when called",
           "Status → seated"),
        tc("CUS-WI-E01", R, "Walk-in", "Cancel", "Edge", "Minor", "P2",
           "Guest cancels own queue spot",
           "In waiting status",
           "Status token",
           "1. Cancel from status page",
           "Status cancelled; removed from staff waiting list"),
    ]

    rows += [
        tc("CUS-PRF-B01", R, "Profile", "Addresses", "Best", "Major", "P1",
           "Add and set default delivery address",
           "Logged in",
           "Valid Indian address + phone",
           "1. Profile → addresses\n2. Add\n3. Set default",
           "Address saved; default flagged"),
        tc("CUS-PRF-W01", R, "Profile", "Addresses", "Worst", "Major", "P1",
           "Delete address requires confirm modal",
           "Saved address exists",
           "Address id",
           "1. Delete address\n2. Confirm/cancel modal",
           "Modal confirm; deleted only on confirm"),
        tc("CUS-PRF-B02", R, "Profile", "Vehicles", "Best", "Minor", "P2",
           "Add vehicle for drive-through",
           "Logged in",
           "Vehicle type + number",
           "1. Add vehicle\n2. Save",
           "Vehicle listed"),
        tc("CUS-PRF-W02", R, "Profile", "Vehicles", "Worst", "Minor", "P2",
           "Delete vehicle requires confirm modal",
           "Vehicle exists",
           "Vehicle id",
           "1. Delete vehicle",
           "Modal confirm; removed on confirm"),
        tc("CUS-PRF-B03", R, "Profile", "Reviews", "Best", "Minor", "P2",
           "Submit review after completed order",
           "Completed order",
           "Rating + comment",
           "1. Submit review",
           "Review visible in My Reviews and owner reviews"),
        tc("CUS-PRF-B04", R, "Profile", "Support", "Best", "Major", "P1",
           "Create support ticket",
           "Logged in",
           "Subject + description",
           "1. /support-tickets\n2. Create",
           "Ticket open; appears for admin support"),
        tc("CUS-PRF-W03", R, "Profile", "Support", "Worst", "Minor", "P2",
           "Cannot reply to closed ticket",
           "Ticket status=closed",
           "Ticket id",
           "1. Open closed ticket\n2. Try reply",
           "Reply disabled"),
    ]

    # ═══════════════════════════════════════════════════════════
    # OWNER
    # ═══════════════════════════════════════════════════════════
    R = "Restaurant Owner"

    rows += [
        tc("OWN-ONB-B01", R, "Onboarding", "Register", "Best", "Critical", "P0",
           "Complete restaurant registration and see pending status",
           "New owner credentials",
           "Valid business details + branches",
           "1. /restaurant/register\n2. Complete steps\n3. Submit",
           "Application pending; status page accurate"),
        tc("OWN-ONB-W01", R, "Onboarding", "Login", "Worst", "Critical", "P0",
           "Unapproved owner cannot access panel",
           "Application still pending",
           "Valid login",
           "1. Login as pending owner\n2. Open /restaurant-panel",
           "Blocked/redirected to application status"),
        tc("OWN-ONB-B02", R, "Onboarding", "Login", "Best", "Critical", "P0",
           "Approved owner logs into dashboard",
           "Admin approved restaurant",
           "Valid credentials",
           "1. /restaurant/login\n2. Open panel",
           "Dashboard loads for restaurant"),
        tc("OWN-DASH-B01", R, "Dashboard", "KPIs", "Best", "Major", "P1",
           "Dashboard KPIs load for selected branch",
           "Orders exist",
           "Branch A selected",
           "1. Open /restaurant-panel\n2. Switch branch",
           "Metrics refresh per branch"),
        tc("OWN-DASH-W01", R, "Dashboard", "KPIs", "Worst", "Minor", "P2",
           "Dashboard handles zero-data branch",
           "New empty branch",
           "Branch with no orders",
           "1. Select empty branch",
           "Zeros/empty charts; no crash"),
    ]

    rows += [
        tc("OWN-BR-B01", R, "Branches", "CRUD", "Best", "Critical", "P0",
           "Add branch with map location",
           "Owner logged in",
           "Name, address, lat/lng via OSM picker",
           "1. Branches → Add\n2. Fill form\n3. Pick location\n4. Save",
           "Branch created; map shows; selectable in switcher"),
        tc("OWN-BR-B02", R, "Branches", "CRUD", "Best", "Major", "P1",
           "Edit branch details",
           "Branch exists",
           "Updated phone/hours",
           "1. Edit branch\n2. Save",
           "Changes persist"),
        tc("OWN-BR-W01", R, "Branches", "Delete", "Worst", "Critical", "P0",
           "Delete non-primary branch asks modal confirm",
           "Secondary branch exists",
           "Branch name",
           "1. Delete branch\n2. Confirm modal",
           "Modal (not window.confirm); deleted after confirm"),
        tc("OWN-BR-W02", R, "Branches", "Delete", "Worst", "Major", "P1",
           "Cannot delete primary branch",
           "Primary branch",
           "Primary branch id",
           "1. Attempt delete primary",
           "Delete disabled/blocked"),
        tc("OWN-BR-E01", R, "Branches", "Map", "Edge", "Major", "P1",
           "Branch location picker shows map (OSM embed)",
           "Owner adding/editing branch",
           "Valid coordinates",
           "1. Open location picker",
           "Map iframe loads (not blank staticmap)"),
    ]

    rows += [
        tc("OWN-MENU-B01", R, "Menu", "Items", "Best", "Critical", "P0",
           "Create menu item with price and category",
           "Branch selected",
           "Name, price, category, food type",
           "1. Menu → Add item\n2. Save",
           "Item appears on menu and customer side"),
        tc("OWN-MENU-B02", R, "Menu", "Variants/Addons", "Best", "Critical", "P0",
           "Add variant and addon group with options",
           "Item exists",
           "Variant price; addon required/optional",
           "1. Edit item\n2. Add variant\n3. Add addon group+options",
           "Customer can select; price updates"),
        tc("OWN-MENU-W01", R, "Menu", "Delete", "Worst", "Major", "P0",
           "Delete item/variant/addon requires confirm modal",
           "Item with extras",
           "Item/variant/group/option",
           "1. Delete each\n2. Confirm",
           "Modal confirm for each; removed only on confirm"),
        tc("OWN-MENU-W02", R, "Menu", "Validation", "Worst", "Major", "P1",
           "Cannot save item without required fields",
           "Menu page open",
           "Empty name / invalid price",
           "1. Submit empty form",
           "Validation errors; not saved"),
        tc("OWN-MENU-B03", R, "Menu", "Availability", "Best", "Major", "P1",
           "Toggle item availability updates customer menu",
           "Item active",
           "Toggle off",
           "1. Toggle unavailable\n2. Open customer menu",
           "Item hidden or marked unavailable"),
        tc("OWN-MENU-B04", R, "Menu", "Ingredients", "Best", "Major", "P2",
           "Link inventory ingredient to menu item",
           "Inventory item exists",
           "Qty per dish",
           "1. /menu/ingredients\n2. Link\n3. Save",
           "Link saved; delete asks confirm"),
    ]

    rows += [
        tc("OWN-LO-B01", R, "Live Orders", "KDS", "Best", "Critical", "P0",
           "Accept new order and progress to completed",
           "Live ops allowed; KDS entitled; incoming order",
           "Order in New column",
           "1. Accept\n2. Preparing\n3. Ready\n4. Complete",
           "Status updates; customer tracking reflects"),
        tc("OWN-LO-W01", R, "Live Orders", "SaaS Gate", "Worst", "Critical", "P0",
           "Live orders blocked without plan/live_ops",
           "No active plan / live_ops_allowed=false",
           "Open /restaurant-panel/orders",
           "1. Navigate Live Orders",
           "SaasLiveOpsGuard locked UI / upgrade CTA"),
        tc("OWN-LO-W02", R, "Live Orders", "Reject", "Worst", "Major", "P1",
           "Reject order with reason",
           "New order",
           "Reject reason",
           "1. Reject order\n2. Enter reason",
           "Order cancelled/rejected; customer notified"),
        tc("OWN-AO-B01", R, "All Orders", "History", "Best", "Major", "P1",
           "Filter all orders by date/status",
           "Historical orders",
           "Date range + status filter",
           "1. /orders/all\n2. Apply filters",
           "Correct filtered list"),
    ]

    rows += [
        tc("OWN-TBL-B01", R, "Tables", "Floor", "Best", "Critical", "P0",
           "Create floor and table; generate QR",
           "captain_app entitled",
           "Floor name; table number; seats; shape",
           "1. Tables → add floor/table\n2. Generate QR",
           "Floor plan updated; QR opens /table/:token"),
        tc("OWN-TBL-W01", R, "Tables", "SaaS Gate", "Worst", "Critical", "P0",
           "Tables blocked without captain_app",
           "Feature off",
           "Open /restaurant-panel/tables",
           "1. Navigate Tables",
           "SaasFeatureGuard locked screen"),
        tc("OWN-TBL-W02", R, "Tables", "Delete", "Worst", "Major", "P0",
           "Delete table asks confirm; 409 if occupied",
           "Occupied table with active order",
           "Table number",
           "1. Delete occupied table",
           "Confirm modal; then 409/error cannot remove"),
        tc("OWN-TBL-B02", R, "Tables", "Status", "Best", "Major", "P1",
           "Change table status available→occupied→cleaning→available",
           "Table exists",
           "Status values",
           "1. Update statuses sequentially",
           "Status pill updates; staff sees same"),
        tc("OWN-WI-B01", R, "Walk-in Queue", "Ops", "Best", "Critical", "P0",
           "Call guest, assign table, seat",
           "captain_app; guest waiting",
           "Waiting entry",
           "1. Call\n2. Assign table\n3. Seat",
           "Guest status seated; table occupied"),
        tc("OWN-WI-W01", R, "Walk-in Queue", "Cancel", "Worst", "Major", "P1",
           "Cancel queue entry with confirm modal",
           "Waiting guest",
           "Entry id",
           "1. Cancel\n2. Confirm",
           "Modal confirm; guest cancelled"),
    ]

    rows += [
        tc("OWN-RES-B01", R, "Reservations", "Time Slots", "Best", "Critical", "P0",
           "Add custom time slot",
           "Branch selected",
           "Day=Mon; 12:00-15:00; duration=60; capacity=20",
           "1. Reservations → Time slots → Add\n2. Save",
           "Slot listed; customer sees generated bookable times"),
        tc("OWN-RES-B02", R, "Reservations", "Time Slots", "Best", "Critical", "P0",
           "Edit time slot via Edit button",
           "Slot exists",
           "Change end time and capacity",
           "1. Click Edit pencil\n2. Update fields\n3. Update slot",
           "Form prefilled; changes saved; toast success"),
        tc("OWN-RES-W01", R, "Reservations", "Time Slots", "Worst", "Major", "P0",
           "Delete time slot requires confirm modal",
           "Slot exists",
           "Slot day/window",
           "1. Click Delete\n2. Confirm modal",
           "Modal; slot removed only on confirm"),
        tc("OWN-RES-B03", R, "Reservations", "Time Slots", "Best", "Major", "P1",
           "Toggle slot inactive hides from customer booking",
           "Active slot",
           "Toggle off",
           "1. Switch Active off\n2. Customer reserve page",
           "Inactive slot not bookable"),
        tc("OWN-RES-W02", R, "Reservations", "Time Slots", "Worst", "Major", "P1",
           "Invalid time window rejected (end before start)",
           "Form open",
           "start=15:00 end=12:00",
           "1. Save invalid window",
           "API/UI validation error"),
        tc("OWN-RES-B04", R, "Reservations", "Bookings", "Best", "Critical", "P0",
           "Confirm pending reservation and seat guest",
           "Pending booking",
           "Booking id + table",
           "1. Confirm\n2. Assign table\n3. Seat",
           "Status seated; table reserved/occupied"),
        tc("OWN-RES-W03", R, "Reservations", "Bookings", "Worst", "Major", "P1",
           "Mark no-show frees table",
           "Confirmed booking past time",
           "Booking id",
           "1. Mark no-show",
           "Status no_show; capacity freed"),
    ]

    rows += [
        tc("OWN-PK-B01", R, "Pickup", "Queue", "Best", "Major", "P1",
           "Mark takeaway order ready for pickup",
           "delivery feature on; takeaway order",
           "Order id",
           "1. /pickup\n2. Mark ready",
           "Customer pickup tracking updates"),
        tc("OWN-PK-W01", R, "Pickup", "SaaS Gate", "Worst", "Critical", "P0",
           "Pickup blocked without delivery feature",
           "delivery feature off",
           "Open /pickup",
           "1. Navigate",
           "Feature guard locked"),
        tc("OWN-DT-B01", R, "Drive-through", "Queue", "Best", "Major", "P1",
           "Process drive-through queue order",
           "delivery feature; DT order",
           "Order id",
           "1. DT queue\n2. Advance status",
           "Queue updates; customer notified"),
        tc("OWN-DT-B02", R, "Drive-through", "Settings", "Best", "Minor", "P2",
           "Configure DT pickup time slots",
           "Settings access",
           "Label + minutes",
           "1. DT settings\n2. Add slot\n3. Save",
           "Slots available on customer DT flow"),
    ]

    rows += [
        tc("OWN-STF-B01", R, "Staff", "Invite", "Best", "Critical", "P0",
           "Add staff with permissions and login link",
           "Owner logged in",
           "Name, phone, role=Kitchen, perms=kds",
           "1. Staff → Add\n2. Assign perms/branches\n3. Save\n4. Copy login link",
           "Staff can login via branch URL; only KDS visible"),
        tc("OWN-STF-W01", R, "Staff", "Deactivate", "Worst", "Major", "P0",
           "Deactivate staff requires confirm modal",
           "Active staff",
           "Staff name",
           "1. Deactivate\n2. Confirm",
           "Modal; staff cannot login after"),
        tc("OWN-STF-B02", R, "Staff", "Reactivate", "Best", "Major", "P1",
           "Reactivate staff with confirm modal",
           "Inactive staff",
           "Staff name",
           "1. Reactivate\n2. Confirm",
           "Modal; can login again"),
        tc("OWN-STF-W02", R, "Staff", "Permissions", "Worst", "Critical", "P0",
           "Staff without module permission cannot open module",
           "Staff with only menu permission",
           "Deep link /restaurant-staff/live-orders",
           "1. Login as limited staff\n2. Open KDS URL",
           "Blocked/redirect; nav hides KDS"),
    ]

    rows += [
        tc("OWN-OFF-B01", R, "Offers", "CRUD", "Best", "Major", "P1",
           "Create offer that applies at checkout",
           "Owner logged in",
           "Code, discount %, min order",
           "1. Offers → New\n2. Save\n3. Customer apply at checkout",
           "Discount applied when rules match"),
        tc("OWN-OFF-W01", R, "Offers", "Delete", "Worst", "Major", "P1",
           "Delete offer with confirm modal",
           "Offer exists",
           "Offer title",
           "1. Delete",
           "Modal confirm; removed"),
        tc("OWN-DEAL-B01", R, "Deals", "CRUD", "Best", "Major", "P1",
           "Create and edit deal",
           "Owner logged in",
           "Deal title + items",
           "1. Create deal\n2. Edit\n3. Save",
           "Deal visible to customers where configured"),
        tc("OWN-DEAL-W01", R, "Deals", "Delete", "Worst", "Major", "P1",
           "Delete deal with confirm modal",
           "Deal exists",
           "Deal title",
           "1. Delete",
           "Modal; removed"),
        tc("OWN-REV-B01", R, "Reviews", "Reply", "Best", "Minor", "P2",
           "Owner replies to customer review",
           "Review exists",
           "Reply text",
           "1. Reviews → Reply\n2. Save",
           "Reply visible on customer side"),
    ]

    rows += [
        tc("OWN-INV-B01", R, "Inventory", "Items", "Best", "Critical", "P0",
           "Create inventory item and stock-in",
           "Branch selected",
           "Item name, unit, qty",
           "1. Inventory → Items\n2. Create\n3. Stock-in",
           "Qty updated; history logged"),
        tc("OWN-INV-W01", R, "Inventory", "Items", "Worst", "Major", "P0",
           "Deactivate item requires confirm modal",
           "Active item",
           "Item name",
           "1. Deactivate",
           "Modal; item deactivated"),
        tc("OWN-INV-B02", R, "Inventory", "Purchasing", "Best", "Major", "P1",
           "Create vendor, PR, PO, receive with variance",
           "Inventory enabled",
           "Vendor + line items",
           "1. Vendors\n2. Request\n3. PO\n4. Receive",
           "Stock increases; variance tab shows diffs"),
        tc("OWN-INV-B03", R, "Inventory", "Transfers", "Best", "Major", "P1",
           "Transfer stock between branches",
           "Two branches; stock available",
           "From/to branch + qty",
           "1. Create transfer\n2. Approve\n3. Send\n4. Receive",
           "Source decreases; destination increases"),
        tc("OWN-INV-W02", R, "Inventory", "Transfers", "Worst", "Major", "P1",
           "Cannot transfer more than available stock",
           "Stock qty=5",
           "Transfer qty=50",
           "1. Create oversize transfer",
           "Validation/error; stock unchanged"),
        tc("OWN-INV-B04", R, "Inventory", "Audits", "Best", "Major", "P1",
           "Complete stock audit posting variances",
           "Items exist",
           "Counted qty ≠ system qty",
           "1. Start audit\n2. Enter counts\n3. Complete",
           "Variances posted; only one open audit"),
        tc("OWN-INV-W03", R, "Inventory", "Audits", "Worst", "Minor", "P2",
           "Cannot start second open audit",
           "One audit already open",
           "None",
           "1. Start another audit",
           "Blocked with message"),
        tc("OWN-INV-E01", R, "Inventory", "Branch Gate", "Edge", "Major", "P1",
           "Inventory pages require branch selection",
           "No branch selected",
           "Open inventory",
           "1. Open inventory routes",
           "Branch gate message; no crash"),
    ]

    rows += [
        tc("OWN-BIL-B01", R, "Billing", "Plans", "Best", "Critical", "P0",
           "Select plan and complete checkout",
           "Owner can select plan",
           "Plan + monthly/annual",
           "1. Billing → Plans\n2. Select\n3. Checkout pay",
           "Subscription active; features unlocked"),
        tc("OWN-BIL-W01", R, "Billing", "Trial/Past due", "Worst", "Critical", "P0",
           "Past-due subscription limits live ops",
           "Subscription past_due",
           "Open live orders/POS",
           "1. Open gated routes",
           "Trial/past-due banner; live ops blocked"),
        tc("OWN-BIL-B02", R, "Billing", "Addons", "Best", "Critical", "P0",
           "Purchase branch addon qty (POS/KDS/etc)",
           "Active plan",
           "Increase pos addon qty",
           "1. Addons\n2. Change qty\n3. Confirm proration modal\n4. Pay",
           "Capacity increases; proration confirm shown"),
        tc("OWN-BIL-B03", R, "Billing", "Devices", "Best", "Major", "P1",
           "View device usage rings and force-release session",
           "Active POS session",
           "Device session id",
           "1. Billing → Devices\n2. Force release\n3. Confirm",
           "Modal confirm; slot freed; usage decreases"),
        tc("OWN-BIL-W02", R, "Billing", "Devices", "Worst", "Critical", "P0",
           "New POS blocked when device capacity full",
           "POS slots at 100%",
           "Open /pos as owner",
           "1. Acquire POS session",
           "Error cannot reserve terminal; upgrade CTA"),
        tc("OWN-BIL-B04", R, "Billing", "History", "Best", "Minor", "P2",
           "View invoice history and print",
           "Paid invoices exist",
           "Invoice id",
           "1. Billing history\n2. Expand\n3. Print/PDF",
           "Invoice details accurate"),
        tc("OWN-SET-B01", R, "Settings", "Service modes", "Best", "Major", "P1",
           "Enable/disable delivery/dine-in/takeaway/DT",
           "Owner settings",
           "Toggle modes",
           "1. Settings\n2. Toggle\n3. Save",
           "Customer hubs reflect availability"),
        tc("OWN-SET-B02", R, "Settings", "Hours", "Best", "Major", "P1",
           "Set operating hours used when no custom slots",
           "No custom time slots",
           "Mon-Sun hours",
           "1. Save hours\n2. Customer reserve",
           "Slots auto-generated from hours"),
        tc("OWN-SET-B03", R, "Settings", "Kiosk provision", "Best", "Major", "P1",
           "Generate kiosk PIN/QR for setup",
           "kiosk feature entitled",
           "Provision credentials",
           "1. Settings → Kiosk\n2. Generate",
           "PIN/QR works on /kiosk/setup"),
        tc("OWN-AN-B01", R, "Analytics", "Reports", "Best", "Minor", "P2",
           "Analytics charts load with filters",
           "Historical sales",
           "Date filter",
           "1. Open analytics\n2. Filter",
           "Charts/numbers load"),
        tc("OWN-STL-B01", R, "Settlements", "Payouts", "Best", "Minor", "P2",
           "Settlements list loads",
           "Settlement data exists",
           "None",
           "1. Open settlements",
           "Payout figures shown"),
    ]

    # ═══════════════════════════════════════════════════════════
    # STAFF
    # ═══════════════════════════════════════════════════════════
    R = "Restaurant Staff"

    rows += [
        tc("STF-AUTH-B01", R, "Auth", "Login", "Best", "Critical", "P0",
           "Staff login via branch URL succeeds",
           "Active staff invite",
           "Valid /restaurant-staff/:slug/:code/login + credentials",
           "1. Open login link\n2. Sign in",
           "Dashboard cards for permitted modules"),
        tc("STF-AUTH-W01", R, "Auth", "Login", "Worst", "Critical", "P0",
           "Invalid staff login link shows invalid page",
           "None",
           "Bad slug/code",
           "1. Open invalid login URL",
           "/restaurant-staff/invalid"),
        tc("STF-AUTH-W02", R, "Auth", "Login", "Worst", "Critical", "P0",
           "Deactivated staff cannot login",
           "Staff deactivated by owner",
           "Valid credentials",
           "1. Attempt login",
           "Rejected"),
        tc("STF-AUTH-B02", R, "Auth", "Session", "Best", "Major", "P0",
           "Staff remains logged in after idle (no auto logout)",
           "Staff session; keep-alive enabled",
           "Idle > 45–60 min then use app",
           "1. Idle\n2. Perform action",
           "Token refreshed; still logged in until Logout"),
        tc("STF-AUTH-B03", R, "Auth", "Logout", "Best", "Major", "P1",
           "Manual logout clears staff session and releases POS slot",
           "Staff on POS with session",
           "Click Logout",
           "1. Logout",
           "Logged out; POS slot released if applicable"),
        tc("STF-PERM-W01", R, "Permissions", "Route guard", "Worst", "Critical", "P0",
           "Deep link to unauthorized module blocked",
           "Staff without kds permission",
           "/restaurant-staff/live-orders",
           "1. Open URL",
           "Redirect to staff home; no data"),
        tc("STF-KDS-B01", R, "Live Orders", "KDS", "Best", "Critical", "P0",
           "Kitchen advances tickets on kanban/rail",
           "kds perm + feature + live ops",
           "Incoming order",
           "1. Open live orders\n2. Move ticket statuses",
           "Board updates; sounds if enabled"),
        tc("STF-KDS-W01", R, "Live Orders", "SaaS Gate", "Worst", "Critical", "P0",
           "KDS blocked without kds feature",
           "Permission yes, feature no",
           "Open live orders",
           "1. Navigate",
           "SaasFeatureGuard denied"),
        tc("STF-TBL-B01", R, "Tables", "Ops", "Best", "Major", "P1",
           "Staff updates table status",
           "tables perm + captain_app",
           "Table id + status",
           "1. Tables\n2. Change status",
           "Synced with owner floor plan"),
        tc("STF-WI-B01", R, "Walk-in", "Ops", "Best", "Major", "P1",
           "Staff manages walk-in queue",
           "tables perm + captain_app",
           "Waiting guest",
           "1. Call/seat/cancel",
           "Guest status page updates"),
        tc("STF-RES-B01", R, "Reservations", "Bookings", "Best", "Major", "P1",
           "Staff confirms reservation",
           "reservations permission",
           "Pending booking",
           "1. Confirm booking",
           "Status updated"),
        tc("STF-TK-B01", R, "Takeaway", "Queue", "Best", "Major", "P1",
           "Staff processes takeaway under delivery feature",
           "takeaway perm + delivery feature",
           "Takeaway order",
           "1. Takeaway module\n2. Mark ready",
           "Order progresses"),
        tc("STF-ORD-B01", R, "Order History", "List", "Best", "Minor", "P2",
           "Staff views order history",
           "orders permission",
           "None",
           "1. Open orders",
           "Past orders listed"),
        tc("STF-INV-B01", R, "Inventory", "Wastage", "Best", "Major", "P1",
           "Staff logs wastage",
           "inventory permission",
           "Item + qty + reason",
           "1. Inventory\n2. Log wastage",
           "Stock decreases; history entry"),
        tc("STF-INV-W01", R, "Inventory", "Manager-only", "Worst", "Major", "P1",
           "Non-manager cannot create purchase request",
           "Staff inventory view-only/wastage",
           "Try create PR",
           "1. Attempt purchase request",
           "Action hidden or 403"),
        tc("STF-MENU-B01", R, "Menu", "Toggle", "Best", "Minor", "P2",
           "Staff toggles item availability if permitted",
           "menu permission",
           "Item toggle",
           "1. Menu\n2. Toggle",
           "Availability updates"),
    ]

    # ═══════════════════════════════════════════════════════════
    # DELIVERY AGENT
    # ═══════════════════════════════════════════════════════════
    R = "Delivery Agent"

    rows += [
        tc("DEL-ONB-B01", R, "Onboarding", "Register", "Best", "Critical", "P0",
           "Register delivery agent application",
           "New agent",
           "Valid docs + vehicle + phone",
           "1. /delivery-agent/register\n2. Submit",
           "Pending status on dashboard"),
        tc("DEL-ONB-W01", R, "Onboarding", "Login", "Worst", "Critical", "P0",
           "Unapproved agent cannot open home panel",
           "Pending application",
           "Login",
           "1. Login\n2. Open /delivery-agent/home",
           "Redirected to application dashboard"),
        tc("DEL-ONB-B02", R, "Onboarding", "Resubmit", "Best", "Major", "P1",
           "Rejected agent resubmits application",
           "Rejected status",
           "Updated documents",
           "1. /application/edit\n2. Resubmit",
           "Status back to pending"),
        tc("DEL-JOB-B01", R, "Orders", "Accept", "Best", "Critical", "P0",
           "Go online, accept delivery, complete flow",
           "Approved agent; available order",
           "Accept within timeout",
           "1. Toggle online\n2. Accept\n3. Picked up\n4. Out for delivery\n5. Delivered",
           "Customer tracking updates; earnings logged"),
        tc("DEL-JOB-W01", R, "Orders", "Timeout", "Worst", "Major", "P0",
           "Miss accept timeout removes/declines offer",
           "Incoming offer with 30s timer",
           "Do nothing until timeout",
           "1. Wait for timeout",
           "Offer expires; order reassigned/available again"),
        tc("DEL-JOB-W02", R, "Orders", "Decline", "Worst", "Major", "P1",
           "Decline delivery offer",
           "Incoming order",
           "Decline",
           "1. Decline",
           "Order not assigned to agent; stored as declined locally if designed"),
        tc("DEL-EAR-B01", R, "Earnings", "Summary", "Best", "Major", "P1",
           "Earnings today/week match completed deliveries",
           "Completed deliveries",
           "None",
           "1. Open earnings",
           "Totals correct; COD pending shown"),
        tc("DEL-EAR-B02", R, "Earnings", "COD deposit", "Best", "Minor", "P2",
           "Mark COD deposited",
           "COD pending",
           "Deposit action",
           "1. Mark deposited",
           "COD status updates"),
        tc("DEL-HIS-B01", R, "History", "List", "Best", "Minor", "P2",
           "History shows completed deliveries",
           "Past deliveries",
           "None",
           "1. Open history\n2. Expand",
           "Details visible"),
        tc("DEL-PRF-B01", R, "Profile", "View", "Best", "Minor", "P2",
           "Profile shows vehicle and approval status",
           "Approved agent",
           "None",
           "1. Open profile",
           "Correct data"),
        tc("DEL-SEC-W01", R, "Security", "Isolation", "Worst", "Critical", "P0",
           "Agent cannot open owner/admin panels",
           "Agent logged in",
           "URLs /restaurant-panel, /admin",
           "1. Visit URLs",
           "Denied/redirect"),
    ]

    # ═══════════════════════════════════════════════════════════
    # SUPER ADMIN
    # ═══════════════════════════════════════════════════════════
    R = "Super Admin"

    rows += [
        tc("ADM-AUTH-B01", R, "Auth", "Login", "Best", "Critical", "P0",
           "Super admin login to platform dashboard",
           "Super admin credentials",
           "Valid login",
           "1. /admin/login\n2. Open /admin",
           "KPIs load"),
        tc("ADM-AUTH-W01", R, "Auth", "Login", "Worst", "Critical", "P0",
           "Non-admin cannot access /admin",
           "Customer/owner session",
           "Open /admin",
           "1. Navigate",
           "Redirect to login/denied"),
        tc("ADM-RST-B01", R, "Restaurants", "Approve", "Best", "Critical", "P0",
           "Approve pending restaurant application",
           "Pending application",
           "Restaurant id",
           "1. Restaurants pending\n2. Approve",
           "Owner can login to panel"),
        tc("ADM-RST-W01", R, "Restaurants", "Reject", "Worst", "Critical", "P0",
           "Reject restaurant requires reason",
           "Pending application",
           "Reject without/with reason",
           "1. Reject\n2. Provide reason",
           "Reason required; owner sees rejection"),
        tc("ADM-RST-B02", R, "Restaurants", "Incomplete", "Best", "Major", "P1",
           "View incomplete registration draft",
           "Draft exists",
           "draftId",
           "1. Open incomplete/:draftId",
           "Draft details shown"),
        tc("ADM-RST-W02", R, "Restaurants", "Suspend", "Worst", "Major", "P1",
           "Suspend restaurant with confirm",
           "Approved restaurant",
           "Restaurant id",
           "1. Suspend\n2. Confirm",
           "Confirm dialog; restaurant deactivated"),
        tc("ADM-CAT-B01", R, "Catalog", "Categories", "Best", "Major", "P1",
           "Create category",
           "Super admin",
           "Name + image",
           "1. Categories → Add\n2. Save",
           "Category listed"),
        tc("ADM-CAT-W01", R, "Catalog", "Delete", "Worst", "Major", "P1",
           "Delete category/food item/catalog restaurant with modal",
           "Entity exists",
           "Entity name",
           "1. Delete each",
           "Confirm modal; removed"),
        tc("ADM-RBAC-B01", R, "Access Control", "Roles", "Best", "Critical", "P0",
           "Create role and assign permissions",
           "Super admin",
           "Role name + permissions",
           "1. Roles → Create\n2. Assign\n3. Save",
           "Role usable for admin users"),
        tc("ADM-RBAC-W01", R, "Access Control", "Delete role", "Worst", "Major", "P1",
           "Delete role with confirm modal",
           "Unused role",
           "Role name",
           "1. Delete",
           "Modal; deleted"),
        tc("ADM-RBAC-B02", R, "Access Control", "Area Admins", "Best", "Critical", "P0",
           "Create area admin with assigned cities",
           "Super admin",
           "User + areas",
           "1. Area Admins → Add\n2. Save",
           "Area admin can login to /admin/area"),
        tc("ADM-RBAC-W02", R, "Access Control", "Remove area admin", "Worst", "Major", "P1",
           "Remove area admin with confirm modal",
           "Area admin exists",
           "Admin id",
           "1. Remove",
           "Modal; loses region access"),
        tc("ADM-AGT-B01", R, "Delivery Agents", "Approve", "Best", "Critical", "P0",
           "Approve delivery agent",
           "Pending agent",
           "Agent id",
           "1. Agents → Approve",
           "Agent can open home panel"),
        tc("ADM-AGT-W01", R, "Delivery Agents", "Reject", "Worst", "Major", "P1",
           "Reject agent application",
           "Pending agent",
           "Reason",
           "1. Reject",
           "Agent cannot deliver; can resubmit"),
        tc("ADM-MKT-B01", R, "Marketing", "Banners/Offers", "Best", "Major", "P1",
           "Create homepage banner and offer",
           "marketing.manage",
           "Banner image + offer rules",
           "1. Marketing add\n2. Save",
           "Visible on customer home"),
        tc("ADM-MKT-W01", R, "Marketing", "Delete", "Worst", "Major", "P1",
           "Delete banner/offer/coupon with confirm",
           "Entities exist",
           "Ids",
           "1. Delete each",
           "Confirm modal; removed"),
        tc("ADM-CUP-B01", R, "Coupons", "CRUD", "Best", "Major", "P1",
           "Create platform coupon redeemable at checkout",
           "marketing.manage",
           "Code + discount",
           "1. Coupons → Create\n2. Customer redeem",
           "Discount applies"),
        tc("ADM-SAAS-B01", R, "SaaS Billing", "Plans", "Best", "Critical", "P0",
           "Create SaaS plan with feature codes",
           "Super admin",
           "Plan with pos,kds,captain_app,delivery,kiosk flags",
           "1. saas-billing plans new\n2. Save",
           "Plan appears on owner billing plans"),
        tc("ADM-SAAS-B02", R, "SaaS Billing", "Addons/Offers", "Best", "Critical", "P0",
           "Create addon and pricing offer",
           "Super admin",
           "Addon module + offer",
           "1. Create addon\n2. Create offer",
           "Owner can purchase addon"),
        tc("ADM-SAAS-B03", R, "SaaS Billing", "Devices", "Best", "Major", "P1",
           "View/manage device allocations",
           "Restaurants with devices",
           "None",
           "1. Device allocations",
           "Entitlements/MRR visible"),
        tc("ADM-SAAS-E01", R, "SaaS Billing", "Offline billing", "Edge", "Major", "P1",
           "Enable offline billing shows banner",
           "Super admin",
           "Toggle ON + reason",
           "1. Enable offline billing",
           "Red banner; owner checkout may skip online pay"),
        tc("ADM-FIN-B01", R, "Finance", "Financials", "Best", "Major", "P1",
           "View financials with permission",
           "financials.view",
           "Date filters",
           "1. Open financials",
           "Reports load"),
        tc("ADM-FIN-W01", R, "Finance", "Permission", "Worst", "Major", "P1",
           "Admin without financials.view blocked",
           "Admin missing permission",
           "Open /admin/financials",
           "1. Navigate",
           "Permission gate blocks"),
        tc("ADM-OPS-B01", R, "Ops", "Orders/Bookings/Queues/Tables", "Best", "Major", "P1",
           "Oversight pages load with filters",
           "Platform activity",
           "Filters",
           "1. Open orders, bookings, walkin-queues, tables",
           "Data accurate"),
        tc("ADM-SUP-B01", R, "Support", "Tickets", "Best", "Major", "P1",
           "Assign and reply to support ticket",
           "support.manage; open ticket",
           "Reply text",
           "1. Support\n2. Assign\n3. Reply\n4. Resolve",
           "Customer sees reply; status updates"),
        tc("ADM-LOY-B01", R, "Loyalty", "Config", "Best", "Minor", "P2",
           "Configure loyalty program",
           "Super admin",
           "Points rules",
           "1. Loyalty\n2. Save",
           "Rules apply at checkout when enabled"),
        tc("ADM-USR-B01", R, "Users", "Suspend", "Best", "Major", "P1",
           "Suspend user with confirm",
           "Active user",
           "User id",
           "1. Suspend\n2. Confirm",
           "Confirm dialog; user cannot login"),
        tc("ADM-SET-B01", R, "Settings", "Platform", "Best", "Minor", "P2",
           "Save platform settings",
           "Super admin",
           "Setting values",
           "1. Settings\n2. Save",
           "Persisted"),
    ]

    # ═══════════════════════════════════════════════════════════
    # AREA ADMIN
    # ═══════════════════════════════════════════════════════════
    R = "Area Admin"

    rows += [
        tc("ARA-DASH-B01", R, "Dashboard", "Regional", "Best", "Critical", "P0",
           "Area dashboard shows only assigned cities",
           "Area admin with cities",
           "Login",
           "1. /admin/area",
           "KPIs for assigned region only"),
        tc("ARA-RST-B01", R, "Restaurants", "Approve regional", "Best", "Critical", "P0",
           "Approve restaurant in assigned area",
           "Pending in region",
           "Restaurant id",
           "1. Approve",
           "Approved; owner can login"),
        tc("ARA-RST-W01", R, "Restaurants", "Scope", "Worst", "Critical", "P0",
           "Cannot see/act on restaurants outside area",
           "Restaurant outside cities",
           "Outside restaurant id",
           "1. List/detail",
           "Hidden or 403"),
        tc("ARA-SEC-W01", R, "Security", "Super-only routes", "Worst", "Critical", "P0",
           "Cannot access SaaS billing, roles, area-admins, settings",
           "Area admin session",
           "URLs: /admin/saas-billing, /admin/roles, /admin/area-admins, /admin/settings",
           "1. Deep-link each",
           "Blocked by AdminRequireSuperAdmin"),
        tc("ARA-SEC-W02", R, "Security", "Sidebar", "Worst", "Major", "P1",
           "Financials/settlements/device allocations hidden from sidebar",
           "Area admin",
           "None",
           "1. Inspect admin nav",
           "Super-only items not shown"),
        tc("ARA-OPS-B01", R, "Ops", "Orders", "Best", "Major", "P1",
           "View regional orders",
           "Orders in region",
           "Filters",
           "1. /admin/orders",
           "Only regional data"),
        tc("ARA-MKT-B01", R, "Marketing", "If permitted", "Best", "Minor", "P2",
           "Marketing accessible only with marketing.manage",
           "Permission granted",
           "None",
           "1. Open marketing",
           "Loads when permitted; blocked otherwise"),
    ]

    # ═══════════════════════════════════════════════════════════
    # POS
    # ═══════════════════════════════════════════════════════════
    R = "POS"

    rows += [
        tc("POS-ACC-B01", R, "Access", "Owner", "Best", "Critical", "P0",
           "Owner opens POS with branch and acquires session",
           "pos feature + live ops; capacity available",
           "Branch selected",
           "1. Open /pos\n2. Select branch if needed",
           "POS UI loads; session acquired"),
        tc("POS-ACC-W01", R, "Access", "Capacity", "Worst", "Critical", "P0",
           "POS blocked when device capacity full",
           "All POS slots used",
           "Open /pos",
           "1. Acquire",
           "Error cannot reserve POS terminal"),
        tc("POS-ACC-W02", R, "Access", "SaaS Gate", "Worst", "Critical", "P0",
           "POS blocked without pos feature or live ops",
           "Feature/plan off",
           "Open /pos",
           "1. Navigate",
           "Feature/live-ops guard"),
        tc("POS-ACC-W03", R, "Access", "Staff perm", "Worst", "Critical", "P0",
           "Staff without pos permission denied",
           "Staff no pos perm",
           "Open /pos",
           "1. Navigate",
           "Denied"),
        tc("POS-ORD-B01", R, "Orders", "Dine-in", "Best", "Critical", "P0",
           "Create dine-in order on table, send to kitchen, pay",
           "POS open; table free",
           "Items + table + cash payment",
           "1. Select table\n2. Add items\n3. Send kitchen\n4. Pay",
           "KDS ticket; bill paid; table status updates"),
        tc("POS-ORD-B02", R, "Orders", "Takeaway/Delivery/DT", "Best", "Major", "P1",
           "Place takeaway/delivery/drive-through from POS",
           "POS open",
           "Order type + items",
           "1. Switch type\n2. Add\n3. Charge",
           "Correct order_type created"),
        tc("POS-ORD-W01", R, "Orders", "Amend paid", "Worst", "Major", "P1",
           "Cannot amend paid order",
           "Order already paid",
           "Try add item",
           "1. Attempt amend",
           "Blocked with message"),
        tc("POS-PAY-B01", R, "Billing", "Split/discount", "Best", "Major", "P1",
           "Apply discount within limit and split bill",
           "Open unpaid order",
           "Discount %; split parts",
           "1. Discount modal\n2. Split\n3. Pay parts",
           "Totals correct; payments recorded"),
        tc("POS-PAY-W01", R, "Billing", "Discount limit", "Worst", "Major", "P1",
           "Discount above auto-limit rejected",
           "Open order",
           "Discount > allowed %",
           "1. Enter oversized discount",
           "Validation error"),
        tc("POS-UI-B01", R, "UI", "Search/readability", "Best", "Minor", "P2",
           "Menu search and large readable cards work",
           "POS open",
           "Search keyword",
           "1. Search menu\n2. Add item",
           "Results found; UI readable"),
        tc("POS-HOLD-B01", R, "Orders", "Hold/recall", "Best", "Minor", "P2",
           "Hold and recall order",
           "Draft order",
           "Hold then recall",
           "1. Hold\n2. Recall",
           "Order restored"),
        tc("POS-CXL-W01", R, "Orders", "Cancel", "Worst", "Major", "P1",
           "Cancel order requires confirmation",
           "Open order",
           "Cancel",
           "1. Cancel order",
           "Confirm dialog; cancelled after confirm"),
    ]

    # ═══════════════════════════════════════════════════════════
    # KIOSK
    # ═══════════════════════════════════════════════════════════
    R = "Kiosk"

    rows += [
        tc("KSK-SET-B01", R, "Setup", "PIN", "Best", "Critical", "P0",
           "Activate kiosk with valid 6-digit PIN",
           "Owner provisioned PIN; kiosk feature on",
           "Correct PIN",
           "1. /kiosk/setup\n2. Enter PIN",
           "Redirect to /kiosk app"),
        tc("KSK-SET-B02", R, "Setup", "QR", "Best", "Critical", "P0",
           "Activate kiosk via QR from owner settings",
           "Valid QR payload",
           "Scan/enter QR JSON",
           "1. Setup via QR",
           "Authenticated kiosk session"),
        tc("KSK-SET-W01", R, "Setup", "PIN", "Worst", "Critical", "P0",
           "Wrong PIN rejected",
           "Kiosk setup open",
           "Wrong PIN",
           "1. Enter wrong PIN",
           "Error; not activated"),
        tc("KSK-SET-W02", R, "Setup", "Entitlement", "Worst", "Critical", "P0",
           "Setup fails without kiosk entitlement",
           "kiosk feature off",
           "Valid PIN",
           "1. Attempt setup",
           "Fails with entitlement/capacity message"),
        tc("KSK-ORD-B01", R, "Ordering", "Flow", "Best", "Critical", "P0",
           "Full kiosk flow: type → menu → cart → pay → confirm",
           "Kiosk authenticated",
           "Dine-in/takeaway + items + payment",
           "1. Attract\n2. Order type\n3. Add items\n4. Pay\n5. Confirm",
           "Order placed; ticket printable"),
        tc("KSK-ORD-W01", R, "Ordering", "Payment fail", "Worst", "Major", "P0",
           "Failed payment does not confirm order as paid",
           "At payment screen",
           "Cancel UPI/card",
           "1. Cancel payment",
           "No false success; can retry"),
        tc("KSK-ORD-E01", R, "Ordering", "Idle timeout", "Edge", "Major", "P1",
           "Idle timeout resets to attract screen",
           "Mid-order",
           "Wait idle timeout",
           "1. Stop interacting until timeout",
           "Cart reset; attract screen"),
        tc("KSK-ORD-W02", R, "Ordering", "Destructive", "Worst", "Minor", "P2",
           "Cancel/reset uses AlertDialog confirm",
           "Items in cart",
           "Cancel order",
           "1. Cancel/reset",
           "AlertDialog confirm; not window.confirm"),
    ]

    # ═══════════════════════════════════════════════════════════
    # PUBLIC / CROSS-CUTTING
    # ═══════════════════════════════════════════════════════════
    R = "Public / Guest"

    rows += [
        tc("PUB-HOME-B01", R, "Browse", "Guest browse", "Best", "Major", "P1",
           "Guest can browse restaurants without login",
           "Logged out",
           "None",
           "1. Open /, /delivery, restaurant detail",
           "Browse works; login prompted for protected actions"),
        tc("PUB-CHK-W01", R, "Checkout", "Auth required", "Worst", "Major", "P1",
           "Delivery checkout requires login for address",
           "Guest cart delivery",
           "Proceed checkout",
           "1. Checkout delivery",
           "Auth required for address; clear prompt"),
    ]

    R = "Cross-cutting"

    rows += [
        tc("X-CNF-W01", R, "UX", "Confirm dialogs", "Worst", "Major", "P0",
           "No native window.confirm for deletes/destructive actions",
           "Any role",
           "Trigger deletes across app",
           "1. Delete address, menu item, slot, coupon, etc.",
           "Only in-app ConfirmDialog/AlertDialog"),
        tc("X-SAAS-W01", R, "SaaS", "Feature gates", "Worst", "Critical", "P0",
           "All gated features show upgrade UI when off",
           "Plan without kds/pos/captain_app/delivery/kiosk",
           "Open each gated route",
           "1. Hit each gated owner/staff route",
           "Consistent locked/upgrade screens"),
        tc("X-SES-W01", R, "Security", "Session isolation", "Worst", "Critical", "P0",
           "Logging into another portal clears prior sessions",
           "Multiple role accounts",
           "Login owner then staff then admin",
           "1. Switch portals\n2. Check tokens/cache",
           "No cross-role data bleed; query cache cleared"),
        tc("X-SES-W02", R, "Security", "API authz", "Worst", "Critical", "P0",
           "Wrong-role token gets 401/403 on privileged APIs",
           "Tokens for each role",
           "Call owner API with staff/customer token",
           "1. Call privileged endpoints",
           "401/403; no sensitive leak in body"),
        tc("X-RT-B01", R, "Realtime", "Live updates", "Best", "Major", "P1",
           "New order appears on KDS without hard refresh",
           "Two browsers: customer + kitchen",
           "Place order",
           "1. Place order\n2. Watch KDS",
           "Appears within poll/WS interval"),
        tc("X-UI-W01", R, "UI", "404/Empty/Mobile", "Worst", "Minor", "P2",
           "Unknown route, empty lists, mobile layout",
           "None",
           "Bad URL; empty data; narrow viewport",
           "1. /unknown\n2. Empty modules\n3. Mobile width",
           "404 page; empty states; usable mobile UI"),
        tc("X-SITE-E01", R, "Site Access", "Gate", "Edge", "Major", "P1",
           "SiteAccessGate password wall if enabled",
           "SITE access env enabled",
           "Wrong then right password",
           "1. Open site\n2. Enter password",
           "Blocked until correct alphanumeric unlock"),
    ]

    return rows


def style_header(ws):
    fill = PatternFill("solid", fgColor="1F4E79")
    font = Font(color="FFFFFF", bold=True, size=11)
    thin = Border(
        left=Side(style="thin", color="D9D9D9"),
        right=Side(style="thin", color="D9D9D9"),
        top=Side(style="thin", color="D9D9D9"),
        bottom=Side(style="thin", color="D9D9D9"),
    )
    for col, name in enumerate(HEADERS, 1):
        cell = ws.cell(1, col, name)
        cell.fill = fill
        cell.font = font
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        cell.border = thin
    ws.row_dimensions[1].height = 28
    ws.freeze_panes = "A2"
    ws.auto_filter.ref = f"A1:{get_column_letter(len(HEADERS))}1"


CASE_FILLS = {
    "Best": PatternFill("solid", fgColor="C6EFCE"),
    "Worst": PatternFill("solid", fgColor="FFC7CE"),
    "Edge": PatternFill("solid", fgColor="FFEB9C"),
}
SEV_FILLS = {
    "Critical": PatternFill("solid", fgColor="FF6B6B"),
    "Major": PatternFill("solid", fgColor="FFB347"),
    "Minor": PatternFill("solid", fgColor="A0C4FF"),
}


def write_rows(ws, rows: list[dict]):
    style_header(ws)
    thin = Border(
        left=Side(style="thin", color="D9D9D9"),
        right=Side(style="thin", color="D9D9D9"),
        top=Side(style="thin", color="D9D9D9"),
        bottom=Side(style="thin", color="D9D9D9"),
    )
    wrap = Alignment(vertical="top", wrap_text=True)
    for r_idx, row in enumerate(rows, 2):
        for c_idx, key in enumerate(HEADERS, 1):
            val = row.get(key, "")
            cell = ws.cell(r_idx, c_idx, val)
            cell.alignment = wrap
            cell.border = thin
            if key == "Case Type" and val in CASE_FILLS:
                cell.fill = CASE_FILLS[val]
            if key == "Severity" and val in SEV_FILLS:
                cell.fill = SEV_FILLS[val]
                if val == "Critical":
                    cell.font = Font(bold=True, color="FFFFFF")
        ws.row_dimensions[r_idx].height = 70

    widths = {
        "A": 16, "B": 18, "C": 16, "D": 16, "E": 10, "F": 10, "G": 8,
        "H": 42, "I": 28, "J": 28, "K": 36, "L": 36, "M": 22, "N": 12, "O": 12, "P": 22,
    }
    for col, w in widths.items():
        ws.column_dimensions[col].width = w

    # Status dropdown
    dv = DataValidation(
        type="list",
        formula1='"Not Run,Pass,Fail,Blocked,Skipped"',
        allow_blank=True,
    )
    ws.add_data_validation(dv)
    if rows:
        dv.add(f"N2:N{len(rows)+1}")


def summary_sheet(wb: Workbook, rows: list[dict]):
    ws = wb.create_sheet("00_Summary", 0)
    ws["A1"] = "ReserveBites — Module-wise / Role-wise QA Test Suite"
    ws["A1"].font = Font(bold=True, size=16, color="1F4E79")
    ws.merge_cells("A1:F1")

    ws["A3"] = "How to use"
    ws["A3"].font = Font(bold=True, size=12)
    ws["A4"] = (
        "1) Open role sheet or Master_All_Cases.\n"
        "2) Filter by Module / Case Type (Best=happy path, Worst=negative/failure, Edge=boundary).\n"
        "3) Execute Steps using Input / Test Data.\n"
        "4) Compare to Expected Output; fill Actual Output + Status (dropdown).\n"
        "5) Log Bug Ref for Failures.\n"
        "Best = green, Worst = red/pink, Edge = yellow. Critical severity = red."
    )
    ws["A4"].alignment = Alignment(wrap_text=True, vertical="top")
    ws.merge_cells("A4:F4")
    ws.row_dimensions[4].height = 90

    ws["A6"] = "Column legend"
    ws["A6"].font = Font(bold=True)
    legend = [
        ("TC ID", "Unique test case id"),
        ("Role", "Actor under test"),
        ("Module / Submodule", "Feature area"),
        ("Case Type", "Best | Worst | Edge"),
        ("Severity / Priority", "Critical/Major/Minor · P0/P1/P2"),
        ("Title", "What is being verified"),
        ("Preconditions", "Setup before test"),
        ("Input / Test Data", "Exact inputs"),
        ("Steps", "Numbered actions"),
        ("Expected Output", "Pass criteria"),
        ("Actual Output / Status / Bug Ref", "Tester fills during execution"),
    ]
    ws["A7"] = "Field"
    ws["B7"] = "Meaning"
    ws["A7"].font = Font(bold=True)
    ws["B7"].font = Font(bold=True)
    for i, (k, v) in enumerate(legend, 8):
        ws.cell(i, 1, k)
        ws.cell(i, 2, v)

    # Counts
    start = 8 + len(legend) + 2
    ws.cell(start, 1, "Coverage counts").font = Font(bold=True, size=12)
    ws.cell(start + 1, 1, "Total cases")
    ws.cell(start + 1, 2, len(rows))

    # By role
    ws.cell(start + 3, 1, "By Role").font = Font(bold=True)
    ws.cell(start + 4, 1, "Role")
    ws.cell(start + 4, 2, "Count")
    ws.cell(start + 4, 3, "Best")
    ws.cell(start + 4, 4, "Worst")
    ws.cell(start + 4, 5, "Edge")
    for c in range(1, 6):
        ws.cell(start + 4, c).font = Font(bold=True)

    roles = sorted({r["Role"] for r in rows})
    rrow = start + 5
    for role in roles:
        subset = [x for x in rows if x["Role"] == role]
        ws.cell(rrow, 1, role)
        ws.cell(rrow, 2, len(subset))
        ws.cell(rrow, 3, sum(1 for x in subset if x["Case Type"] == "Best"))
        ws.cell(rrow, 4, sum(1 for x in subset if x["Case Type"] == "Worst"))
        ws.cell(rrow, 5, sum(1 for x in subset if x["Case Type"] == "Edge"))
        rrow += 1

    # By module
    mstart = rrow + 2
    ws.cell(mstart, 1, "By Module (all roles)").font = Font(bold=True)
    ws.cell(mstart + 1, 1, "Module")
    ws.cell(mstart + 1, 2, "Count")
    ws.cell(mstart + 1, 1).font = Font(bold=True)
    ws.cell(mstart + 1, 2).font = Font(bold=True)
    modules = sorted({r["Module"] for r in rows})
    mrow = mstart + 2
    for mod in modules:
        ws.cell(mrow, 1, mod)
        ws.cell(mrow, 2, sum(1 for x in rows if x["Module"] == mod))
        mrow += 1

    # Severity
    sstart = mrow + 2
    ws.cell(sstart, 1, "By Severity").font = Font(bold=True)
    for i, sev in enumerate(["Critical", "Major", "Minor"], 1):
        ws.cell(sstart + i, 1, sev)
        ws.cell(sstart + i, 2, sum(1 for x in rows if x["Severity"] == sev))

    ws.column_dimensions["A"].width = 28
    ws.column_dimensions["B"].width = 55
    ws.column_dimensions["C"].width = 10
    ws.column_dimensions["D"].width = 10
    ws.column_dimensions["E"].width = 10
    ws.column_dimensions["F"].width = 40

    ws["A" + str(sstart + 6)] = "Suggested execution order"
    ws["A" + str(sstart + 6)].font = Font(bold=True)
    ws["A" + str(sstart + 7)] = (
        "P0 Critical Worst (security/gates) → P0 Critical Best (happy paths) → "
        "Major Best/Worst by module → Minor polish. "
        "Always test SaaS gates + confirm modals + reservation capacity + device capacity."
    )
    ws["A" + str(sstart + 7)].alignment = Alignment(wrap_text=True)
    ws.merge_cells(f"A{sstart+7}:F{sstart+7}")
    ws.row_dimensions[sstart + 7].height = 45


def safe_sheet_name(name: str) -> str:
    bad = set(r"[]:*?/\\")
    cleaned = "".join("_" if c in bad else c for c in name)[:31]
    return cleaned or "Sheet"


def main():
    rows = build_cases()
    out = Path(__file__).resolve().parent / "ReserveBites_QA_TestCases_Module_Role.xlsx"

    wb = Workbook()
    # remove default
    default = wb.active
    wb.remove(default)

    summary_sheet(wb, rows)

    # Master
    master = wb.create_sheet("01_Master_All_Cases")
    write_rows(master, rows)

    # Per role sheets
    role_order = [
        "Customer",
        "Restaurant Owner",
        "Restaurant Staff",
        "Delivery Agent",
        "Super Admin",
        "Area Admin",
        "POS",
        "Kiosk",
        "Public / Guest",
        "Cross-cutting",
    ]
    for i, role in enumerate(role_order, 2):
        subset = [r for r in rows if r["Role"] == role]
        if not subset:
            continue
        short = {
            "Customer": "Customer",
            "Restaurant Owner": "Owner",
            "Restaurant Staff": "Staff",
            "Delivery Agent": "DeliveryAgent",
            "Super Admin": "SuperAdmin",
            "Area Admin": "AreaAdmin",
            "POS": "POS",
            "Kiosk": "Kiosk",
            "Public / Guest": "PublicGuest",
            "Cross-cutting": "CrossCutting",
        }[role]
        ws = wb.create_sheet(safe_sheet_name(f"{i:02d}_{short}"))
        write_rows(ws, subset)

    # Module index sheet — pivot-like list
    idx = wb.create_sheet("99_Module_Index")
    idx["A1"] = "Module"
    idx["B1"] = "Role"
    idx["C1"] = "Submodule"
    idx["D1"] = "Best"
    idx["E1"] = "Worst"
    idx["F1"] = "Edge"
    idx["G1"] = "Total"
    for c in range(1, 8):
        idx.cell(1, c).font = Font(bold=True, color="FFFFFF")
        idx.cell(1, c).fill = PatternFill("solid", fgColor="1F4E79")

    keys = sorted({(r["Module"], r["Role"], r["Submodule"]) for r in rows})
    for i, (mod, role, sub) in enumerate(keys, 2):
        subset = [r for r in rows if r["Module"] == mod and r["Role"] == role and r["Submodule"] == sub]
        idx.cell(i, 1, mod)
        idx.cell(i, 2, role)
        idx.cell(i, 3, sub)
        idx.cell(i, 4, sum(1 for x in subset if x["Case Type"] == "Best"))
        idx.cell(i, 5, sum(1 for x in subset if x["Case Type"] == "Worst"))
        idx.cell(i, 6, sum(1 for x in subset if x["Case Type"] == "Edge"))
        idx.cell(i, 7, len(subset))
    for col, w in zip("ABCDEFG", [20, 20, 20, 8, 8, 8, 8]):
        idx.column_dimensions[col].width = w
    idx.auto_filter.ref = f"A1:G{len(keys)+1}"
    idx.freeze_panes = "A2"

    wb.save(out)
    print(f"Wrote {len(rows)} cases → {out}")


if __name__ == "__main__":
    main()
