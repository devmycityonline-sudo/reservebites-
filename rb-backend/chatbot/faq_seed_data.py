"""Seed FAQ corpus for the restaurant-owner chatbot.

Each entry: question, answer, category, keywords (comma-separated).
Categories must match ChatbotFAQ.Category.
"""

from __future__ import annotations

import re

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _as_steps(answer: str) -> str:
    """Rewrite multi-sentence answers as numbered steps for chat readability."""
    text = (answer or '').strip()
    if not text:
        return text
    # Already formatted as a list
    if re.search(r'(?m)^\s*(\d+[.)]|[-*•])\s+', text):
        return text
    if '\n' in text and any(line.strip().startswith(('1.', '1)', '-')) for line in text.splitlines()):
        return text

    sentences = re.split(r'(?<=[.!?])\s+(?=[A-Z0-9"\'])', text)
    sentences = [s.strip() for s in sentences if s.strip()]
    if len(sentences) <= 1:
        return text
    lines = []
    for i, sentence in enumerate(sentences, 1):
        cleaned = sentence.rstrip()
        if not cleaned.endswith(('.', '!', '?')):
            cleaned += '.'
        lines.append(f'{i}. {cleaned}')
    return '\n'.join(lines)


def _faq(category: str, answer: str, keywords: str, *questions: str) -> list[dict]:
    return [
        {
            'question': q,
            'answer': _as_steps(answer),
            'category': category,
            'keywords': keywords,
        }
        for q in questions
    ]


FAQ_SEED: list[dict] = []

# =============================================================================
# REGISTRATION / AUTH
# =============================================================================

FAQ_SEED += _faq(
    'registration',
    'Open the restaurant owner registration flow, enter your email, then verify the OTP sent to that inbox. '
    'After OTP verification you can complete restaurant details (name, cuisine, location via Ola Maps, service modes). '
    'In DEBUG environments the OTP may be a fixed code; in production it is emailed.',
    'register,otp,email,signup,owner registration',
    'How do I register as a restaurant owner?',
    'How does owner registration with OTP work?',
    'Where do I start restaurant signup?',
    'How do I create a new restaurant owner account?',
)

FAQ_SEED += _faq(
    'registration',
    'On owner login, choose email OTP (or Google if enabled). Enter your registered email, request an OTP, then submit the code. '
    'Successful login opens the restaurant-panel dashboard for your restaurant.',
    'login,otp,owner login,sign in',
    'How do I log in to the owner panel?',
    'How does OTP login work for restaurant owners?',
    'I cannot find password login — how do owners sign in?',
)

FAQ_SEED += _faq(
    'registration',
    'If Google auth is enabled on the platform, use Continue with Google on the owner login/register screen. '
    'Your Google account email must match (or be linked to) the owner account. Otherwise use email OTP.',
    'google,oauth,social login,google auth',
    'Can I sign in with Google as a restaurant owner?',
    'How does Google authentication work for owners?',
)

FAQ_SEED += _faq(
    'registration',
    'Request a new OTP from the login/register screen. Check spam/junk, confirm the email spelling, and wait a minute before retrying. '
    'In local DEBUG mode, check server logs or use the configured DEV_OTP_CODE.',
    'otp,resend,expired,email not received',
    'I did not receive the OTP email. What should I do?',
    'How do I resend an OTP?',
    'My OTP expired — how do I get a new one?',
)

FAQ_SEED += _faq(
    'registration',
    'After submitting registration you receive a view token so you can open a read-only application status page without logging in. '
    'Keep that link/token until an admin approves your restaurant. Once approved, use normal owner OTP/Google login for the restaurant-panel.',
    'application,view token,approval,pending,registration status',
    'How do I check my restaurant application status without logging in?',
    'What is the application view token after registration?',
)

# =============================================================================
# BRANCHES / LOCATION / HOURS / CLOSURE
# =============================================================================

FAQ_SEED += _faq(
    'general',
    'In the restaurant-panel open Branches (or Restaurants → Branches) and use Add Branch / Owner Branch Form. '
    'Fill name, address, city, pincode, operating hours, then pin the location with the Ola Maps location picker and set delivery radius in km. '
    'Saving creates the branch and provisions default device slots for that branch.',
    'branch,create branch,add branch,outlet,adding branch,new branch,second branch,'
    'branch form,cannot add branch,branch not saving,branch error,400 branch,validation branch',
    'How do I create a new branch?',
    'How do I add another outlet in the owner panel?',
    'Where is the Add Branch form?',
    'How do I open a second location?',
)

FAQ_SEED += _faq(
    'general',
    'On Owner Branch Form or Settings → branch location, use the map/search powered by Ola Maps. '
    'Search an address, drop a pin, or use current GPS. Latitude/longitude and a maps link are saved for delivery geofencing and walk-in proximity.',
    'ola maps,location,pin,latitude,longitude,geocode',
    'How do I set my branch location on the map?',
    'What is Ola Maps used for in the owner panel?',
    'How do I update branch latitude and longitude?',
)

