"""Role-tabbed detailed module/feature status Excel (one sheet per role)."""
from __future__ import annotations

from datetime import date
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

OUT = Path(__file__).resolve().parent / "ReserveBites_All_Roles_Modules_Features.xlsx"

HEADER_FILL = PatternFill("solid", fgColor="F05A28")
HEADER_FONT = Font(bold=True, color="FFFFFF", name="Calibri", size=11)
NORMAL = Font(name="Calibri", size=10)
THIN = Border(
    left=Side(style="thin", color="E2E8F0"),
    right=Side(style="thin", color="E2E8F0"),
    top=Side(style="thin", color="E2E8F0"),
    bottom=Side(style="thin", color="E2E8F0"),
)
STATUS_FILLS = {
    "Done": PatternFill("solid", fgColor="DCFCE7"),
    "Partial": PatternFill("solid", fgColor="FEF3C7"),
    "Planned / Not found": PatternFill("solid", fgColor="FEE2E2"),
    "N/A": PatternFill("solid", fgColor="F1F5F9"),
}
ROLE_FILLS = {
    "Customer": PatternFill("solid", fgColor="FFF7ED"),
    "Restaurant Owner": PatternFill("solid", fgColor="EFF6FF"),
    "Super Admin": PatternFill("solid", fgColor="F5F3FF"),
    "Area Admin": PatternFill("solid", fgColor="FAF5FF"),
    "Delivery Agent": PatternFill("solid", fgColor="ECFDF5"),
    "Waiter / Staff": PatternFill("solid", fgColor="FEFCE8"),
    "Kitchen / KDS": PatternFill("solid", fgColor="FEF3C7"),
    "POS Manager": PatternFill("solid", fgColor="E0E7FF"),
    "Manager (Staff)": PatternFill("solid", fgColor="FCE7F3"),
    "Kiosk": PatternFill("solid", fgColor="F0FDF4"),
    "Platform / Shared": PatternFill("solid", fgColor="F8FAFC"),
}

# Helper to append rows (route/api/notes accepted for source data but not written to Excel)
R = []


def add(role, module, sub, feature, page_type, route, api, status, does, notes=""):
    R.append([role, module, sub, feature, status, does])


# ===================== CUSTOMER =====================
add("Customer", "Auth", "Entry", "Open app / home (guest)", "Page", "/", "Public APIs", "Done", "Browse marketplace without login", "")
add("Customer", "Auth", "Login", "Login with email OTP – send OTP", "Modal step", "AuthModal on /", "POST /api/auth/customer/send-otp/", "Done", "Sends OTP to customer email", "No dedicated /login page")
add("Customer", "Auth", "Login", "Login with email OTP – verify OTP", "Modal step", "AuthModal on /", "POST /api/auth/customer/verify-otp/", "Done", "Verifies OTP and creates session JWT", "")
add("Customer", "Auth", "Register", "Sign up – name / email / phone", "Modal step", "AuthModal Sign Up", "POST /api/auth/customer/register/", "Done", "Creates customer then sends OTP", "Terms acceptance")
add("Customer", "Auth", "Register", "Sign up – OTP verify", "Modal step", "AuthModal", "POST /api/auth/customer/verify-otp/", "Done", "Completes registration login", "")
add("Customer", "Auth", "Social", "Continue with Google", "OAuth flow", "/auth/google/callback", "POST /api/auth/customer/google/", "Done", "Google OAuth PKCE login/signup", "")
add("Customer", "Auth", "Password", "Forgot password", "—", "—", "—", "N/A", "Not applicable – passwordless OTP", "")
add("Customer", "Auth", "Password", "Reset password", "—", "—", "—", "N/A", "Not applicable – passwordless OTP", "")
add("Customer", "Auth", "Session", "Logout", "Action", "Header / profile", "POST /api/auth/logout/", "Done", "Clears customer JWT session", "")
add("Customer", "Auth", "Legacy", "Old /login /signup /verify /otp redirects", "Redirect", "/login,/signup,/verify,/otp → /", "—", "Done", "Legacy URLs open home + modal era", "")

add("Customer", "Home", "Marketplace", "Home page", "Page", "/", "Restaurant listing APIs", "Done", "Hero, modes, offers, categories, nearby restaurants", "")
add("Customer", "Home", "Offers strip", "Top offers near you", "Section", "/#offers", "Offers APIs", "Done", "Carousel of live offers", "See all → /offers")
add("Customer", "Home", "Categories", "What's on your mind", "Section", "/", "Categories", "Done", "Cuisine / dish category chips", "")
add("Customer", "Home", "Nearby", "Nearby restaurants grid", "Section", "/", "Public restaurant list", "Done", "Restaurant cards with rating/offers", "")

add("Customer", "Search", "Search", "Search page", "Page", "/search", "Search APIs", "Done", "Search restaurants and dishes", "")
add("Customer", "Search", "Suggestions", "Search suggestions / recent", "Feature", "/search", "Suggestions API", "Done", "Autocomplete and recent searches", "")

add("Customer", "Discover", "Category", "Category listing page", "Page", "/category/:slug", "Category restaurants", "Done", "Browse by category slug", "")
add("Customer", "Discover", "Listing", "All restaurants listing", "Page", "/restaurants", "Public restaurants + filters", "Done", "Filterable restaurant directory", "")

add("Customer", "Mode – Delivery", "Hub", "Delivery mode hub", "Page", "/delivery", "Delivery restaurants/dishes", "Done", "Delivery marketplace with filters/carousels", "Cart mode switch guard")
add("Customer", "Mode – Takeaway", "Hub", "Takeaway mode hub", "Page", "/takeaway", "Takeaway listing", "Done", "Takeaway restaurant discovery", "")
add("Customer", "Mode – Dine-in", "Hub", "Dine-in mode hub", "Page", "/dine-in", "Dine-in listing", "Done", "Dine-in discovery", "")
add("Customer", "Mode – Dine-in", "Collection", "Dine-in collection page", "Page", "/dine-in/collections/:collectionId", "Collection API", "Done", "Curated dine-in collection", "")
add("Customer", "Mode – Drive-through", "Hub", "Drive-through mode hub", "Page", "/drive-through", "Drive-through listing", "Done", "Drive-through discovery", "")

add("Customer", "Offers", "Marketplace", "All offers page", "Page", "/offers", "Marketplace offers API", "Done", "Full offers list", "")

add("Customer", "Restaurant", "Detail", "Restaurant detail – overview", "Page", "/restaurant/:id", "Restaurant detail API", "Done", "Branch select, gallery, info, modes", "")
add("Customer", "Restaurant", "Detail – Delivery", "Restaurant detail delivery menu + cart", "Page / mode", "/restaurant/:id?mode=delivery", "Menu + cart APIs", "Done", "Order delivery from menu", "Customize sheet / variants")
add("Customer", "Restaurant", "Detail – Dine-in", "Restaurant detail dine-in browse menu", "Page / mode", "/restaurant/:id?mode=dine-in", "Menu API", "Done", "Browse-only menu + Book Table CTA", "Item click opens detail modal")
add("Customer", "Restaurant", "Detail – Takeaway", "Restaurant takeaway flow page", "Page", "/restaurant/:id/takeaway", "Takeaway order APIs", "Done", "Takeaway ordering", "")
add("Customer", "Restaurant", "Detail – Drive-through", "Restaurant drive-through flow page", "Page", "/restaurant/:id/drive-through", "Drive-through APIs", "Done", "Drive-through ordering + vehicle", "")
add("Customer", "Restaurant", "Offers", "Restaurant offers page", "Page", "/restaurant/:id/offers", "Restaurant offers", "Done", "Offers for one restaurant", "")
add("Customer", "Restaurant", "Reserve", "Table reservation wizard", "Page", "/restaurant/:id/reserve", "Reservation APIs", "Done", "Advance table booking", "")
add("Customer", "Restaurant", "Menu", "Menu categories / diet filters", "Feature", "On restaurant detail", "Menu APIs", "Done", "Category chips, veg/non-veg filter", "")
add("Customer", "Restaurant", "Menu", "Menu item customize sheet", "Modal", "On restaurant detail", "Cart add APIs", "Done", "Variants, add-ons, quantity, add to cart", "Dine-in = browse-only modal")
add("Customer", "Restaurant", "Favorite", "Save / unsave restaurant", "Action", "On cards/detail", "Favorites API", "Done", "Heart save to profile", "")

