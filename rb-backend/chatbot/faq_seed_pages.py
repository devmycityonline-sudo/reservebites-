"""Owner panel page/module explain FAQs — full walkthroughs for every sidebar area.

Imported by faq_seed_data.py after faq_seed_extra.
"""

from __future__ import annotations

import re


def _as_steps(answer: str) -> str:
    text = (answer or '').strip()
    if not text:
        return text
    if re.search(r'(?m)^\s*(\d+[.)]|[-*•])\s+', text):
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


FAQ_PAGES: list[dict] = []

# =============================================================================
# PLANS & BILLING — full explain (tiers, services, devices, steps)
# =============================================================================

FAQ_PAGES += _faq(
    'pricing',
    'Plans & Billing is where you pick a SaaS subscription, buy device add-ons, manage active POS/KDS/kiosk sessions, and view invoices.\n'
    '\n'
    'There are typically 3 plans (names/prices can be updated by admin, but the catalog is):\n'
    '• Starter — essentials for one busy outlet; includes about 1 POS + 1 KDS + 1 kiosk per branch; lower monthly order cap.\n'
    '• Growth — multi-device ops; includes about 2 POS + 2 KDS + 1 kiosk per branch; higher order cap (popular pick).\n'
    '• Pro — high-volume kitchens; includes about 4 POS + 4 KDS + 2 kiosks per branch; highest / unlimited order allowance.\n'
    '\n'
    'Billing cycle: Monthly or Annual (annual is usually discounted). Prices are per branch.\n'
    'What a plan unlocks: restaurant panel modules, Live Orders, menu/inventory/tables/reservations (per entitlements), plus the included device slots.\n'
    'Add-ons: buy extra POS / KDS / kiosk capacity per branch under Branch add-ons if you need more devices than the plan includes.\n'
    '\n'
    'Steps to use Plans & Billing:\n'
    '1. Open Restaurant Panel → Plans & Billing → Overview to see Plan, Add-ons, Devices, and Invoices cards.\n'
    '2. Open Plans, toggle Monthly / Annual, compare Starter / Growth / Pro (price, included devices, order limits).\n'
    '3. Choose a plan → Razorpay checkout → activate; status shows on Billing Overview / Account → Subscription.\n'
    '4. Open Branch add-ons to add extra devices; open Active devices to release forgotten sessions.\n'
    '5. Open Billing history for invoices/PDFs. Settlements (sidebar) is for payouts, not SaaS invoices.',
    'explain plans,explain plans and billing,plans page,billing page,how many plans,'
    'what plans,starter growth pro,plan services,what does plan include,plan features,'
    'included pos kds kiosk,monthly annual plan,explain billing,plans overview,'
    'choose plan steps,activate plan steps,subscription plans explained',
    'Explain Plans and Billing page',
    'Explain how many plans and what each plan includes',
    'What services and devices do Starter Growth and Pro include?',
    'Explain the Plans page step by step',
    'Explain Plans & Billing overview add-ons and devices',
)

FAQ_PAGES += _faq(
    'pricing',
    '1. Open Plans & Billing → Branch add-ons and select the branch.\n'
    '2. Increase POS, KDS, or kiosk quantity above what your plan includes.\n'
    '3. Complete Razorpay checkout for the add-on cycle (monthly/annual).\n'
    '4. Open Active devices to confirm new capacity, then claim devices on tablets.',
    'explain addons,explain branch addons,extra pos,extra kds,buy extra devices,addon quantity,'
    'buy kds,purchase kds,extra kitchen screen license,buy device slots',
    'Explain Branch add-ons page',
    'How do I buy extra POS KDS or kiosk devices?',
)