FAQ_SEED += _faq(
    'delivery',
    'Delivery radius is set in kilometres on the restaurant Settings and/or Branch location picker (delivery_radius_km). '
    'Checkout uses Haversine distance from the branch pin to the customer address; orders outside the radius are blocked. '
    'Updating the restaurant delivery radius can sync to all branches.',
    'delivery radius,km,haversine,geofence,service area',
    'How do I set the delivery radius?',
    'What unit is delivery radius in?',
    'How does ReserveBites decide if an address is within delivery range?',
    'Why was a delivery order rejected for being too far?',
)

FAQ_SEED += _faq(
    'general',
    'Restaurant radius is set in metres (restaurant_radius_m) under restaurant Settings. '
    'It defines the walk-in / on-premise geofence around the restaurant pin (not the delivery radius in km). '
    'Walk-in QR flows check the guest GPS against this radius.',
    'restaurant radius,metres,meters,walk-in geofence,proximity',
    'What is restaurant radius in metres?',
    'How is restaurant radius different from delivery radius?',
    'Where do I configure walk-in geofence distance?',
)

FAQ_SEED += _faq(
    'general',
    'Edit the branch in Owner Branch Form and set flexible operating hours per weekday (open slots). '
    'At least one day must have an open slot. Hours control when customers can place orders and book for that branch.',
    'operating hours,open hours,schedule,timings',
    'How do I set branch operating hours?',
    'Where do I edit weekly opening times?',
    'Why must I set operating hours when creating a branch?',
)

FAQ_SEED += _faq(
    'general',
    'In restaurant Settings enable Temporarily closed and optionally set Temporarily closed until. '
    'While active, customer-facing ordering for that restaurant is paused until you turn it off or the until time passes.',
    'temporary closure,temporarily closed,pause orders,holiday',
    'How do I temporarily close my restaurant?',
    'Where is the temporarily closed toggle?',
    'How do I pause orders for a holiday?',
)

FAQ_SEED += _faq(
    'general',
    'In Settings → Service modes toggle Delivery, Dine-in, Takeaway, and Drive-through independently. '
    'Enabled modes appear on customer listings and accept those order types; disabled modes are hidden.',
    'service modes,delivery,dine-in,takeaway,drive-through',
    'How do I enable or disable service modes?',
    'Where do I turn on takeaway or drive-through?',
    'What are the four service modes in Settings?',
)

# =============================================================================
# DEVICE PROVISIONING
# =============================================================================

FAQ_SEED += _faq(
    'device_provisioning',
    'When you create a branch, ReserveBites provisions default device allocations (kiosk / POS / KDS quantities). '
    'Manage quantities from branch add-ons / Device usage and billing plans: plan-included units plus paid add-ons. '
    'Active POS/KDS sessions count against capacity; free forgotten sessions from Owner Device Usage.',
    'device provisioning,kiosk,pos,kds,allocation,capacity',
    'How does device provisioning work for a new branch?',
    'How do I allocate POS, KDS, and kiosk devices?',
    'What happens to devices when I create a branch?',
    'Where do I see device capacity for my branch?',
)

FAQ_SEED += _faq(
    'device_provisioning',
    'Open Owner Device Usage in the restaurant-panel, select the branch, and review active POS, KDS, and kiosk sessions. '
    'If a tablet was left logged in, release that session so another device can claim a slot within your entitled quantity.',
    'device usage,session,release session,capacity full',
    'How do I free a POS or KDS device session?',
    'Device capacity is full — how do I release a session?',
    'Where is Owner Device Usage?',
)

FAQ_SEED += _faq(
    'device_provisioning',
    'Buy extra POS/KDS/kiosk units as SaaS add-ons for the branch (Owner Branch Addons / Plans). '
    'Billable units are quantity above what your subscription plan includes. Checkout uses Razorpay for the add-on cycle.',
    'addon,device addon,extra pos,extra kds,kiosk qty',
    'How do I buy extra POS or KDS devices?',
    'What are device add-ons on my plan?',
)

FAQ_SEED += _faq(
    'device_provisioning',
    '1. Confirm your plan includes a kiosk slot (Plans & Billing → Active devices) or buy a kiosk add-on.\n'
    '2. Open Settings → Kiosks and create/manage the kiosk for this branch; set UPI VPA if collecting UPI.\n'
    '3. On the tablet open /kiosk/setup and claim/activate with PIN or QR (uses one free kiosk session).\n'
    '4. If claim fails, release an old session under Active devices, then claim again.\n'
    '5. Guests use the kiosk for self-order; tickets can appear on Live Orders / KDS when dine-in/kiosk mode is enabled.',
    'kiosk,self order,self-service,set kiosk,setup kiosk,activate kiosk,kiosk activate,'
    'how to set kiosk,set up kiosk,enable kiosk,claim kiosk,kiosk pin,kiosk qr',
    'How do I set up a customer kiosk?',
    'How are kiosk devices provisioned?',
    'how to set kiosk and activate it',
    'How do I set and activate a kiosk?',
    'Set up and activate kiosk step by step',
)