add("Customer", "Cart", "Cart", "Cart page", "Page", "/cart", "Cart APIs / guest cart", "Done", "View/edit cart lines, notes", "Guest cart supported")
add("Customer", "Cart", "Cart", "Update qty / remove / special instructions", "Feature", "/cart", "Cart PATCH", "Done", "Line item edits", "")
add("Customer", "Cart", "Switch restaurant", "Cart switch restaurant dialog", "Modal", "On add when conflict", "—", "Done", "Clear cart confirm when changing restaurant", "")

add("Customer", "Checkout", "Checkout", "Checkout page", "Page", "/checkout", "Checkout + address APIs", "Done", "Address, payment, place order", "")
add("Customer", "Checkout", "Payment", "Pay with Razorpay", "Feature", "/checkout", "POST /api/checkout/payments/*", "Done", "Online payment", "")
add("Customer", "Checkout", "Loyalty", "Redeem / earn loyalty at checkout", "Feature", "/checkout", "/api/loyalty/*", "Done", "Points apply if available", "")

add("Customer", "Orders", "Tracking", "Live delivery order tracking", "Page", "/order-tracking/:id", "Orders + tracking APIs", "Done", "Live status map/timeline", "")
add("Customer", "Orders", "Tracking", "Pickup tracking", "Page", "/pickup-tracking/:id", "Pickup tracking APIs", "Done", "Takeaway/pickup status", "")
add("Customer", "Orders", "Detail", "Order detail page", "Page", "/orders/:id", "GET order detail", "Done", "Full order, review, reorder, help", "Auth required")
add("Customer", "Orders", "History", "My Orders list (profile panel)", "Page / tab", "/profile?tab=orders", "GET /api/... my orders", "Done", "All/Active/Delivered/Cancelled filters", "/orders redirects here")
add("Customer", "Orders", "History", "Reorder", "Action", "Order card", "Reorder / cart APIs", "Done", "Re-add previous items to cart", "")
add("Customer", "Orders", "History", "Help / support from order", "Action / modal", "Order card", "Support ticket create", "Done", "Raise ticket for an order", "")
add("Customer", "Orders", "History", "Review order", "Action / modal", "Order card / detail", "Review APIs", "Done", "Rate restaurant after complete", "")
add("Customer", "Orders", "Cancel", "Customer cancel order", "Modal", "Tracking / detail", "Cancel order API", "Done", "Cancel when allowed", "")

add("Customer", "Reservations", "List", "My reservations (profile panel)", "Page / tab", "/profile?tab=reservations", "My reservations API", "Done", "Active/pending/past/cancelled tabs", "")
add("Customer", "Reservations", "Detail", "Reservation detail", "Page", "/reservations/:id", "Reservation detail API", "Done", "View booking, modify/cancel when allowed", "")
add("Customer", "Reservations", "Cancel", "Cancel reservation", "Action", "List/detail", "Cancel reservation API", "Done", "Notify restaurant", "")

add("Customer", "Walk-in", "Join", "Join waiting queue", "Page", "/walkin/:branchToken", "Walk-in join API", "Done", "Guest joins branch queue", "")
add("Customer", "Walk-in", "Status", "Walk-in status page", "Page", "/walkin/status/:token", "Walk-in status API", "Done", "Position, cancel, explore restaurant", "Browser notification helpers")

add("Customer", "Table order", "QR order", "Table QR ordering page", "Page", "/table/:token", "Table order APIs", "Done", "Order from table QR while dining", "")

add("Customer", "Profile", "Shell", "Profile hub (sidebar + panel)", "Page", "/profile", "/api/profile/", "Done", "Sidebar navigation for all account sections", "")
add("Customer", "Profile", "Overview", "Profile overview – photo / name / phone", "Tab", "/profile (tab=overview)", "GET/PATCH /api/profile/", "Done", "Edit profile, upload/remove photo", "")
add("Customer", "Profile", "Overview", "Loyalty / rewards card + history", "Section", "/profile", "/api/loyalty/*", "Done", "Tier, points, lifetime, history", "")
add("Customer", "Profile", "Overview", "Saved addresses", "Section", "/profile#saved-addresses", "/api/profile/addresses/", "Done", "CRUD delivery addresses", "")
add("Customer", "Profile", "Overview", "My vehicles", "Section", "/profile", "/api/profile/vehicles/", "Done", "Drive-through vehicles", "")
add("Customer", "Profile", "Support", "Support tickets list + chat", "Tab", "/profile?tab=support", "Customer support APIs", "Done", "Ticket list and reply sheet", "/support-tickets redirects")
add("Customer", "Profile", "Saved", "Saved restaurants", "Tab", "/profile?tab=saved", "Favorites list API", "Done", "Favourite restaurants grid", "/saved redirects")
add("Customer", "Profile", "Reviews", "My reviews", "Tab", "/profile?tab=reviews", "Orders with reviews", "Done", "Past ratings list", "/reviews redirects")
add("Customer", "Profile", "Preferences", "Onboarding preferences (city + cuisine)", "Tab", "/profile?tab=preferences", "PATCH /api/profile/", "Done", "Preferred city and cuisines", "/onboarding redirects")
add("Customer", "Profile", "Session", "Log out from profile", "Action", "/profile sidebar", "Logout", "Done", "Ends customer session", "")

add("Customer", "Content", "Help", "Help center", "Page", "/help", "—", "Done", "Static help content", "")
add("Customer", "Content", "About", "About page", "Page", "/about", "—", "Done", "About ReserveBites", "")
add("Customer", "Content", "Careers", "Careers page", "Page", "/careers", "—", "Partial", "Informational careers", "")
add("Customer", "Content", "Blog", "Blog page", "Page", "/blog", "—", "Partial", "Preview cards", "")
add("Customer", "Legal", "Privacy", "Privacy policy", "Page", "/privacy", "—", "Done", "Legal", "")
add("Customer", "Legal", "Terms", "Terms of service", "Page", "/terms", "—", "Done", "Legal", "")
add("Customer", "Legal", "Sitemap", "Sitemap", "Page", "/sitemap", "—", "Done", "Site map links", "")

# ===================== RESTAURANT OWNER =====================
add("Restaurant Owner", "Auth", "Landing", "Partner landing page", "Page", "/restaurant", "—", "Done", "Marketing: benefits, how it works, what you get", "")
add("Restaurant Owner", "Auth", "Login", "Owner login – send OTP", "Page", "/restaurant/login", "POST /api/auth/owner/send-otp/", "Done", "Email OTP for partners", "")
add("Restaurant Owner", "Auth", "Login", "Owner login – verify OTP", "Page step", "/restaurant/login", "POST /api/auth/login/restaurant/", "Done", "Logs into owner panel", "")
add("Restaurant Owner", "Auth", "Register", "Register – send/verify OTP", "Page flow", "/restaurant/register", "owner send-otp + verify-otp", "Done", "OTP before application form", "")
add("Restaurant Owner", "Auth", "Register", "Restaurant application form (multi-step)", "Page", "/restaurant/register", "POST /api/owner/register/ + drafts", "Done", "Docs, gallery, menu, hours, address", "Draft save/resume")
add("Restaurant Owner", "Auth", "Social", "Continue with Google", "—", "—", "—", "Planned / Not found", "Not available for owners", "")
add("Restaurant Owner", "Auth", "Password", "Forgot / reset password", "—", "—", "—", "N/A", "OTP-only auth", "")
add("Restaurant Owner", "Auth", "Application", "Application status page", "Page", "/restaurant/application", "Registration status APIs", "Done", "Pending / approved / rejected", "")
add("Restaurant Owner", "Auth", "Application", "Application view (token)", "Page", "/restaurant/application/view", "View token APIs", "Done", "Read-only application view", "")
add("Restaurant Owner", "Auth", "Session", "Owner logout", "Action", "Owner panel", "Logout", "Done", "Clears owner session", "")