FAQ_PAGES += _faq(
    'device_provisioning',
    'A kiosk is a self-order tablet for guests at your branch. Here is the full owner flow:\n'
    '\n'
    'What it is:\n'
    '• Guests browse the branch menu and place dine-in/self-orders without a cashier.\n'
    '• Each live kiosk uses one kiosk device slot from your plan (or a kiosk add-on).\n'
    '• Kiosk options and UPI VPA live under Settings → Kiosks.\n'
    '\n'
    'Steps to set up and activate:\n'
    '1. Confirm a free kiosk slot: Plans & Billing → Active devices (or buy a kiosk under Branch add-ons if capacity is 0).\n'
    '2. Open Settings → Kiosks — create/manage the kiosk for this branch; set UPI VPA if you collect UPI.\n'
    '3. On the tablet open /kiosk/setup and claim/activate with PIN or QR.\n'
    '4. If claim fails, release an old session on Active devices, then claim again.\n'
    '5. Enable Dine-in (and related modes) in Settings so kiosk orders can flow; watch them on Live Orders / KDS.\n'
    '\n'
    'Related pages: Settings → Kiosks, Plans & Billing → Active devices / Branch add-ons, Live Orders.',
    'explain kiosk,explain kiosks,kiosk explained,what is kiosk,kiosk page,kiosk overview,'
    'how kiosk works,kiosk module,self order kiosk explain',
    'Explain kiosk',
    'Explain kiosks',
    'What is a kiosk and how do I set it up?',
    'Explain the kiosk module for restaurant owners',
)

FAQ_PAGES += _faq(
    'device_provisioning',
    '1. Open Plans & Billing → Active devices and select the branch.\n'
    '2. Review live POS, KDS, and kiosk sessions counting against your entitlement.\n'
    '3. Release a forgotten session to free a slot for another tablet.\n'
    '4. Claim again from the POS/KDS/kiosk app using the free slot.',
    'explain devices,explain active devices,device usage page,release session explained',
    'Explain Active devices page',
    'How do I free a device session on Active devices?',
)

# =============================================================================
# SETTINGS — every section explained
# =============================================================================

FAQ_PAGES += _faq(
    'general',
    'Settings is one scroll page for the active branch/restaurant. Here is every section and what to do:\n'
    '\n'
    '1. Restaurant Profile — name, cuisine, address, logo. This is what guests see on listings.\n'
    '2. Temporary Closure — pause ordering for holidays/emergencies; optional “closed until” time.\n'
    '3. Operating Hours — Mon–Sun open slots; controls when guests can order/book for that branch.\n'
    '4. Service Modes — toggles for Delivery, Dine-in, Takeaway, Drive-through. Off = hidden from that channel.\n'
    '5. Service radii — Restaurant radius (metres) for walk-in/on-premise geofence; Delivery radius (km) for delivery checkout.\n'
    '6. Map pin / location — set branch coordinates (Ola Maps / GPS) used by delivery and walk-in checks.\n'
    '7. Minimum order / delivery fee — branch delivery commercial settings when Delivery is on.\n'
    '8. Reservations — max party size and advance booking window (days ahead guests may book).\n'
    '9. Branch Delivery Settings — delivery fee and related delivery fields for the branch.\n'
    '10. Kiosks — create/manage kiosk devices and set UPI VPA for kiosk payments when used.\n'
    '11. Payout Details — bank account, IFSC, PAN, holder name for settlements.\n'
    '12. Notification Preferences — new order push, kitchen delay alerts, reservation reminders, daily summary email.\n'
    '\n'
    'Steps: open Settings → edit the section you need → Save. Switch branch in the header if you manage multiple outlets.',
    'explain settings,explain settings page,settings page,all settings,what is in settings,'
    'settings sections,restaurant profile settings,operating hours settings,service modes settings,'
    'payout settings,notification settings,kiosk settings,temporary closure settings,'
    'explain every setting,settings walkthrough,owner settings explained',
    'Explain Settings page',
    'Explain the Settings page and all sections',
    'What does the Settings page include?',
    'Explain all owner Settings step by step',
    'Show me every section on Settings',
)

# =============================================================================
# DASHBOARD / BRANCHES / LIVE ORDERS / POS
# =============================================================================