# =============================================================================
# PRICING / PLANS / ADDONS
# =============================================================================

FAQ_SEED += _faq(
    'pricing',
    'Plans & Billing is where you pick a SaaS subscription, buy device add-ons, manage active POS/KDS/kiosk sessions, and view invoices.\n'
    '\n'
    'There are typically 3 plans (catalog defaults; admin can change names/prices):\n'
    '• Starter — essentials for one busy outlet; about 1 POS + 1 KDS + 1 kiosk per branch; lower monthly order cap.\n'
    '• Growth — multi-device ops; about 2 POS + 2 KDS + 1 kiosk per branch; higher order cap (popular).\n'
    '• Pro — high-volume kitchens; about 4 POS + 4 KDS + 2 kiosks per branch; highest / unlimited orders.\n'
    '\n'
    'Billing cycle: Monthly or Annual (annual usually discounted). Prices are per branch.\n'
    'Plan unlocks: owner panel modules + included device slots. Need more devices? Branch add-ons.\n'
    '\n'
    '1. Open Plans & Billing → Overview (Plan, Add-ons, Devices, Invoices).\n'
    '2. Open Plans → toggle Monthly/Annual → compare Starter / Growth / Pro.\n'
    '3. Choose a plan → Razorpay checkout → activate.\n'
    '4. Optional: Branch add-ons for extra POS/KDS/kiosk; Active devices to release sessions.\n'
    '5. Billing history = SaaS invoices; Settlements sidebar = restaurant payouts.',
    'plans and billing,plans billing,explain plans,explain billing,explain plans and billing,'
    'choose plan,activate plan,how to choose plan,how to activate plan,choose and activate plan,'
    'select plan,activate subscription,owner plans,subscription plans,saas plan,'
    'plans & billing,billing plans,how plans work,how many plans,starter growth pro,'
    'plan services,what plan includes,included devices per plan',
    'Explain Plans and Billing',
    'pls explain plans and billing',
    'Plans and Billing — how does it work?',
    'How do I choose and activate a plan?',
    'How do I choose a plan and activate billing?',
    'Explain how to choose and activate a subscription plan',
    'How many plans are there and what do they include?',
)

FAQ_SEED += _faq(
    'pricing',
    '1. Open Restaurant Panel → Plans & Billing.\n'
    '2. Compare monthly vs annual plans and per-branch / outlet pricing if shown.\n'
    '3. Check included POS, KDS, and kiosk device units on each plan card.\n'
    '4. Select a plan and finish Razorpay payment to activate.\n'
    '5. Confirm activation under Billing Overview / subscription status.',
    'plans,pricing,subscription,saas,per branch,choose saas plan,select subscription',
    'Where do I see subscription plans and pricing?',
    'How do I choose a SaaS plan?',
    'Are plans billed per branch?',
    'How do I upgrade my subscription plan?',
)

FAQ_SEED += _faq(
    'pricing',
    'From Owner Branch Addons or Billing overview, enable modules such as extra POS/KDS devices. '
    'Add-ons are charged on top of the base plan each billing cycle via Razorpay payment links or checkout.',
    'addons,modules,extra features,billing addons',
    'How do add-ons work?',
    'Where do I manage branch add-ons?',
    'How are add-ons billed with my plan?',
)

FAQ_SEED += _faq(
    'pricing',
    'New restaurants may receive a trial period shown by the Trial Banner in the owner panel. '
    'During trial you can configure branches and devices; after trial ends, activate a paid plan via Owner Billing Checkout to keep ordering live.',
    'trial,trial banner,free trial,activate',
    'What is the free trial?',
    'What happens when my trial ends?',
    'How do I activate billing after the trial?',
)

# =============================================================================
# BILLING / GST / RAZORPAY
# =============================================================================

FAQ_SEED += _faq(
    'billing',
    'SaaS subscription and add-on payments are processed through Razorpay from Owner Billing Checkout / Plans. '
    'After payment, subscription status updates in Billing Overview and Settlements. Failed payments may require retry or card re-verify.',
    'razorpay,payment,checkout,subscription payment',
    'How do I pay for my subscription?',
    'Does ReserveBites use Razorpay for SaaS billing?',
    'Where is Billing Checkout in the owner panel?',
    'My subscription payment failed — what next?',
)

FAQ_SEED += _faq(
    'billing',
    'Open Owner Billing History / Billing Overview to see invoices, cycles, and payment status for your restaurant subscription and add-ons. '
    'For choosing or activating a plan, open Plans & Billing instead — history is invoices only.',
    'invoice,billing history,billing overview,past invoices,invoice list,payment status history',
    'Where can I see my billing history?',
    'How do I download or view past invoices?',
)