add("Restaurant Owner", "Dashboard", "Home", "Owner dashboard", "Page", "/restaurant-panel", "Owner dashboard APIs", "Done", "KPIs, shortcuts, live ops summary", "")
add("Restaurant Owner", "Branches", "List", "Branches management", "Page", "/restaurant-panel/branches", "Branches APIs", "Done", "List restaurants/branches", "")
add("Restaurant Owner", "Branches", "Add", "Add branch", "Page", "/restaurant-panel/branches/add", "Create branch API", "Done", "Create new branch", "")
add("Restaurant Owner", "Branches", "Edit", "Edit branch", "Page", "/restaurant-panel/branches/:branchId/edit", "Update branch API", "Done", "Edit branch details", "")

add("Restaurant Owner", "Orders", "Live", "Live orders / KDS board", "Page", "/restaurant-panel/orders", "Live orders APIs + WS", "Done", "Accept, cook, ready, serve", "SaaS feature: kds")
add("Restaurant Owner", "Orders", "History", "All orders history", "Page", "/restaurant-panel/orders/all", "Orders history API", "Done", "Historical orders list", "")
add("Restaurant Owner", "POS", "POS app", "Point of sale screen", "Page", "/pos", "POS + bills APIs", "Done", "Counter billing, tables, payments", "SaaS feature: pos; PIN unlock")

add("Restaurant Owner", "Menu", "Management", "Menu management", "Page", "/restaurant-panel/menu", "Menu APIs", "Done", "Categories, items, availability", "")
add("Restaurant Owner", "Menu", "Add item", "Add menu item form", "Page", "/restaurant-panel/menu/add-item", "Create menu item", "Done", "Create dish with variants/addons", "")

add("Restaurant Owner", "Inventory", "Stock", "Inventory stock dashboard", "Page", "/restaurant-panel/inventory", "/api/inventory/*", "Done", "Stock levels, items, history tabs", "")
add("Restaurant Owner", "Inventory", "Purchasing", "Purchasing (requests/vendors/POs/received)", "Page", "/restaurant-panel/inventory/purchasing", "Purchasing APIs", "Done", "Vendors, POs, GRN variance", "")
add("Restaurant Owner", "Inventory", "Transfers", "Stock transfers", "Page", "/restaurant-panel/inventory/transfers", "Transfer APIs", "Done", "Branch-to-branch stock move", "")
add("Restaurant Owner", "Inventory", "Audits", "Stock audits", "Page", "/restaurant-panel/inventory/audits", "Audit APIs", "Done", "Physical count audits", "")

add("Restaurant Owner", "Tables", "Floor", "Table management", "Page", "/restaurant-panel/tables", "Tables APIs", "Done", "Floor plan / table status / QR", "")
add("Restaurant Owner", "Tables", "Add", "Add table", "Page", "/restaurant-panel/tables/add", "Create table", "Done", "Add table to branch", "")
add("Restaurant Owner", "Walk-in", "Queue", "Walk-in waiting queue", "Page", "/restaurant-panel/walkin", "Walk-in ops APIs", "Done", "Call / seat / manage queue", "")
add("Restaurant Owner", "Reservations", "Ops", "Reservations management", "Page", "/restaurant-panel/reservations", "Owner reservation APIs", "Done", "Confirm / reject / seat bookings", "")
add("Restaurant Owner", "Pickup", "Takeaway", "Pickup / takeaway orders", "Page", "/restaurant-panel/pickup", "Pickup order APIs", "Done", "Manage takeaway orders", "")
add("Restaurant Owner", "Drive-through", "Queue", "Drive-through queue", "Page", "/restaurant-panel/drive-through/queue", "DT queue APIs", "Done", "Live drive-through lane orders", "")
add("Restaurant Owner", "Drive-through", "Settings", "Drive-through settings", "Page", "/restaurant-panel/drive-through/settings", "DT settings APIs", "Done", "Configure drive-through", "")

add("Restaurant Owner", "Analytics", "Reports", "Analytics page", "Page", "/restaurant-panel/analytics", "Analytics APIs", "Done", "Sales / order insights", "")
add("Restaurant Owner", "Settlements", "Payouts", "Settlements page", "Page", "/restaurant-panel/settlements", "Settlement APIs", "Done", "Restaurant payouts", "")

add("Restaurant Owner", "Billing", "Overview", "SaaS billing overview", "Page", "/restaurant-panel/billing", "/api/saas/*", "Done", "Subscription status", "")
add("Restaurant Owner", "Billing", "Plans", "Plans", "Page", "/restaurant-panel/billing/plans", "Plans API", "Done", "Choose SaaS plan", "")
add("Restaurant Owner", "Billing", "Add-ons", "Branch add-ons", "Page", "/restaurant-panel/billing/addons", "Addons API", "Done", "Buy POS/KDS/kiosk addons", "")
add("Restaurant Owner", "Billing", "Devices", "Device usage", "Page", "/restaurant-panel/billing/devices", "Devices API", "Done", "Device allocation usage", "")
add("Restaurant Owner", "Billing", "Checkout", "Billing checkout", "Page", "/restaurant-panel/billing/checkout", "Razorpay SaaS", "Done", "Pay for subscription", "")
add("Restaurant Owner", "Billing", "History", "Billing history", "Page", "/restaurant-panel/billing/history", "Billing history API", "Done", "Past invoices/payments", "")

add("Restaurant Owner", "Account", "Account", "Owner account", "Page", "/restaurant-panel/account", "Account APIs", "Done", "Account + subscription details", "")
add("Restaurant Owner", "Reviews", "Moderation", "Customer reviews", "Page", "/restaurant-panel/reviews", "Owner reviews APIs", "Done", "View/reply to reviews", "")
add("Restaurant Owner", "Offers", "List", "Offers list", "Page", "/restaurant-panel/offers", "Offers APIs", "Done", "Manage restaurant offers", "")
add("Restaurant Owner", "Offers", "Create", "Create offer", "Page", "/restaurant-panel/offers/new", "Create offer", "Done", "New offer form", "")
add("Restaurant Owner", "Offers", "Edit", "Edit offer", "Page", "/restaurant-panel/offers/:id/edit", "Update offer", "Done", "Edit existing offer", "")
add("Restaurant Owner", "Deals", "List", "Deals list", "Page", "/restaurant-panel/deals", "Deals APIs", "Done", "Manage deals", "")
add("Restaurant Owner", "Deals", "Create", "Create deal", "Page", "/restaurant-panel/deals/new", "Create deal", "Done", "New deal form", "")
add("Restaurant Owner", "Deals", "Edit", "Edit deal", "Page", "/restaurant-panel/deals/:id/edit", "Update deal", "Done", "Edit deal", "")