FAQ_PAGES += _faq(
    'general',
    '1. Open Restaurant Panel → Dashboard for today’s KPIs (orders/revenue), reservation summary, and table occupancy preview.\n'
    '2. Use the branch switcher in the header — most widgets are branch-scoped.\n'
    '3. Jump to Branches, Open POS (if entitled), or Live Orders from the cards/CTAs.\n'
    '4. Empty charts usually mean no orders yet for the selected period/branch.',
    'explain dashboard,dashboard page,owner dashboard explained,restaurant panel home',
    'Explain Dashboard page',
    'What does the owner Dashboard show?',
)

FAQ_PAGES += _faq(
    'general',
    '1. Open Branches to list outlets — add, edit, set primary, activate/deactivate, or delete.\n'
    '2. Add Branch: fill name, address, city, pincode, operating hours, map pin, delivery radius.\n'
    '3. Saving creates the branch and default device slots for that outlet.\n'
    '4. Edit Branch to update location, hours, or status anytime.',
    'explain branches,explain branches page,branch management,add branch explained',
    'Explain Branches page',
    'Explain how to add and manage branches',
)

FAQ_PAGES += _faq(
    'general',
    '1. Open Live Orders to run delivery / takeaway / drive-through / dine-in (kiosk) queues in real time.\n'
    '2. Filter by New, Preparing, Ready, Completed; switch Cards / Board / Table / Kitchen views.\n'
    '3. Use the service-channel switcher for the mode you are running.\n'
    '4. All Orders (history) is under related order history for past/active/upcoming filters.',
    'explain live orders,live orders page,orders queue explained,kitchen board',
    'Explain Live Orders page',
    'How do I use Live Orders step by step?',
)

FAQ_PAGES += _faq(
    'pos',
    '1. Confirm your plan/add-ons include a free POS slot under Active devices.\n'
    '2. Open Point of Sale from the sidebar (or Dashboard) — opens the POS terminal for the branch.\n'
    '3. Take counter orders, apply table/service modes as configured, and send tickets to KDS when enabled.\n'
    '4. If POS will not open, release an old session or buy a POS add-on.',
    'explain pos,explain point of sale,pos page,cashier explained',
    'Explain Point of Sale',
    'How do I use POS step by step?',
)

# =============================================================================
# MENU / INVENTORY
# =============================================================================

FAQ_PAGES += _faq(
    'general',
    'Menu Management has two submodules:\n'
    '• Menu — categories, items, prices, availability, extras, CSV/import from another branch.\n'
    '• Ingredients (BOM) — link inventory ingredients and quantities to each menu item for recipe deduction.\n'
    '\n'
    'Steps:\n'
    '1. Open Menu Management → Menu; manage categories, then Add item (name, price, availability).\n'
    '2. Optionally Import from branch or use CSV tools if available.\n'
    '3. Open Ingredients (BOM) and attach stock ingredients with units (kg/g/pcs) to each item.\n'
    '4. Toggle availability so POS/kiosk/customer channels stay in sync.',
    'explain menu,explain menu management,menu page,ingredients bom,explain bom,'
    'add menu item steps,menu submodule',
    'Explain Menu Management page',
    'Explain Menu and Ingredients BOM',
    'How do I manage the menu step by step?',
)

FAQ_PAGES += _faq(
    'inventory',
    'Inventory has four submodules:\n'
    '• Stock — overview, items, history/ledger for on-hand quantities.\n'
    '• Purchasing — requests, purchase orders, vendors, received goods.\n'
    '• Stock transfers — move stock between branches (incoming/outgoing).\n'
    '• Stock audit — physical counts and variance review.\n'
    '\n'
    'Steps:\n'
    '1. Open Inventory → Stock to see levels and history for the active branch.\n'
    '2. Use Purchasing to request/order from vendors and mark received.\n'
    '3. Use Stock transfers to ship/receive between branches.\n'
    '4. Run Stock audit to count and reconcile variances.',
    'explain inventory,inventory page,explain stock,explain purchasing,explain transfers,'
    'explain audit,stock audit page,inventory submodules',
    'Explain Inventory page and all submodules',
    'Explain Stock Purchasing Transfers and Audit',
    'How do I use Inventory step by step?',
)

# =============================================================================
# TABLES / WALK-IN / RESERVATIONS / TAKEAWAY & DRIVE
# =============================================================================