FAQ_SEED += _faq(
    'billing',
    'Branch billing settings include GST percent and POS service charge percent (pos_service_charge_percent). '
    'On POS and dine-in bills, service charge is applied to the subtotal, then GST is calculated on subtotal + service charge (and related taxable amounts). '
    'Configure these under branch Settings / bill settings in the restaurant-panel.',
    'gst,service charge,tax,pos billing,bill settings',
    'How do GST and service charge work on bills?',
    'Where do I set GST percent for my branch?',
    'How is POS service charge calculated?',
    'Does GST apply on top of service charge?',
)

FAQ_SEED += _faq(
    'billing',
    'Owner Settlements shows payout/settlement summaries for your restaurant. Keep payout bank details updated under restaurant Settings → Payout details so settlements can be processed.',
    'settlements,payout,bank details',
    'Where do I see settlements and payouts?',
    'How do I update payout bank details?',
)

# =============================================================================
# POS
# =============================================================================

FAQ_SEED += _faq(
    'pos',
    'Open the POS app for your branch (uses a device session against your POS entitlement). '
    'Select a table or walk-up order, add menu items, apply discounts if allowed, then send to kitchen / bill / pay. '
    'Features include hold/recall, table transfer, takeaway, drive-through queue, and Z-report/shift close depending on staff permissions.',
    'pos,point of sale,cashier,start pos',
    'How do I use the POS?',
    'How do I open the Point of Sale for my branch?',
    'What can staff do in the POS?',
)

FAQ_SEED += _faq(
    'pos',
    'On an open POS check, use the discount controls to apply a percentage or fixed discount per order policy. '
    'Totals recalculate with service charge and GST. Only staff with POS discount permission should apply discounts.',
    'discount,pos discount,percentage off,promo at counter',
    'How do I apply a discount on the POS?',
    'Can cashiers give percentage discounts at the till?',
    'Where is the POS discount option?',
)

FAQ_SEED += _faq(
    'pos',
    'From an active table order in POS, choose Transfer table and pick the destination table. '
    'Open items and the bill move to the new table; the source table is freed. Use this when guests move seats.',
    'table transfer,move table,change table,transfer order',
    'How do I transfer an order to another table?',
    'How does POS table transfer work?',
    'Guests moved tables — how do I move their order?',
)

FAQ_SEED += _faq(
    'pos',
    'Use Hold on a POS order to park it without completing payment. Held orders free the active workflow and (for inventory) typically do not finalize stock deduction until recalled. '
    'Open Held orders and Recall to restore the table, items, and continue service.',
    'hold,recall,held order,park order',
    'How do I hold a POS order?',
    'How do I recall a held order?',
    'What is hold and recall on the POS?',
    'Why did a held order not deduct inventory?',
)

FAQ_SEED += _faq(
    'pos',
    'At shift end, run the Z-report / shift close from POS reports. It summarizes sales, payments, and voids for the shift so you can cash up. '
    'X-style interim reports may be available without closing the shift depending on your POS build.',
    'z-report,z report,shift,shift close,cash up',
    'How do I run a Z-report?',
    'How do I close a POS shift?',
    'Where is the shift / Z-report in POS?',
)

FAQ_SEED += _faq(
    'pos',
    'Enable Drive-through service mode in Settings, configure Owner Drive Through Settings (lanes, ETA hints, fees), then use POS / Drive-through queue to take and fulfill lane orders. '
    'Orders appear on Owner Drive Through Queue for staff.',
    'drive-through,drive through,lane,dt queue',
    'How do I take drive-through orders on POS?',
    'Where are drive-through settings?',
    'How does the drive-through queue work?',
)

FAQ_SEED += _faq(
    'pos',
    'Create a takeaway/pickup order from POS or accept customer takeaway orders when Takeaway mode is on. '
    'Track them under Owner Pickup / live orders until marked ready and collected.',
    'takeaway,pickup,pos takeaway',
    'How do I create a takeaway order on POS?',
    'Where do I manage pickup / takeaway orders?',
)

FAQ_SEED += _faq(
    'pos',
    'POS supports split bills and amendments where enabled: split check amounts across guests, then settle each portion. '
    'Service charge and GST are recalculated per the branch bill settings.',
    'split bill,split check,amendment',
    'How do I split a bill on POS?',
    'Can I amend a POS order after sending to kitchen?',
)

# =============================================================================
# KDS
# =============================================================================

FAQ_SEED += _faq(
    'kds',
    '1. KDS (Kitchen Display System) is the kitchen screen that shows live order tickets for your branch.\n'
    '2. Claim a KDS device session on a kitchen tablet (uses one KDS slot from your plan/add-ons).\n'
    '3. When staff send a KOT from POS / Live Orders / kiosk, tickets appear on KDS by station and status '
    '(new → preparing → ready).\n'
    '4. Cooks tap a ticket to move it through statuses; front-of-house and customer tracking update from that progress.\n'
    '5. Use station filters if you run multiple kitchen stations; release old KDS sessions under Active devices if the screen will not claim.',
    'kds,kitchen display,stations,ticket status,explain kds,how kds works,how does kds work,'
    'kds overview,tell how kds,kds flow,kitchen screen how',
    'How do I use the KDS?',
    'Explain how KDS works',
    'How does the Kitchen Display System work?',
    'How do kitchen stations and ticket statuses work?',
    'How do cooks mark an order ready on KDS?',
    'Where do I open the Kitchen Display System?',
)