add("Restaurant Owner", "Staff", "List", "Staff management", "Page", "/restaurant-panel/staff", "Staff APIs", "Done", "List staff, roles, login URLs", "")
add("Restaurant Owner", "Staff", "Add", "Add staff", "Page", "/restaurant-panel/staff/add", "Create staff", "Done", "Username/password, role preset, permissions", "")
add("Restaurant Owner", "Staff", "Edit", "Edit staff", "Page", "/restaurant-panel/staff/:staffId/edit", "Update staff", "Done", "Edit permissions / reset password / POS PIN", "")
add("Restaurant Owner", "Settings", "Settings", "Restaurant settings", "Page", "/restaurant-panel/settings", "Settings APIs", "Done", "Hours, notifications, kiosk QR, etc.", "")
add("Restaurant Owner", "Chatbot", "Assistant", "Owner chatbot / support tickets", "Feature", "Panel chatbot + admin tickets", "/api/chatbot/*", "Done", "Owner assistant help", "")
add("Restaurant Owner", "Legacy", "Partner routes", "Old /partner/* redirects", "Redirect", "/partner/* → /restaurant-panel/*", "—", "Done", "Backward compatible URLs", "")

# ===================== WAITER / STAFF (floor / captain) =====================
add("Waiter / Staff", "Auth", "Login", "Staff login (username + password)", "Page", "/restaurant-staff/:slug/:branch/login", "POST /api/auth/login/staff/", "Done", "Branch-scoped staff session", "")
add("Waiter / Staff", "Auth", "Login", "Invalid staff login link", "Page", "/restaurant-staff/invalid", "—", "Done", "Broken/missing branch link", "")
add("Waiter / Staff", "Auth", "Register", "Self registration", "—", "—", "—", "Planned / Not found", "Owner creates accounts only", "")
add("Waiter / Staff", "Auth", "Social", "Continue with Google", "—", "—", "—", "Planned / Not found", "", "")
add("Waiter / Staff", "Auth", "Password", "Forgot password (self)", "—", "—", "—", "Planned / Not found", "Owner can reset password", "")
add("Waiter / Staff", "Auth", "Session", "Staff logout", "Action", "Staff header", "Clear staff session", "Done", "Ends staff session", "")
add("Waiter / Staff", "Home", "Dashboard", "Staff home / dashboard", "Page", "/restaurant-staff", "Staff session", "Done", "Landing after login (permission-gated nav)", "")
add("Waiter / Staff", "Tables", "Floor", "Table management (floor / captain)", "Page", "/restaurant-staff/tables", "Tables APIs", "Done", "Seat guests, manage floor tables", "")
add("Waiter / Staff", "Orders", "Live", "Live orders (view / table orders)", "Page", "/restaurant-staff/live-orders", "Live orders APIs", "Done", "See table / floor order status", "")
add("Waiter / Staff", "Walk-in", "Queue", "Walk-in queue", "Page", "/restaurant-staff/walkin", "Walk-in APIs", "Done", "Manage waiting list", "")
add("Waiter / Staff", "Reservations", "Ops", "Reservations", "Page", "/restaurant-staff/reservations", "Reservation APIs", "Partial", "Handle bookings on floor", "")
add("Waiter / Staff", "Takeaway", "Orders", "Takeaway orders", "Page", "/restaurant-staff/takeaway", "Takeaway APIs", "Partial", "Pickup order handling", "")
add("Waiter / Staff", "Orders", "History", "Order history", "Page", "/restaurant-staff/orders", "Orders APIs", "Done", "Past / branch orders", "")
add("Waiter / Staff", "Menu", "Management", "Menu management", "Page", "/restaurant-staff/menu", "Menu APIs", "Planned / Not found", "Not in default waiter permissions", "")
add("Waiter / Staff", "KDS", "Board", "KDS kitchen board", "Page", "/restaurant-staff/live-orders", "Live orders + WS", "Planned / Not found", "Needs kds permission (kitchen role)", "")
add("Waiter / Staff", "POS", "Billing", "POS billing", "Page", "/pos", "POS APIs", "Planned / Not found", "Needs pos permission (POS Manager)", "")
add("Waiter / Staff", "Inventory", "Stock", "Inventory", "Page", "/restaurant-staff/inventory", "Inventory APIs", "Planned / Not found", "Needs inventory permission", "")
add("Waiter / Staff", "Realtime", "Updates", "Staff realtime / WS updates", "Feature", "Across staff pages", "/api/staff/realtime/*", "Done", "Live order updates", "")

# ===================== KITCHEN / KDS =====================
add("Kitchen / KDS", "Auth", "Login", "Staff login (username + password)", "Page", "/restaurant-staff/:slug/:branch/login", "POST /api/auth/login/staff/", "Done", "Branch-scoped kitchen session", "")
add("Kitchen / KDS", "Auth", "Login", "Invalid staff login link", "Page", "/restaurant-staff/invalid", "—", "Done", "Broken/missing branch link", "")
add("Kitchen / KDS", "Auth", "Register", "Self registration", "—", "—", "—", "Planned / Not found", "Owner creates accounts only", "")
add("Kitchen / KDS", "Auth", "Social", "Continue with Google", "—", "—", "—", "Planned / Not found", "", "")
add("Kitchen / KDS", "Auth", "Password", "Forgot password (self)", "—", "—", "—", "Planned / Not found", "Owner can reset password", "")
add("Kitchen / KDS", "Auth", "Session", "Staff logout", "Action", "Staff header", "Clear staff session", "Done", "Ends kitchen session", "")
add("Kitchen / KDS", "Home", "Dashboard", "Staff home", "Page", "/restaurant-staff", "Staff session", "Done", "Landing after login", "")
add("Kitchen / KDS", "KDS", "Live board", "KDS / Live kitchen orders board", "Page", "/restaurant-staff/live-orders", "Live orders + WS", "Done", "Kanban cooking board", "Needs kds permission + SaaS")
add("Kitchen / KDS", "KDS", "Actions", "Accept / start cooking / ready / serve", "Feature", "/restaurant-staff/live-orders", "Order status APIs", "Done", "Advance ticket through kitchen stages", "")
add("Kitchen / KDS", "KDS", "KOT", "KOT print / ticket routing", "Feature", "Live orders / POS", "Print / ticket flows", "Partial", "Ticket routing to kitchen stations", "")
add("Kitchen / KDS", "Menu", "Management", "Menu management", "Page", "/restaurant-staff/menu", "Menu APIs", "Done", "Mark items available / unavailable", "")
add("Kitchen / KDS", "Takeaway", "Kitchen view", "Takeaway / drive-through kitchen view", "Page", "/restaurant-staff/takeaway", "Takeaway APIs", "Done", "Kitchen view of pickup / DT tickets", "")
add("Kitchen / KDS", "Inventory", "Stock", "Inventory (kitchen stock)", "Page", "/restaurant-staff/inventory", "Inventory APIs", "Done", "Kitchen stock actions", "")
add("Kitchen / KDS", "Orders", "History", "Order history", "Page", "/restaurant-staff/orders", "Orders APIs", "Done", "Past kitchen / branch orders", "")
add("Kitchen / KDS", "Tables", "Floor", "Table management", "Page", "/restaurant-staff/tables", "Tables APIs", "Planned / Not found", "Not typical kitchen permission", "")
add("Kitchen / KDS", "Reservations", "Ops", "Reservations", "Page", "/restaurant-staff/reservations", "Reservation APIs", "Planned / Not found", "Not typical kitchen permission", "")
add("Kitchen / KDS", "Walk-in", "Queue", "Walk-in queue", "Page", "/restaurant-staff/walkin", "Walk-in APIs", "Planned / Not found", "Not typical kitchen permission", "")
add("Kitchen / KDS", "POS", "Billing", "POS billing", "Page", "/pos", "POS APIs", "Planned / Not found", "Not typical kitchen permission", "")
add("Kitchen / KDS", "Realtime", "Updates", "Staff realtime / WS updates", "Feature", "Across staff pages", "/api/staff/realtime/*", "Done", "Live ticket updates", "")