FAQ_PAGES += _faq(
    'general',
    '1. Open Table Management to manage floors, floor-plan layout, table status, merge, and QR codes.\n'
    '2. Add Floor / Add table; set party size and status (available, reserved, occupied, cleaning, inactive).\n'
    '3. Download table QR codes for dine-in ordering.\n'
    '4. Walk-in entrance QR is separate (Walk-in Queue) — do not confuse with table QR.',
    'explain tables,explain table management,tables page,floor plan,table qr',
    'Explain Table Management page',
    'How do I set up tables and QR codes?',
)

FAQ_PAGES += _faq(
    'general',
    '1. Open Walk-in Queue — tabs Waiting / Called / History.\n'
    '2. Guests scan the walk-in entrance QR and must be inside restaurant radius (metres).\n'
    '3. Call next, set wait estimate, then seat when a table is free.\n'
    '4. Download/print the walk-in QR from the walk-in/tables area.',
    'explain walkin,explain walk-in queue,walk in page,queue page',
    'Explain Walk-in Queue page',
    'How do I run the walk-in queue step by step?',
)

FAQ_PAGES += _faq(
    'reservation',
    'Reservations has two tabs:\n'
    '• Bookings — view/manage guest reservations for the branch.\n'
    '• Time slots — create availability windows (start/end, duration, max capacity).\n'
    '\n'
    'Steps:\n'
    '1. Open Reservations → Time slots and Add slot (start, end, duration, capacity).\n'
    '2. Confirm Dine-in mode and operating hours in Settings.\n'
    '3. Set max party size and advance booking days under Settings → Reservations.\n'
    '4. Use Bookings tab to manage incoming reservations day to day.',
    'explain reservations,reservations page,explain bookings,explain time slots,'
    'bookings and availability',
    'Explain Reservations page',
    'Explain Bookings and Time slots',
    'How do I set up reservations step by step?',
)

FAQ_PAGES += _faq(
    'general',
    'Takeaway & Drive has three areas:\n'
    '• Orders (Pickup) — takeaway/pickup queue + in-page Settings (enable takeaway, auto-accept, prep/pickup timing).\n'
    '• Drive-Through Queue — live lane queue with vehicle info; accept/advance orders.\n'
    '• Drive-through Settings — enable DT, ASAP vs custom slots, pickup window, fees, customer note.\n'
    '\n'
    'Steps:\n'
    '1. Enable Takeaway and/or Drive-through under Settings → Service Modes.\n'
    '2. Configure Pickup Settings and/or Drive-through Settings.\n'
    '3. Run the Orders or Drive-Through Queue during service.\n'
    '4. Mark ready/advance status so guests track pickup correctly.',
    'explain takeaway,explain drive through,pickup page,drive-through settings,'
    'takeaway and drive',
    'Explain Takeaway and Drive pages',
    'Explain Pickup Orders and Drive-through Settings',
    'How do I run takeaway and drive-through step by step?',
)

# =============================================================================
# ANALYTICS / SETTLEMENTS / REVIEWS / OFFERS / DEALS / STAFF / ACCOUNT
# =============================================================================

FAQ_PAGES += _faq(
    'general',
    '1. Open Analytics for 7-day or 30-day performance (CSV export available).\n'
    '2. Review summary KPIs: revenue, orders, average order value, repeat rate.\n'
    '3. Scroll Revenue by Day, Order Type Breakdown, Peak Hours Heatmap, Best Selling Items.\n'
    '4. Switch branch/period if numbers look empty — data follows the selected branch.',
    'explain analytics,analytics page,reports explained,peak hours',
    'Explain Analytics page',
    'What does Analytics show step by step?',
)

FAQ_PAGES += _faq(
    'billing',
    '1. Open Settlements for settlement history and CSV export.\n'
    '2. Keep bank details updated under Settings → Payout Details (account, IFSC, PAN).\n'
    '3. Settlements are restaurant payouts — SaaS invoices live under Plans & Billing → Billing history.\n'
    '4. If payouts fail, complete every KYC/payout field and save again.',
    'explain settlements,settlements page,payouts explained',
    'Explain Settlements page',
    'How do settlements and payouts work?',
)