FAQ_SEED += _faq(
    'kds',
    'KDS capacity follows device provisioning: plan-included KDS units plus add-ons. '
    'If you cannot log another kitchen screen in, release an old session in Owner Device Usage or buy another KDS add-on.',
    'kds capacity,kitchen screen,device limit',
    'Why can I not open another KDS screen?',
    'How many KDS devices can my branch run?',
)

FAQ_SEED += _faq(
    'kds',
    'Enable kitchen delay alerts under Settings → Notification preferences so owners get notified when tickets sit too long on KDS.',
    'kitchen delay,alerts,notifications,kds alert',
    'How do I get kitchen delay alerts?',
    'Where do I enable KDS delay notifications?',
)

# =============================================================================
# INVENTORY
# =============================================================================

FAQ_SEED += _faq(
    'inventory',
    'In restaurant-panel → Inventory open Inventory Dashboard, then Inventory Items / Ingredients. '
    'Stock levels are tracked per branch via BranchStock. Use Stock page for on-hand quantities and low-stock visibility.',
    'inventory,branchstock,stock,ingredients,warehouse',
    'How does inventory work in ReserveBites?',
    'What is BranchStock?',
    'Where do I see stock levels per branch?',
    'How do I open the inventory dashboard?',
)

FAQ_SEED += _faq(
    'inventory',
    'Use Stock Transfers between warehouses/branches: create a transfer, ship quantities from source BranchStock, and receive at the destination. '
    'Cancelling/recalling a transfer returns stock to the source. History appears under Transaction History.',
    'stock transfer,warehouse,transfer stock,inter-branch',
    'How do I transfer stock between branches?',
    'How do warehouse stock transfers work?',
    'What happens if I cancel a stock transfer?',
)

FAQ_SEED += _faq(
    'inventory',
    'On the Stock page, items at or below reorder/low-stock thresholds are highlighted. '
    'Create a purchase request / PO from Purchasing or Purchase Requests to replenish, then receive against the PO.',
    'low stock,reorder,purchase order,po,purchasing',
    'How do I handle low stock alerts?',
    'How do purchase orders work with inventory?',
    'Where do I create a purchase request?',
)

FAQ_SEED += _faq(
    'inventory',
    'Vendors are managed under Inventory → Vendors. Link them to purchase orders. '
    'Stock audits (Stock Audits page) let you count and adjust BranchStock with a variance report (PO Variance Report).',
    'vendors,stock audit,variance,cycle count',
    'How do I manage vendors?',
    'How do stock audits work?',
    'Where is the PO variance report?',
)

FAQ_SEED += _faq(
    'inventory',
    'POS and online orders can deduct inventory when tickets are confirmed/recalled (not while held). '
    'Use Transaction History to audit deductions and adjustments per inventory item.',
    'deduction,pos inventory,transaction history',
    'When does POS deduct inventory?',
    'Where do I see inventory transaction history?',
)

# =============================================================================
# RESERVATIONS
# =============================================================================

FAQ_SEED += _faq(
    'reservation',
    'Enable Dine-in service mode, configure tables (Owner Tables / Add Table), and manage bookings under Owner Reservations. '
    'Capacity comes from table seats and availability; set closures or block times when you cannot accept bookings.',
    'reservation,booking,dine-in,tables,capacity',
    'How do reservations work?',
    'Where do I manage table bookings?',
    'How is reservation capacity determined?',
    'How do I add tables for reservations?',
)

FAQ_SEED += _faq(
    'reservation',
    'From Owner Reservations you can confirm, seat, complete, or cancel bookings (sources include online, walk-in, phone, staff). '
    'Turn on reservation reminders in Settings → Notification preferences.',
    'reservation status,confirm booking,reminder',
    'How do I confirm or cancel a reservation?',
    'How do I enable reservation reminder notifications?',
)

FAQ_SEED += _faq(
    'reservation',
    'Use temporary restaurant closure or adjust operating hours / reservation closures so online booking slots are unavailable for that period.',
    'closure,block bookings,no reservations',
    'How do I close reservations for a day?',
    'How do I stop online bookings temporarily?',
)

# =============================================================================
# DELIVERY / AGENTS / ZONES
# =============================================================================

FAQ_SEED += _faq(
    'delivery',
    'Turn on Delivery service mode, set the branch pin and delivery_radius_km. '
    'At checkout the platform computes Haversine distance from branch coordinates to the customer address; if outside the radius the order is not allowed.',
    'delivery zone,haversine,distance,checkout geofence',
    'How do delivery zones work?',
    'What is Haversine distance used for?',
    'Why must I set branch coordinates for delivery?',
)