# ===================== POS MANAGER =====================
add("POS Manager", "Auth", "Login", "Staff login (username + password)", "Page", "/restaurant-staff/:slug/:branch/login", "POST /api/auth/login/staff/", "Done", "Branch-scoped POS staff session", "")
add("POS Manager", "Auth", "Login", "Invalid staff login link", "Page", "/restaurant-staff/invalid", "—", "Done", "Broken/missing branch link", "")
add("POS Manager", "Auth", "Register", "Self registration", "—", "—", "—", "Planned / Not found", "Owner creates accounts only", "")
add("POS Manager", "Auth", "Social", "Continue with Google", "—", "—", "—", "Planned / Not found", "", "")
add("POS Manager", "Auth", "Password", "Forgot password (self)", "—", "—", "—", "Planned / Not found", "Owner can reset password", "")
add("POS Manager", "Auth", "Session", "Staff logout", "Action", "Staff header / POS", "Clear staff session", "Done", "Ends session / releases POS", "")
add("POS Manager", "Auth", "POS PIN", "POS PIN unlock", "Modal / gate", "/pos", "/api/pos/pin/verify/", "Done", "Unlock POS after login", "")
add("POS Manager", "Home", "Dashboard", "Staff home", "Page", "/restaurant-staff", "Staff session", "Done", "Landing after login", "")
add("POS Manager", "POS", "App", "POS app open", "Page", "/pos", "POS APIs", "Done", "Open counter POS", "SaaS feature: pos")
add("POS Manager", "POS", "Billing", "POS billing / payments", "Feature", "/pos", "POS / bills / payments APIs", "Done", "Bill, pay, print", "")
add("POS Manager", "POS", "Tables", "POS table / dine-in bill", "Feature", "/pos", "Bills + tables APIs", "Done", "Dine-in table billing", "")
add("POS Manager", "POS", "KOT", "POS KOT to kitchen", "Feature", "/pos", "KOT / print flows", "Partial", "Send kitchen tickets from POS", "")
add("POS Manager", "Orders", "Live", "Live orders", "Page", "/restaurant-staff/live-orders", "Live orders APIs", "Done", "See live order board", "")
add("POS Manager", "Menu", "Management", "Menu management", "Page", "/restaurant-staff/menu", "Menu APIs", "Done", "Menu availability ops", "")
add("POS Manager", "Tables", "Floor", "Table management", "Page", "/restaurant-staff/tables", "Tables APIs", "Done", "Seat / manage tables", "")
add("POS Manager", "Takeaway", "Orders", "Takeaway orders", "Page", "/restaurant-staff/takeaway", "Takeaway APIs", "Done", "Pickup / DT order handling", "")
add("POS Manager", "Orders", "History", "Order history", "Page", "/restaurant-staff/orders", "Orders APIs", "Done", "Past / branch orders", "")
add("POS Manager", "Reservations", "Ops", "Reservations", "Page", "/restaurant-staff/reservations", "Reservation APIs", "Partial", "Handle bookings", "")
add("POS Manager", "Walk-in", "Queue", "Walk-in queue", "Page", "/restaurant-staff/walkin", "Walk-in APIs", "Partial", "Manage waiting list", "")
add("POS Manager", "KDS", "Board", "KDS board", "Page", "/restaurant-staff/live-orders", "Live orders + WS", "Partial", "May view kitchen board if permitted", "")
add("POS Manager", "Inventory", "Stock", "Inventory", "Page", "/restaurant-staff/inventory", "Inventory APIs", "Partial", "Stock actions if permitted", "")
add("POS Manager", "Realtime", "Updates", "Staff realtime / WS updates", "Feature", "Across staff / POS", "/api/staff/realtime/*", "Done", "Live order updates", "")

# ===================== MANAGER (STAFF) =====================
add("Manager (Staff)", "Auth", "Login", "Staff login (username + password)", "Page", "/restaurant-staff/:slug/:branch/login", "POST /api/auth/login/staff/", "Done", "Branch-scoped manager session", "")
add("Manager (Staff)", "Auth", "Login", "Invalid staff login link", "Page", "/restaurant-staff/invalid", "—", "Done", "Broken/missing branch link", "")
add("Manager (Staff)", "Auth", "Register", "Self registration", "—", "—", "—", "Planned / Not found", "Owner creates accounts only", "")
add("Manager (Staff)", "Auth", "Social", "Continue with Google", "—", "—", "—", "Planned / Not found", "", "")
add("Manager (Staff)", "Auth", "Password", "Forgot password (self)", "—", "—", "—", "Planned / Not found", "Owner can reset password", "")
add("Manager (Staff)", "Auth", "Session", "Staff logout", "Action", "Staff header", "Clear staff session", "Done", "Ends manager session", "")
add("Manager (Staff)", "Auth", "POS PIN", "POS PIN unlock", "Modal / gate", "/pos", "/api/pos/pin/verify/", "Done", "Unlock POS after login", "")
add("Manager (Staff)", "Home", "Dashboard", "Staff home", "Page", "/restaurant-staff", "Staff session", "Done", "Landing after login", "")
add("Manager (Staff)", "KDS", "Live orders", "Live orders / KDS", "Page", "/restaurant-staff/live-orders", "Live orders + WS", "Done", "Full kitchen / live ops board", "")
add("Manager (Staff)", "Menu", "Management", "Menu management", "Page", "/restaurant-staff/menu", "Menu APIs", "Done", "Menu availability ops", "")
add("Manager (Staff)", "Tables", "Floor", "Table management", "Page", "/restaurant-staff/tables", "Tables APIs", "Done", "Floor / table ops", "")
add("Manager (Staff)", "Walk-in", "Queue", "Walk-in queue", "Page", "/restaurant-staff/walkin", "Walk-in APIs", "Done", "Manage waiting list", "")
add("Manager (Staff)", "Reservations", "Ops", "Reservations", "Page", "/restaurant-staff/reservations", "Reservation APIs", "Done", "Handle all bookings", "")
add("Manager (Staff)", "Takeaway", "Orders", "Takeaway / drive-through", "Page", "/restaurant-staff/takeaway", "Takeaway APIs", "Done", "Pickup / DT handling", "")
add("Manager (Staff)", "Orders", "History", "Order history", "Page", "/restaurant-staff/orders", "Orders APIs", "Done", "Past / branch orders", "")
add("Manager (Staff)", "Inventory", "Stock", "Inventory", "Page", "/restaurant-staff/inventory", "Inventory APIs", "Done", "Full stock actions", "")
add("Manager (Staff)", "POS", "App", "POS app + PIN", "Page", "/pos", "POS / PIN APIs", "Done", "Counter billing with PIN unlock", "")
add("Manager (Staff)", "Permissions", "Guard", "Full module permissions", "System", "StaffModuleRouteGuard", "permissions JSON", "Done", "orders, menu, tables, reservations, takeaway, pos, kds, inventory", "")
add("Manager (Staff)", "Realtime", "Updates", "Staff realtime / WS updates", "Feature", "Across staff pages", "/api/staff/realtime/*", "Done", "Live order updates", "")