FAQ_PAGES += _faq(
    'general',
    '1. Open Reviews to read customer ratings and comments.\n'
    '2. Filter All or 1★–5★; use Rating Breakdown for distribution.\n'
    '3. Reply to reviews from the same page when available.\n'
    '4. Improve low scores by fixing menu, wait times, or delivery radius issues.',
    'explain reviews,reviews page,rating breakdown',
    'Explain Reviews page',
    'How do I manage customer reviews?',
)

FAQ_PAGES += _faq(
    'general',
    'Offers = checkout promo codes. Deals = listing badges (no code).\n'
    '\n'
    'Offers steps:\n'
    '1. Open Offers → create code with discount rules, service modes, branches, schedule, usage limits.\n'
    '2. Keep dates/branch scope valid or checkout rejects the code.\n'
    '\n'
    'Deals steps:\n'
    '1. Open Deals → create badge text, discount type/value, min order, schedule.\n'
    '2. Active deals appear on discovery cards; they are not coupon codes.',
    'explain offers,explain deals,promo codes,listing badges,offers vs deals',
    'Explain Offers page',
    'Explain Deals page',
    'What is the difference between Offers and Deals?',
    'How do I create offers and deals step by step?',
)

FAQ_PAGES += _faq(
    'general',
    '1. Open Staff Management to list staff, share login links, and set module permissions.\n'
    '2. Add Staff: name, contact, role preset (e.g. Restaurant Staff / Kitchen Staff), branch access.\n'
    '3. Edit Staff to change role, toggle per-module permissions, or deactivate.\n'
    '4. Do not share owner login — give staff their own accounts.',
    'explain staff,staff management page,add staff explained,permissions',
    'Explain Staff Management page',
    'How do I add staff and set permissions step by step?',
)

FAQ_PAGES += _faq(
    'general',
    '1. Open Account from the profile menu (not the main sidebar).\n'
    '2. Profile tab — update owner profile details.\n'
    '3. Subscription tab — see plan status, cancel/manage links into Plans & Billing.\n'
    '4. For checkout and device add-ons, use Plans & Billing in the sidebar.',
    'explain account,account page,subscription tab,owner profile',
    'Explain Account and Subscription page',
    'Where do I see my subscription status?',
)

# =============================================================================
# FULL PANEL MAP (when user asks "explain restaurant panel" / all modules)
# =============================================================================

FAQ_PAGES += _faq(
    'general',
    'Restaurant Panel sidebar modules (owner):\n'
    '1. Dashboard — KPIs and shortcuts.\n'
    '2. Branches — outlets, hours, map pin.\n'
    '3. Live Orders — live queues by service mode.\n'
    '4. Point of Sale — counter POS (feature-gated).\n'
    '5. Menu Management — Menu + Ingredients (BOM).\n'
    '6. Inventory — Stock, Purchasing, Transfers, Audit.\n'
    '7. Table Management — floors, tables, QR.\n'
    '8. Walk-in Queue — waiting list + entrance QR.\n'
    '9. Reservations — Bookings + Time slots.\n'
    '10. Takeaway & Drive — Pickup orders, DT queue, DT settings.\n'
    '11. Analytics — 7/30 day reports.\n'
    '12. Settlements — payouts history.\n'
    '13. Plans & Billing — Overview, Plans, Add-ons, Devices, History.\n'
    '14. Reviews — ratings and replies.\n'
    '15. Offers / Deals — promo codes vs listing badges.\n'
    '16. Staff Management — accounts and permissions.\n'
    '17. Settings — profile, hours, modes, radii, reservations, kiosks, payouts, notifications.\n'
    '\n'
    'Ask “explain <page name>” for a full section-by-section walkthrough of any module.',
    'explain restaurant panel,explain all modules,owner panel modules,sidebar explained,'
    'all pages owner,list modules,what can owner do',
    'Explain the restaurant owner panel and all modules',
    'List all owner panel pages and what they do',
    'Explain every module in the restaurant panel',
)