FAQ_SEED += _faq(
    'delivery',
    'Delivery agents use the delivery panel/app with Delivery Agent role. '
    'Orders in your radius can be assigned to agents; earnings use distance-based helpers. Track live delivery orders from Owner Live Orders.',
    'delivery agent,courier,assign delivery,live orders',
    'How do delivery agents get orders?',
    'Where do I track live delivery orders?',
    'How do delivery agent earnings relate to distance?',
)

FAQ_SEED += _faq(
    'delivery',
    'Customer addresses outside delivery_radius_km fail the zone check. Increase the radius (km) on Settings/branch location, or ask the guest to choose a nearer address. '
    'Restaurant radius in metres does not expand delivery coverage.',
    'out of range,too far,expand radius',
    'A customer says they are out of delivery range. What do I change?',
    'Will increasing restaurant radius (m) help delivery coverage?',
)

# =============================================================================
# WALK-IN / TABLE QR
# =============================================================================

FAQ_SEED += _faq(
    'general',
    'Walk-in QR uses the restaurant pin plus restaurant_radius_m geofence. Guests scan the walk-in QR; the app checks GPS proximity (geofence_ready). '
    'Manage the walk-in queue from Owner Walk-In Queue. Ensure location and radius are set correctly in Settings.',
    'walk-in,walkin,qr,geofence,queue',
    'How does walk-in QR geofencing work?',
    'Where is the walk-in queue in the owner panel?',
    'Why does walk-in say geofence is not ready?',
    'Guests cannot join walk-in — what should I check?',
)

FAQ_SEED += _faq(
    'general',
    'Create tables under Owner Tables / Add Table; each table gets a QR token. '
    'Guests scan the table QR and can order from the table ordering page without a full customer login (guest/table session). '
    'Orders appear in live orders / POS for that table.',
    'table qr,qr order,order without login,dine-in qr',
    'How do table QR orders work?',
    'Can guests order from a table QR without logging in?',
    'How do I print or show a table QR code?',
    'Where do table QR orders appear for staff?',
)

FAQ_SEED += _faq(
    'general',
    'Owner Walk-In Queue lists guests who scanned walk-in QR and passed the metre geofence. '
    'Seat them to tables or convert to dine-in service as your floor flow requires.',
    'walk-in queue,seat guest,floor',
    'How do I seat a walk-in guest from the queue?',
    'What is Owner Walk-In Queue for?',
)

# =============================================================================
# MENU / MEDIA / OFFERS
# =============================================================================

FAQ_SEED += _faq(
    'general',
    'Open Owner Menu Management to manage categories and items. Use Owner Add Menu Item to set name, price, description, availability, and images. '
    'Items sync to POS, kiosk, table QR, and online menus for enabled service modes.',
    'menu,menu management,add item,categories',
    'How do I manage the menu?',
    'How do I add a new menu item?',
    'Where is Owner Menu Management?',
)

FAQ_SEED += _faq(
    'general',
    'In Settings use the logo Upload Dropzone (and gallery/media fields where available) to upload restaurant branding images. '
    'Menu item images are uploaded on the Add/Edit Menu Item form. Uploads are stored via the restaurant settings / media APIs.',
    'media,logo,upload,image,gallery',
    'How do I upload my restaurant logo?',
    'How do I add photos to menu items?',
    'Where do I manage restaurant media uploads?',
)

FAQ_SEED += _faq(
    'general',
    'Use Owner Offers / Owner Offer Form for coupon-style offers (codes, rules, validity). '
    'Use Owner Deals / Deal Form for listing badges (percentage or flat discount, optional max cap) shown on restaurant listings without requiring a coupon code. '
    'Deals can optionally link to an offer.',
    'offers,coupons,deals,promo,discount badge',
    'How do I create offers and coupons?',
    'What is the difference between Offers and Deals?',
    'How do I add a deal badge on my listing?',
    'Where do I manage coupons in the owner panel?',
)

# =============================================================================
# STAFF / ROLES
# =============================================================================

FAQ_SEED += _faq(
    'general',
    'Open Owner Staff Management → Add Staff (Owner Add Staff). Assign roles such as Restaurant Staff or Kitchen Staff and set branch access. '
    'Staff sign in with their credentials/OTP according to role and can use POS/KDS within device entitlements and permissions.',
    'staff,roles,add staff,permissions,kitchen staff',
    'How do I add staff members?',
    'What staff roles can I assign?',
    'Where is Owner Staff Management?',
    'How do kitchen staff get KDS access?',
)

FAQ_SEED += _faq(
    'general',
    'Edit a staff member from Owner Edit Staff to change role, branch, or active status. '
    'Deactivate staff you no longer want to access POS/KDS instead of sharing owner credentials.',
    'edit staff,deactivate staff,permissions',
    'How do I edit or deactivate a staff account?',
    'Should staff share the owner login?',
)

# =============================================================================
# LIVE ORDERS / ANALYTICS / GENERAL PANEL
# =============================================================================