# ===================== KIOSK =====================
add("Kiosk", "Auth", "Setup", "Kiosk device setup / activate", "Page", "/kiosk/setup", "POST /api/kiosk/activate/", "Done", "Pair device with PIN/QR", "Not user login")
add("Kiosk", "Auth", "Session", "Kiosk logout with PIN confirm", "Modal", "/kiosk", "verify-pin", "Done", "Secure exit from kiosk mode", "")
add("Kiosk", "Auth", "Register / Google / Forgot", "User-style auth", "—", "—", "—", "N/A", "Device session only", "")
add("Kiosk", "Ordering", "Browse", "Kiosk menu browse", "Page", "/kiosk", "/api/kiosk/*", "Done", "Browse kiosk menu", "")
add("Kiosk", "Ordering", "Cart", "Kiosk cart", "Feature", "/kiosk", "/api/kiosk/*", "Done", "Build cart at kiosk", "")
add("Kiosk", "Ordering", "Place order", "Kiosk place order", "Feature", "/kiosk", "/api/kiosk/*", "Done", "Submit kiosk order", "")
add("Kiosk", "Payments", "Razorpay", "Kiosk payment (Razorpay)", "Feature", "/kiosk", "/api/kiosk/payments/*", "Done", "Pay at kiosk", "")

# ===================== DELIVERY AGENT =====================
add("Delivery Agent", "Auth", "Landing", "Delivery partner landing", "Page", "/delivery-agent", "—", "Done", "Marketing / CTA to join", "")
add("Delivery Agent", "Auth", "Login", "Login – send email OTP", "Page", "/delivery-agent/login", "POST /api/delivery-agent/send-otp/", "Done", "OTP to agent email", "")
add("Delivery Agent", "Auth", "Login", "Login – verify OTP", "Page step", "/delivery-agent/login", "POST /api/delivery-agent/verify-otp/", "Done", "Creates delivery session", "")
add("Delivery Agent", "Auth", "Login", "Legacy username/password login", "Orphan page", "DeliveryLogin.tsx (not primary route)", "POST /api/auth/login/delivery/", "Partial", "Exists but /delivery/login redirects to OTP portal", "")
add("Delivery Agent", "Auth", "Register", "Agent registration form", "Page", "/delivery-agent/register", "Register + OTP APIs", "Done", "Apply with documents", "")
add("Delivery Agent", "Auth", "Register", "Resubmit application", "Page", "/delivery-agent/application/edit", "Update application", "Done", "Fix rejected application", "Auth required")
add("Delivery Agent", "Auth", "Social", "Continue with Google", "—", "—", "—", "Planned / Not found", "", "")
add("Delivery Agent", "Auth", "Password", "Forgot / reset password", "—", "—", "—", "N/A", "OTP-only", "")
add("Delivery Agent", "Auth", "Session", "Logout", "Action", "Agent panel", "Logout", "Done", "Ends agent session", "")

add("Delivery Agent", "Onboarding", "Status", "Approval dashboard", "Page", "/delivery-agent/dashboard", "Agent me/status APIs", "Done", "Pending / rejected / approved status", "")
add("Delivery Agent", "Jobs", "Home", "Active deliveries home", "Page", "/delivery-agent/home", "/api/delivery/*", "Done", "Accept/decline/pick/deliver jobs", "")
add("Delivery Agent", "Jobs", "History", "Delivery history", "Page", "/delivery-agent/history", "History API", "Done", "Past deliveries", "")
add("Delivery Agent", "Earnings", "Summary", "Earnings page", "Page", "/delivery-agent/earnings", "Earnings/COD/payout APIs", "Done", "Today/week/history earnings", "")
add("Delivery Agent", "Profile", "Profile", "Agent profile", "Page", "/delivery-agent/profile", "Profile + online toggle APIs", "Done", "Profile and availability", "")
add("Delivery Agent", "Notifications", "In-app", "Notifications", "Feature", "Dashboard/home", "/api/notifications/", "Done", "Job/status alerts", "")

# ===================== SUPER ADMIN =====================
add("Super Admin", "Auth", "Login", "Admin login – send OTP", "Page", "/admin/login", "POST /api/auth/admin/send-otp/", "Done", "OTP to admin email", "")
add("Super Admin", "Auth", "Login", "Admin login – verify OTP", "Page step", "/admin/login", "POST /api/auth/login/admin/", "Done", "Opens /admin for super admin", "")
add("Super Admin", "Auth", "Register", "Public admin signup", "—", "—", "—", "Planned / Not found", "Created via seed / internal", "")
add("Super Admin", "Auth", "Social", "Continue with Google", "—", "—", "—", "Planned / Not found", "", "")
add("Super Admin", "Auth", "Password", "Forgot / reset password", "—", "—", "—", "N/A", "OTP-only", "")
add("Super Admin", "Auth", "Session", "Logout", "Action", "Admin panel", "Logout → /admin/login", "Done", "Ends admin session", "")

add("Super Admin", "Dashboard", "Home", "Super admin dashboard", "Page", "/admin", "Admin dashboard APIs", "Done", "Platform overview KPIs", "")
add("Super Admin", "Profile", "Profile", "Admin profile", "Page", "/admin/profile", "Admin profile APIs", "Done", "Admin account profile", "")
add("Super Admin", "Users", "Users", "Platform users management", "Page", "/admin/users", "Users APIs", "Done", "View/manage users", "")
add("Super Admin", "Access", "Area admins", "Area admin management", "Page", "/admin/area-admins", "Area admin APIs", "Done", "Create/manage area admins", "")
add("Super Admin", "Access", "Roles", "RBAC roles", "Page", "/admin/roles", "Roles APIs", "Done", "Define roles", "")
add("Super Admin", "Access", "Permissions", "RBAC permissions", "Page", "/admin/permissions", "Permissions APIs", "Done", "Permission matrix", "")
add("Super Admin", "Settings", "Platform", "Platform settings", "Page", "/admin/settings", "Settings APIs", "Done", "Global platform config", "")
add("Super Admin", "Devices", "Allocations", "Device allocations", "Page", "/admin/device-allocations", "Device APIs", "Done", "Allocate POS/KDS/kiosk devices", "")
add("Super Admin", "SaaS", "Billing config", "SaaS billing admin", "Page", "/admin/saas-billing", "SaaS admin APIs", "Done", "Plans/addons/offers hub", "")
add("Super Admin", "SaaS", "Plan form", "Create/edit SaaS plan", "Page", "/admin/saas-billing/plans/new|/edit", "Plan CRUD", "Done", "Configure plans", "")
add("Super Admin", "SaaS", "Addon form", "Create/edit SaaS addon", "Page", "/admin/saas-billing/addons/new|/edit", "Addon CRUD", "Done", "Configure addons", "")
add("Super Admin", "SaaS", "Offer form", "Create/edit SaaS offer", "Page", "/admin/saas-billing/offers/new|/edit", "Offer CRUD", "Done", "Configure SaaS offers", "")
add("Super Admin", "Loyalty", "Program", "Loyalty program config", "Page", "/admin/loyalty", "/api/admin/loyalty/*", "Done", "Tiers/rules for customer loyalty", "")
add("Super Admin", "Catalog", "Categories", "Food categories", "Page", "/admin/categories", "Categories APIs", "Done", "Manage categories", "")
add("Super Admin", "Catalog", "Tax", "GST / tax config", "Page", "/admin/tax", "Tax APIs", "Done", "Platform GST settings", "")
add("Super Admin", "Catalog", "Branch menus", "Branch menus oversight", "Page", "/admin/branch-menus", "Branch menu APIs", "Done", "Admin menu oversight", "")
add("Super Admin", "Catalog", "Restaurants catalog", "Catalog restaurants", "Page", "/admin/catalog/restaurants", "Catalog APIs", "Done", "Catalog restaurant records", "")
add("Super Admin", "Catalog", "Food items", "Catalog food items", "Page", "/admin/catalog/food-items", "Food items APIs", "Done", "Catalog dishes", "")