FAQ_SEED += _faq(
    'general',
    'Owner Live Orders and Owner All Orders show incoming delivery, takeaway, dine-in, and drive-through tickets. '
    'Accept/reject or advance status as your workflow requires. Owner Analytics summarizes sales and performance.',
    'live orders,all orders,analytics,dashboard',
    'Where do I see live orders?',
    'How do I view all past orders?',
    'Where is owner analytics?',
)

FAQ_SEED += _faq(
    'general',
    'Owner Account holds your owner profile; Owner Dashboard is the home overview. '
    'Use the branch switcher in the panel header to switch context — most pages (menu, POS device usage, inventory stock) are branch-scoped.',
    'dashboard,account,branch switcher,owner panel',
    'How do I switch branches in the owner panel?',
    'What is the Owner Dashboard for?',
    'Where do I update my owner account profile?',
)

FAQ_SEED += _faq(
    'general',
    'Under Settings → Notification preferences toggle New order push, Kitchen delay alerts, Reservation reminders, and Daily summary email.',
    'notifications,push,email summary,preferences',
    'How do I configure owner notification preferences?',
    'How do I enable daily summary emails?',
)

FAQ_SEED += _faq(
    'general',
    'ReserveBites restaurant-panel is the owner console for branches, menu, staff, billing, inventory, reservations, offers, device usage, and settings. '
    'POS and KDS are separate device apps that consume provisioned slots. Customer apps use table QR, walk-in QR, delivery, and listings.',
    'reservebites,owner panel,restaurant-panel,overview,help',
    'What is the restaurant-panel?',
    'What can I manage as a restaurant owner in ReserveBites?',
    'What is the difference between owner panel and POS?',
)

FAQ_SEED += _faq(
    'general',
    'Use the in-panel chatbot for how-to questions about registration, pricing, POS, KDS, inventory, devices, billing, reservations, and delivery. '
    'If the bot cannot answer confidently, it escalates to a support ticket for ReserveBites admins.',
    'chatbot,support,help desk,escalate,ticket',
    'How does the owner support chatbot work?',
    'How do I escalate to human support?',
)

# =============================================================================
# EXTRA SINGLE-TOPIC ENTRIES (coverage depth)
# =============================================================================

FAQ_SEED += _faq(
    'registration',
    'During registration, pick your location with Ola Maps search, set cuisine and outlet count if prompted, and choose which service modes you will offer. '
    'Accurate lat/lng at registration helps later delivery and walk-in geofences.',
    'registration location,cuisine,outlets,ola',
    'What details are required during restaurant registration?',
    'Should I set my map pin during registration?',
)

FAQ_SEED += _faq(
    'pricing',
    'Plan prices may be monthly or annual Razorpay plans configured per SubscriptionPlan. '
    'Per-outlet pricing means each active branch can affect subscription cost — check Owner Plans for your current quote before adding branches.',
    'monthly,annual,per outlet,subscription plan',
    'Is billing monthly or annual?',
    'Does adding a branch increase my subscription cost?',
)

FAQ_SEED += _faq(
    'billing',
    'If Razorpay subscription charge fails, open Billing Overview, retry checkout, or complete any card re-verify (minimum order) prompted by the system. '
    'Contact support via chatbot escalation if status stays past_due after a successful bank charge.',
    'past due,failed charge,re-verify,razorpay retry',
    'My SaaS subscription is past due. What should I do?',
    'How do I re-verify my card for billing?',
)

FAQ_SEED += _faq(
    'pos',
    'After adding items, send a KOT to the kitchen so the order appears on KDS. Print or preview the guest receipt/bill from POS when settling. '
    'Bill totals include configured service charge and GST.',
    'kot,receipt,bill,print',
    'How do I send a KOT from POS?',
    'How do I print a bill or receipt?',
)

FAQ_SEED += _faq(
    'kds',
    'Each ticket on KDS shows the order channel (dine-in table, takeaway, delivery, drive-through) and item modifiers. '
    'Advance status in order; do not mark ready until food can be handed off.',
    'kds ticket,modifiers,channels,ready',
    'What information appears on a KDS ticket?',
    'When should I mark a KDS ticket ready?',
)

FAQ_SEED += _faq(
    'inventory',
    'Warehouse / central stock is modeled via inventory items and BranchStock rows. '
    'Prefer stock transfers over manual adjustments when moving goods between outlets so Transaction History stays accurate.',
    'warehouse,central stock,adjustments',
    'How should I move stock from a central warehouse to a branch?',
    'Should I manually adjust BranchStock instead of transferring?',
)

FAQ_SEED += _faq(
    'reservation',
    'Online guests book against available tables and operating hours when Dine-in is enabled. '
    'If no tables are configured in Owner Tables, capacity is effectively zero and bookings will fail.',
    'online booking,no tables,capacity zero',
    'Why are customers unable to book a table online?',
    'Do I need tables configured before online reservations work?',
)

FAQ_SEED += _faq(
    'delivery',
    'Keep branch delivery_radius_km realistic for your kitchen and agent coverage. '
    'Very large radii increase Haversine-accepted checkouts but may hurt delivery times and agent earnings fairness.',
    'radius best practice,coverage,agents',
    'How large should I set delivery radius?',
    'Can a huge delivery radius cause problems?',
)

FAQ_SEED += _faq(
    'device_provisioning',
    'Minimum device quantities may apply (for example kiosk minimums on some plans). '
    'You generally cannot reduce below active sessions or plan minimums until sessions are released and entitlements allow.',
    'minimum quantity,reduce devices,entitlement',
    'Why can I not reduce my POS or KDS quantity?',
    'Is there a minimum device quantity per branch?',
)

FAQ_SEED += _faq(
    'general',
    'Reviews appear under Owner Reviews. Respond according to your brand guidelines; ratings can affect listing ranking. '
    'Keep menu, hours, and photos updated so guests have accurate expectations.',
    'reviews,ratings,reputation',
    'Where do I see customer reviews?',
    'How do reviews affect my restaurant listing?',
)

FAQ_SEED += _faq(
    'general',
    'Drive-through settings include lane messaging, prep time hints, and fee fields used when computing drive-through totals (lane fee, tax, platform fee). '
    'Save settings before going live with Drive-through mode.',
    'drive through settings,lane fee,prep time',
    'What can I configure in Owner Drive Through Settings?',
    'Are there extra fees on drive-through orders?',
)

FAQ_SEED += _faq(
    'pos',
    'Takeaway from POS creates a pickup order linked to the branch. Mark ready when packed; guests track pickup status on the customer pickup tracking page.',
    'pos takeaway ready,pickup tracking',
    'How do I mark a POS takeaway order ready for pickup?',
    'How do customers track takeaway pickup?',
)

FAQ_SEED += _faq(
    'billing',
    'GST on customer bills is separate from SaaS subscription GST on Razorpay invoices. '
    'Configure restaurant/branch GST for food bills in bill settings; SaaS tax appears on subscription invoices from the platform.',
    'gst saas vs pos,tax invoice',
    'Is menu GST the same as SaaS invoice tax?',
    'Where do I configure GST for customer bills vs subscription?',
)

FAQ_SEED += _faq(
    'inventory',
    'Recipe/ingredient links (Ingredients page) connect menu items to inventory so sales can deduct components. '
    'Keep units consistent (kg, g, pieces) when defining ingredients and BranchStock.',
    'ingredients,recipe,units,bom',
    'How do ingredients link to menu items?',
    'Why do inventory units matter?',
)

FAQ_SEED += _faq(
    'registration',
    'Only approved restaurants get full owner-panel ordering. Until approval, use the application view-token page for status. '
    'After approval, log in with OTP/Google and complete Settings (location, radii, service modes, logo) before going live.',
    'approval,go live,post registration',
    'What should I do after my restaurant is approved?',
    'Can I accept orders before admin approval?',
)

FAQ_SEED += _faq(
    'general',
    'Number of outlets / branches should match what you operate. Each branch has its own pin, hours, delivery radius, tables, device slots, and BranchStock. '
    'Use Owner Restaurants Management if you manage multiple restaurant entities under one owner.',
    'multi branch,outlets,restaurants management',
    'How do multi-branch restaurants work?',
    'Where do I manage multiple restaurants as one owner?',
)

# Append expanded coverage (time slots, roles, agents, problem phrasing, settings)
from chatbot.faq_seed_extra import FAQ_EXTRA  # noqa: E402
from chatbot.faq_seed_pages import FAQ_PAGES  # noqa: E402

FAQ_SEED += FAQ_EXTRA
FAQ_SEED += FAQ_PAGES


def _expand_keywords(keywords: str) -> str:
    """Ensure richer synonym coverage without duplicating tokens."""
    parts = [p.strip() for p in (keywords or '').split(',') if p.strip()]
    seen = {p.lower() for p in parts}
    extras: list[str] = []
    blob = ' '.join(parts).lower()
    # Light synonym boosts for common modules
    boosts = [
        ('branch', ['outlet', 'location', 'store']),
        ('reservation', ['booking', 'table booking', 'reserve']),
        ('inventory', ['stock', 'warehouse']),
        ('delivery', ['courier', 'agent']),
        ('pricing', ['subscription', 'plan', 'cost']),
    ]
    for needle, words in boosts:
        if needle in blob:
            for w in words:
                if w.lower() not in seen:
                    extras.append(w)
                    seen.add(w.lower())
    merged = parts + extras
    return ','.join(merged)


# Finalize: expand keywords on every row
FAQ_SEED = [
    {**row, 'keywords': _expand_keywords(row.get('keywords') or '')}
    for row in FAQ_SEED
]

# Sanity: ensure we meet the minimum count when this module loads
assert len(FAQ_SEED) >= 130, f'FAQ_SEED has {len(FAQ_SEED)} entries; need >= 130'