add("Super Admin", "Restaurants", "List", "Restaurants list", "Page", "/admin/restaurants", "Restaurants APIs", "Done", "All restaurants", "")
add("Super Admin", "Restaurants", "Pending", "Pending applications", "Page / tab", "/admin/restaurants/pending", "Pending APIs", "Done", "Approve/reject queue", "")
add("Super Admin", "Restaurants", "Incomplete", "Incomplete drafts", "Page / tab", "/admin/restaurants/incomplete", "Drafts APIs", "Done", "Incomplete registrations", "")
add("Super Admin", "Restaurants", "Incomplete detail", "Incomplete draft detail", "Page", "/admin/restaurants/incomplete/:draftId", "Draft detail", "Done", "Review draft fields", "")
add("Super Admin", "Restaurants", "Branches", "Branches across restaurants", "Page / tab", "/admin/restaurants/branches", "Branches APIs", "Done", "Branch directory", "")
add("Super Admin", "Restaurants", "Add", "Add restaurant", "Page", "/admin/restaurants/add", "Create restaurant", "Done", "Admin creates restaurant", "")
add("Super Admin", "Restaurants", "Detail", "Restaurant detail / approval", "Page", "/admin/restaurants/:restaurantId", "Detail/approve APIs", "Done", "Full restaurant admin view", "")

add("Super Admin", "Ops", "Orders", "Platform orders", "Page", "/admin/orders", "Admin orders APIs", "Done", "All platform orders", "")
add("Super Admin", "Ops", "Bookings", "Platform bookings", "Page", "/admin/bookings", "Admin bookings APIs", "Done", "Reservations overview", "")
add("Super Admin", "Ops", "Walk-in", "Walk-in queues overview", "Page", "/admin/walkin-queues", "Queue APIs", "Done", "Queues across restaurants", "")
add("Super Admin", "Ops", "Tables", "Platform tables", "Page", "/admin/tables", "Tables APIs", "Done", "Tables overview", "")
add("Super Admin", "Delivery", "Agents list", "Delivery agents", "Page", "/admin/agents", "Agents APIs", "Done", "List agents", "")
add("Super Admin", "Delivery", "Add agent", "Add delivery agent", "Page", "/admin/agents/add", "Create agent", "Done", "Create agent", "")
add("Super Admin", "Delivery", "Agent detail", "Delivery agent detail", "Page", "/admin/agents/:id", "Agent detail/approve", "Done", "Approve/reject/manage agent", "")
add("Super Admin", "Delivery", "Earnings", "Delivery earnings / payouts", "Page", "/admin/delivery-earnings", "Earnings admin APIs", "Done", "Partner payouts", "")
add("Super Admin", "Finance", "Settlements", "Restaurant settlements", "Page", "/admin/settlements", "Settlements APIs", "Done", "Restaurant settlement runs", "")
add("Super Admin", "Finance", "Financials", "Financial reports", "Page", "/admin/financials", "Financials APIs", "Done", "Platform financials", "Permission financials.view")
add("Super Admin", "Marketing", "Campaigns", "Marketing banners", "Page", "/admin/marketing", "Marketing APIs", "Done", "Banners/campaigns", "Permission marketing.manage")
add("Super Admin", "Marketing", "Add banner", "Add offer banner", "Page", "/admin/marketing/add", "Create banner", "Done", "Create banner", "")
add("Super Admin", "Marketing", "Coupons", "Coupons", "Page", "/admin/coupons", "Coupons APIs", "Done", "Platform coupons", "")
add("Super Admin", "Insights", "Analytics", "Platform analytics", "Page", "/admin/analytics", "Analytics APIs", "Done", "Platform charts/reports", "Permission analytics.view")
add("Super Admin", "Support", "Customer support", "Support inbox", "Page", "/admin/support", "Support APIs", "Done", "Customer tickets", "Permission support.manage")
add("Super Admin", "Support", "Owner chatbot tickets", "Owner chatbot tickets", "Page", "/admin/support-tickets", "Chatbot ticket APIs", "Done", "Owner assistant tickets", "")

# ===================== AREA ADMIN =====================
add("Area Admin", "Auth", "Login", "Admin login OTP (same page)", "Page", "/admin/login", "admin send-otp + login/admin", "Done", "Routes to area dashboard after login", "")
add("Area Admin", "Auth", "Register", "Public signup", "—", "—", "—", "Planned / Not found", "Created by super admin", "")
add("Area Admin", "Auth", "Social / Forgot", "Google / forgot password", "—", "—", "—", "N/A", "OTP-only; no Google", "")
add("Area Admin", "Dashboard", "Home", "Area admin dashboard", "Page", "/admin/area", "Area dashboard APIs", "Done", "Regional overview", "")
add("Area Admin", "Profile", "Profile", "Admin profile", "Page", "/admin/profile", "Profile APIs", "Done", "Shared admin profile", "")
add("Area Admin", "Users", "Users", "Users management", "Page", "/admin/users", "Users APIs", "Done", "Scoped/shared users list", "")
add("Area Admin", "Restaurants", "List / pending / incomplete / branches", "Restaurants ops", "Pages", "/admin/restaurants*", "Restaurants APIs", "Done", "Manage restaurants in area", "")
add("Area Admin", "Restaurants", "Detail", "Restaurant detail", "Page", "/admin/restaurants/:id", "Detail APIs", "Done", "Approve/review restaurant", "")
add("Area Admin", "Ops", "Orders / bookings / walk-in / tables", "Ops pages", "Pages", "/admin/orders,/bookings,/walkin-queues,/tables", "Ops APIs", "Done", "Regional ops oversight", "")
add("Area Admin", "Delivery", "Agents", "Agents list/detail/add", "Pages", "/admin/agents*", "Agents APIs", "Done", "Manage delivery agents", "")
add("Area Admin", "Marketing", "Marketing / coupons", "Marketing pages", "Pages", "/admin/marketing*, /admin/coupons", "Marketing APIs", "Partial", "Available if permission marketing.manage", "Nav may differ from super")
add("Area Admin", "Analytics", "Analytics", "Analytics page", "Page", "/admin/analytics", "Analytics APIs", "Partial", "If permission analytics.view", "")
add("Area Admin", "Support", "Support / chatbot tickets", "Support pages", "Pages", "/admin/support, /admin/support-tickets", "Support APIs", "Partial", "If permission support.manage", "")
add("Area Admin", "Finance", "Financials", "Financials", "Page", "/admin/financials", "Financials APIs", "Partial", "If permission financials.view; often hidden in nav", "")
add("Area Admin", "Restricted", "Super-only modules", "SaaS billing, loyalty, roles, permissions, settlements, delivery-earnings, device allocations, settings, catalogs", "Blocked / hidden", "Various /admin/*", "—", "Planned / Not found", "Super admin only – area admin typically cannot access", "Guarded by AdminRequireSuperAdmin")

# ===================== PLATFORM / SHARED =====================
add("Platform / Shared", "Payments", "Checkout", "Customer Razorpay checkout", "Feature", "/checkout", "/api/checkout/payments/*", "Done", "Pay for food orders", "")
add("Platform / Shared", "Payments", "Kiosk", "Kiosk Razorpay", "Feature", "/kiosk", "/api/kiosk/payments/*", "Done", "Pay at kiosk", "")
add("Platform / Shared", "Payments", "POS bills", "POS bill / split-bill payments", "Feature", "/pos", "/api/bills/*/payments/, split-bills", "Done", "Counter payments", "")
add("Platform / Shared", "Payments", "SaaS", "Subscription Razorpay", "Feature", "Owner billing checkout", "/api/saas/*, webhook", "Done", "Pay SaaS plan/addons", "")
add("Platform / Shared", "Notifications", "In-app", "Notification list / mark read", "Feature", "Multiple panels", "/api/notifications/", "Done", "Bell notifications", "")
add("Platform / Shared", "Notifications", "Walk-in browser", "Browser notifications for walk-in", "Feature", "/walkin/status/:token", "Client helpers", "Partial", "Permission helpers; not full FCM", "")
add("Platform / Shared", "Realtime", "WebSocket", "WS ticket for live ops", "System", "Staff/owner live pages", "/api/ws-ticket/", "Done", "Realtime updates", "")
add("Platform / Shared", "Media", "Proxy", "Media proxy", "System", "Images across app", "/api/media-proxy/", "Done", "Serve media safely", "")
add("Platform / Shared", "Geo", "Cities/areas", "Geo admin", "Feature", "Admin geo", "/api/admin/geo/*", "Done", "Area scoping", "")
add("Platform / Shared", "Access", "Seed RBAC", "Seeded roles/permissions", "System", "Backend seed", "seed_access_control", "Done", "Panel access foundation", "")
add("Platform / Shared", "Site gate", "Access gate", "SiteAccessMiddleware", "System", "Django + Nginx", "SITE_PIN, SITE_LOCK_ENABLED", "Done", "Server-side PIN gate with signed access cookie", "")
add("Platform / Shared", "Mode switch", "Cart guard", "Mode switch clear-cart confirm", "System", "Between mode hubs", "useModeSwitchGuard", "Done", "Prevents silent cart mode switch", "")
add("Platform / Shared", "Product suite", "POS", "POS capability", "Module", "/pos", "SaaS + staff permissions", "Done", "Counter POS", "")
add("Platform / Shared", "Product suite", "KDS", "Kitchen display", "Module", "Owner/staff live orders", "SaaS kds", "Done", "Kitchen tickets board", "")
add("Platform / Shared", "Product suite", "KOT", "Kitchen order tickets", "Feature", "POS / live orders", "Order accept/print flows", "Done", "Ticket routing to kitchen", "Tied to POS/KDS flows")
add("Platform / Shared", "Product suite", "Captain / tables", "Table / captain floor ops", "Module", "Staff/owner tables", "Tables APIs", "Done", "Floor seating ops", "No separate Captain mobile app routes")
add("Platform / Shared", "Product suite", "CRM-ish", "Users/agents/marketing/coupons", "Modules", "Admin", "Admin APIs", "Partial", "Admin tools exist; not full CRM product", "")
add("Platform / Shared", "Product suite", "Waiting queue", "Walk-in queue", "Module", "Customer + panels", "Walk-in APIs", "Done", "Queue join + ops", "")
add("Platform / Shared", "Product suite", "QR menu", "QR table menu / order", "Module", "/table/:token + settings", "Table APIs", "Done", "Contactless table ordering", "")
add("Platform / Shared", "Product suite", "Advance booking", "Reservations", "Module", "Customer + panels", "Reservation APIs", "Done", "Book table ahead", "")
add("Platform / Shared", "Product suite", "Digital promotion", "Offers / deals / banners", "Module", "Owner + admin marketing", "Offers/deals/marketing APIs", "Done", "Promotions across surfaces", "")
add("Platform / Shared", "Product suite", "Multi platform", "Delivery + takeaway + dine-in + DT", "Module", "Mode hubs + restaurant", "Mode APIs", "Done", "One restaurant, multiple modes", "")
add("Platform / Shared", "Product suite", "Staff management", "Owner staff CRUD", "Module", "/restaurant-panel/staff*", "Staff APIs", "Done", "Roles, permissions, login URLs", "")
add("Platform / Shared", "Product suite", "Feedback / review", "Reviews", "Module", "Customer + owner", "Review APIs", "Done", "Rate and reply", "")
add("Platform / Shared", "Product suite", "Customer service", "Support tickets", "Module", "Customer + admin", "Support APIs", "Done", "Ticket lifecycle", "")
add("Platform / Shared", "Product suite", "Captain app (standalone)", "Dedicated captain mobile app", "App", "—", "—", "Planned / Not found", "No dedicated captain routes found", "Staff tables cover floor ops")


# Per-role sheet columns (Role omitted — tab name is the role)
SHEET_HEADERS = [
    "Module",
    "Sub Module",
    "Feature / Page / Screen",
    "Status",
    "What it does",
]

SHEET_WIDTHS = {
    1: 18,
    2: 18,
    3: 42,
    4: 18,
    5: 44,
}

# Excel sheet title: max 31 chars, no \ / ? * [ ]
ROLE_SHEET_NAMES = {
    "Customer": "01_Customer",
    "Restaurant Owner": "02_Restaurant_Owner",
    "Super Admin": "03_Super_Admin",
    "Area Admin": "04_Area_Admin",
    "Delivery Agent": "05_Delivery_Agent",
    "Waiter / Staff": "06_Waiter_Staff",
    "Kitchen / KDS": "07_Kitchen_KDS",
    "POS Manager": "08_POS_Manager",
    "Manager (Staff)": "09_Manager_Staff",
    "Kiosk": "10_Kiosk",
    "Platform / Shared": "11_Platform_Shared",
}


def _style_sheet(ws, n_data_rows: int) -> None:
    for c in range(1, len(SHEET_HEADERS) + 1):
        cell = ws.cell(1, c)
        cell.fill = HEADER_FILL
        cell.font = HEADER_FONT
        cell.alignment = Alignment(wrap_text=True, vertical="center", horizontal="center")
        cell.border = THIN
    ws.row_dimensions[1].height = 32
    ws.freeze_panes = "A2"
    if n_data_rows:
        ws.auto_filter.ref = ws.dimensions

    for r in range(2, n_data_rows + 2):
        for c in range(1, len(SHEET_HEADERS) + 1):
            cell = ws.cell(r, c)
            cell.font = NORMAL
            cell.alignment = Alignment(wrap_text=True, vertical="top")
            cell.border = THIN
        # Status is column 4 on role sheets
        st = str(ws.cell(r, 4).value or "")
        if st in STATUS_FILLS:
            ws.cell(r, 4).fill = STATUS_FILLS[st]
            ws.cell(r, 4).alignment = Alignment(wrap_text=True, vertical="center", horizontal="center")

    for i, w in SHEET_WIDTHS.items():
        ws.column_dimensions[get_column_letter(i)].width = w

    if n_data_rows:
        dv = DataValidation(
            type="list",
            formula1='"Done,Partial,Planned / Not found,N/A"',
            allow_blank=True,
        )
        ws.add_data_validation(dv)
        dv.add(f"D2:D{n_data_rows + 1}")


def main():
    by_role: dict[str, list] = {}
    for row in R:
        role = row[0]
        by_role.setdefault(role, []).append(row[1:])  # drop Role column

    # Bottom-tab order from ROLE_SHEET_NAMES; any extras appended
    roles = [r for r in ROLE_SHEET_NAMES if r in by_role]
    roles += [r for r in by_role if r not in ROLE_SHEET_NAMES]

    wb = Workbook()
    default = wb.active

    for idx, role in enumerate(roles):
        title = ROLE_SHEET_NAMES.get(role, role.replace("/", "-")[:31])
        if idx == 0:
            ws = default
            ws.title = title
        else:
            ws = wb.create_sheet(title)

        ws.append(SHEET_HEADERS)
        for row in by_role[role]:
            ws.append(row)
        _style_sheet(ws, len(by_role[role]))

    OUT.parent.mkdir(parents=True, exist_ok=True)
    try:
        wb.save(OUT)
    except PermissionError:
        alt = OUT.with_name(OUT.stem + ".__new.xlsx")
        wb.save(alt)
        import shutil

        try:
            shutil.copyfile(alt, OUT)
            alt.unlink(missing_ok=True)
        except PermissionError:
            print(f"Target locked — left updated file at: {alt}")
            return

    print(f"Wrote {OUT}")
    print(f"Tabs: {wb.sheetnames}")
    print(f"Rows: {len(R)} features across {len(roles)} role sheets")


if __name__ == "__main__":
    main()
