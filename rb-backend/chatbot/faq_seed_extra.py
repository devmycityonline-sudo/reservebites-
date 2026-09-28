"""Additional FAQ coverage: time slots, roles, agents, problem phrasing, settings.

Imported and appended by faq_seed_data.py (helpers duplicated to avoid circular import).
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


FAQ_EXTRA: list[dict] = []

# =============================================================================
# RESERVATION TIME SLOTS + PROBLEM PHRASING
# =============================================================================

FAQ_EXTRA += _faq(
    'reservation',
    '1. Open Restaurant Panel → Reservations → Time Slots for the selected branch.\n'
    '2. Click Add / Create slot and set start time, end time, slot duration, and max capacity.\n'
    '3. Save the slot, then confirm Dine-in mode is enabled in Settings.\n'
    '4. Guests only see slots that fall inside operating hours and still have capacity.',
    'time slot,timeslot,slot booking,create slot,add slot,reservation slots,availability,slot duration,max capacity,'
    'booking slots not showing,no slots,configure slots,edit slot,delete slot,disable slot,'
    'bookings add slots,add slots booking,issue in bookings,issue adding slots,cannot add slots,'
    'add booking slots,reservation add slot,slots not working,booking slot problem,hv issue bookings',
    'How do I create reservation time slots for a branch?',
    'How do I edit or delete a reservation time slot?',
    'What do start time, end time, slot duration, and max capacity mean on a time slot?',
    'Why do customers see no available booking slots?',
    'Reservation time slots not showing — what should I check?',
    'Issue in reservation slot booking — how do I fix it?',
    'Issue in bookings add slots',
    'I have issue in bookings add slots',
    'How do I add slots for bookings?',
    'Add booking slots not working',
    'Cannot add slots in reservations',
    'Bookings add slots problem',
)

FAQ_EXTRA += _faq(
    'reservation',
    '1. Check the slot’s max capacity and how many bookings already exist for that time.\n'
    '2. Confirm tables/seats are configured under Owner Tables.\n'
    '3. Verify party size is within Settings → max party size.\n'
    '4. If the slot is full, ask the guest to pick another time or raise capacity.',
    'slot full,time slot is full,capacity full,cannot book,booking failed,party size,max party size,'
    'reservation not working,booking not working,unable to book table',
    'Why does booking say “This time slot is full”?',
    'Reservation booking not working — what should I check?',
    'What is max party size in Settings?',
    'Why was party size rejected for a reservation?',
)

FAQ_EXTRA += _faq(
    'reservation',
    '1. Open Settings for the branch.\n'
    '2. Set Advance booking window (days) — how far ahead guests may book.\n'
    '3. Set Max party size for online bookings.\n'
    '4. Save, then re-check Time Slots still fall within operating hours.',
    'advance booking,booking window,days ahead,max party,party limit,settings reservation,'
    'cannot book ahead,future booking,how many days',
    'How do I set the advance booking window (days)?',
    'Why can’t guests book more than X days ahead?',
    'How do I set max party size?',
    'Why must a reservation be in the future?',
)

FAQ_EXTRA += _faq(
    'reservation',
    '1. Open Owner Reservations and select the booking.\n'
    '2. Move status in order: confirm → seat → complete (or reject / no-show / cancel).\n'
    '3. Staff can also manage bookings from the staff reservations screen when permitted.\n'
    '4. Confirmation codes appear on the booking detail for guest verification.',
    'seat reservation,complete booking,reject booking,no-show,confirmation code,staff reservations,'
    'status transition,mark seated,reservation status not updating',
    'How do I mark a reservation as seated, completed, rejected, or no-show?',
    'What is a reservation confirmation code?',
    'How do staff manage reservations from the staff panel?',
    'Reservation status not updating — what should I try?',
)

FAQ_EXTRA += _faq(
    'reservation',
    '1. Confirm Dine-in service mode is ON.\n'
    '2. Confirm opening hours are set, or add custom time slots for that day.\n'
    '3. Confirm tables exist and temporary closure is OFF.\n'
    '4. Confirm operating hours cover the requested slot.',
    'dine-in disabled,reservations disabled,online booking blocked,temporary closure,no tables,'
    'customers cannot book,booking blocked,reservation issue',
    'Why are dine-in reservations disabled even though tables exist?',
    'Why was a booking blocked while the restaurant is temporarily closed?',
    'What happens if I have no time slots configured?',
)

# =============================================================================
# ROLES / STAFF / PERMISSIONS
# =============================================================================

FAQ_EXTRA += _faq(
    'general',
    '1. Open Staff / Team for the branch and choose Add staff.\n'
    '2. Pick a preset: Manager (broad ops), Waiter/Staff (floor), or Kitchen.\n'
    '3. Fine-tune module permissions (Live Orders/KDS, Menu, Tables, Reservations, Takeaway, POS, Orders, Inventory).\n'
    '4. Share the staff login URL `/restaurant-staff/:slug/:branchCode/login` with username/password.',
    'staff role,manager,waiter,kitchen staff,branch admin,permissions,module permission,'
    'staff login,cannot open module,role preset,staff not linked',
    'What is the difference between Manager, Waiter, and Kitchen Staff?',
    'Is there a Branch Admin role in ReserveBites?',
    'How do I fine-tune staff module permissions?',
    'Where is the staff login URL?',
    'Why can’t a staff member open a module they expect?',
    'Staff login says account is not linked to a branch — how do I fix it?',
)

FAQ_EXTRA += _faq(
    'general',
    '1. Walk-in queue usually needs Tables permission.\n'
    '2. POS needs POS permission (and a provisioned POS device).\n'
    '3. Kitchen staff typically get KDS/Live Orders, not tables or billing.\n'
    '4. Edit the staff member and toggle the missing module, then ask them to re-login.',
    'walk-in permission,pos permission,kitchen permission,staff cannot access,permission denied,'
    'module locked,feature blocked for staff',
    'Why does walk-in require the Tables permission?',
    'How does a manager open POS vs a waiter without POS permission?',
    'Staff permissions not working — what should I check?',
)

# =============================================================================
# DELIVERY AGENT
# =============================================================================

FAQ_EXTRA += _faq(
    'delivery',
    '1. Register/login as a Delivery Agent in the delivery app.\n'
    '2. Go Online to receive available orders in range.\n'
    '3. Accept an order, mark picked up, then out for delivery, then delivered.\n'
    '4. Track earnings, COD dues, and deposit status from the agent dashboard.',
    'delivery agent login,go online,accept order,picked up,out for delivery,delivered,'
    'cod deposit,agent earnings,skip order,agent app,courier app',
    'How do I register or log in as a delivery agent?',
    'How do I go online or offline to receive orders?',
    'How do I mark picked up, out for delivery, and delivered?',
    'How do COD collection and deposit work for agents?',
    'Delivery agent not getting orders — what should I check?',
    'Why can’t I accept an order another agent already took?',
)

# =============================================================================
# INVENTORY TRANSFERS / WAREHOUSE
# =============================================================================

FAQ_EXTRA += _faq(
    'inventory',
    '1. Create a transfer (source warehouse/branch → destination branch) with items and quantities.\n'
    '2. Approve the transfer (manager/owner as permitted).\n'
    '3. Mark as sent when goods leave the source.\n'
    '4. Mark as received at the destination so BranchStock updates.\n'
    '5. Use Transaction History to verify — avoid manual adjustments for inter-branch moves.',
    'stock transfer,approve transfer,send transfer,receive transfer,transfer lifecycle,'
    'warehouse branch,is_warehouse,central warehouse,transfer not working,stock not updating',
    'What is the stock transfer lifecycle (create → approve → send → receive)?',
    'How do I approve or reject a stock transfer?',
    'How do I create a central warehouse branch?',
    'Stock transfer not working — what should I check?',
    'Why can’t a warehouse branch accept customer orders?',
)

FAQ_EXTRA += _faq(
    'inventory',
    '1. Open Low Stock Alerts / Inventory for the branch.\n'
    '2. Create a purchase request or PO for the short items.\n'
    '3. Record a GRN when goods arrive.\n'
    '4. Re-check BranchStock and clear/resolve the alert.',
    'low stock,stock alert,purchase request,purchase order,grn,goods receipt,'
    'inventory not showing,stock not showing,stock issue',
    'How do I resolve a low-stock alert?',
    'What is a GRN and when do I create one?',
    'Inventory stock not showing correctly — what should I check?',
)

# =============================================================================
# POS / SETTINGS PROBLEM PHRASING
# =============================================================================

FAQ_EXTRA += _faq(
    'pos',
    '1. Open Settings → POS / branch billing fields.\n'
    '2. Set manager PIN, discount auto-limit %, GST %, GST mode, and service charge %.\n'
    '3. Save, then reopen POS so the device picks up new limits.\n'
    '4. High discounts may require the manager PIN.',
    'manager pin,discount limit,pos gst,service charge,pos settings,discount not working,'
    'pin required,void bill,cancel pos order,payment methods',
    'How do I set a POS manager PIN?',
    'When is a manager PIN required for discounts?',
    'How do I set POS GST percent and service charge?',
    'POS discount not working — what should I check?',
    'How do I void or cancel a POS order?',
)

FAQ_EXTRA += _faq(
    'pos',
    '1. Confirm the branch is not a warehouse-only branch.\n'
    '2. Confirm POS is provisioned under Device usage and a session is claimed at `/pos`.\n'
    '3. Confirm your plan includes the POS SaaS feature.\n'
    '4. Ask staff to re-login if permissions were just updated.',
    'pos not opening,pos blocked,pos not working,device session,claim pos,saas feature guard,'
    'pos issue,cannot open pos',
    'Why is POS blocked for a warehouse branch?',
    'POS not working — what should I check?',
    'How do I open the POS app and claim a device session?',
)

# =============================================================================
# WALK-IN / TABLE QR PROBLEMS
# =============================================================================

FAQ_EXTRA += _faq(
    'general',
    '1. Download/print the walk-in entrance QR from the owner walk-in or tables area.\n'
    '2. Guests open `/walkin/:branchToken` and must pass the metre geofence.\n'
    '3. From the queue, call next, set wait estimate, then seat the party.\n'
    '4. Walk-in QR is entrance/queue; table QR is per-table ordering — they are different.',
    'walk-in qr download,print walk-in qr,call next,wait estimate,walk-in status,'
    'walk-in not working,geofence fail,table qr vs walk-in,download table qr',
    'How do I download or print the walk-in entrance QR?',
    'How do I call the next walk-in guest?',
    'What is the difference between walk-in QR and table QR?',
    'Walk-in not working — what should I check?',
    'How do I download all table QR codes for a branch?',
)

# =============================================================================
# SETTINGS / OFFERS / KIOSK / PICKUP
# =============================================================================

FAQ_EXTRA += _faq(
    'general',
    '1. Open Settings for the active branch (full page walkthrough: ask “explain Settings page”).\n'
    '2. Update name, cuisine, address/pin, operating hours, service modes, radii, fees, and notifications.\n'
    '3. Set minimum order amount and delivery fee if used for delivery.\n'
    '4. Save — guests and geofences use the saved pin and radii immediately after refresh.',
    'settings,minimum order,delivery fee,branch settings,update restaurant name,'
    'settings not saving,location pin,map pin',
    'How do I set minimum order amount?',
    'How do I set the branch delivery fee?',
    'How do I change restaurant name, cuisine, and address in Settings?',
    'Settings not saving — what should I try?',
)

FAQ_EXTRA += _faq(
    'general',
    '1. Open Offers for checkout coupon codes customers can apply.\n'
    '2. Open Deals for listing badges/promos shown on discovery cards.\n'
    '3. Keep dates and branch scope correct or the promo will not apply at checkout.\n'
    '4. If a code fails, confirm it is active, in date range, and valid for that branch/mode.',
    'offers,coupons,deals,promo code,coupon not working,deal not showing,discount code',
    'How do Offers (coupons) differ from Deals (listing badges)?',
    'Coupon code not working — what should I check?',
    'Deal not showing on listing — what should I check?',
)

FAQ_EXTRA += _faq(
    'device_provisioning',
    '1. Confirm a free kiosk slot under Plans & Billing → Active devices (or buy a kiosk add-on).\n'
    '2. Open Settings → Kiosks; create the kiosk and set UPI VPA if needed.\n'
    '3. On the device open /kiosk/setup and claim with PIN or QR to activate.\n'
    '4. If claim fails, release an old session on Active devices and retry.',
    'kiosk setup,kiosk pin,kiosk qr,upi vpa,kiosk not working,claim kiosk,'
    'set kiosk,activate kiosk,how to set kiosk and activate,kiosk activation steps',
    'How do I activate a kiosk device with PIN or QR?',
    'How do I set the kiosk UPI VPA for a branch?',
    'Kiosk not working — what should I check?',
    'how to set kiosk and activate it',
)

FAQ_EXTRA += _faq(
    'general',
    '1. Enable Takeaway / Pickup mode in Settings.\n'
    '2. Use Owner Pickup to mark orders ready.\n'
    '3. Guests track status on the pickup tracking page.\n'
    '4. For drive-through, configure ASAP vs custom pickup slots in Drive-through settings.',
    'owner pickup,takeaway ready,pickup tracking,drive-through slots,asap pickup,'
    'pickup not showing,takeaway not working',
    'How do I use Owner Pickup for takeaway readiness?',
    'How do I configure drive-through ASAP vs custom pickup time slots?',
    'Takeaway / pickup not working — what should I check?',
)

FAQ_EXTRA += _faq(
    'billing',
    '1. Open Settings → Payouts / bank details.\n'
    '2. Enter account holder, account number, IFSC, PAN, and bank name.\n'
    '3. Save and wait for verification if the platform requires it.\n'
    '4. Payout issues usually mean incomplete KYC fields — fill every required field.',
    'payout,bank details,ifsc,pan,account number,payout not working,settlement issue',
    'Which payout fields are required?',
    'Payout / settlement not working — what should I check?',
)

FAQ_EXTRA += _faq(
    'kds',
    '1. Confirm KDS device is provisioned and online.\n'
    '2. Confirm station routing / filters are not hiding the channel.\n'
    '3. Confirm orders are sent from POS/online (not stuck on Hold).\n'
    '4. Refresh the KDS session; release and re-claim if the ticket list stays empty.',
    'kds not showing,kds not working,tickets missing,station filter,kds offline,orders not on kds',
    'KDS not showing orders — what should I check?',
    'KDS not working — how do I troubleshoot?',
)

FAQ_EXTRA += _faq(
    'pricing',
    '1. Open Account → Subscription / Plans.\n'
    '2. Confirm the branch has the feature entitlement (POS, KDS, Live Orders, etc.).\n'
    '3. If a screen is blocked by a SaaS feature guard, upgrade or add the add-on.\n'
    '4. After purchase, refresh the panel so entitlements reload.',
    'saas feature,feature guard,plan blocked,addon required,subscription not working,'
    'cannot open live orders,plan issue',
    'Why does a SaaS feature guard block Live Orders or POS?',
    'Subscription feature not unlocking — what should I check?',
)

# =============================================================================
# ERROR / VALIDATION / CASUAL PROBLEM PHRASING (owner + staff + devices)
# =============================================================================

FAQ_EXTRA += _faq(
    'general',
    '1. Open Branches → Add Branch and fill every required field (name, address, city, pincode).\n'
    '2. Set at least one weekday operating-hours slot and drop a map pin (Ola Maps).\n'
    '3. A 400/validation error means a required field is missing or invalid — read the red field messages and fix them.\n'
    '4. Save again. If it still fails, copy the exact error text and raise a support ticket.',
    '400,400 error,err,error adding branch,branch 400,validation error,bad request,'
    'cannot add branch,adding branch failed,branch not creating,branch save failed,'
    'error while adding branch,issue adding branch,problem add branch,failed to create branch',
    'There is 400 err while adding branch',
    '400 error while adding branch',
    'Error adding branch — what should I check?',
    'Cannot add branch / branch save failed',
    'Validation error on Add Branch form',
    'Adding branch failed with 400',
)

FAQ_EXTRA += _faq(
    'pos',
    '1. Confirm the branch has a free POS device slot under Device Usage.\n'
    '2. Claim/open POS for that branch and refresh if the session looks stuck.\n'
    '3. Check plan entitlement / add-ons if POS is blocked.\n'
    '4. For order errors, retry once; if 400/validation appears, check item availability and required fields.',
    'pos error,pos 400,pos not opening,pos failed,cashier error,pos issue,pos problem,'
    'cannot open pos,pos err,point of sale error',
    'POS error — what should I check?',
    'Cannot open POS / POS not working',
    '400 error on POS',
)

FAQ_EXTRA += _faq(
    'kds',
    '1. Confirm a KDS device session is active for the branch.\n'
    '2. Check station filters are not hiding tickets.\n'
    '3. Confirm orders left Hold / were sent to kitchen.\n'
    '4. Release and re-claim the KDS session if tickets never appear.',
    'kds error,kds err,kds 400,kds failed,kds issue,kds problem,kitchen display error,'
    'cannot open kds,kds offline error',
    'KDS error — what should I check?',
    'KDS failed / kitchen display issue',
)

FAQ_EXTRA += _faq(
    'device_provisioning',
    '1. Open Device Usage and confirm the branch still has a free kiosk / POS / KDS slot.\n'
    '2. Release forgotten sessions, then claim again with PIN/QR.\n'
    '3. Buy a device add-on if quantity is exhausted.\n'
    '4. Pairing/claim errors usually mean capacity full or wrong branch selected.',
    'kiosk error,kiosk pairing,pairing failed,device claim error,claim failed,'
    'kiosk 400,device error,cannot claim device,pairing error',
    'Kiosk pairing error — what should I check?',
    'Device claim failed',
    'Cannot pair kiosk / POS / KDS device',
)

FAQ_EXTRA += _faq(
    'general',
    '1. Open Staff Management → Add Staff and fill name, phone/email, role, and branch access.\n'
    '2. Staff login uses the credentials/OTP flow for their role.\n'
    '3. If add-staff returns 400, a required field or duplicate account is blocking save.\n'
    '4. Edit the staff row to fix role/branch, or deactivate and re-add if needed.',
    'staff error,add staff failed,staff 400,cannot add staff,staff not saving,'
    'employee error,waiter login issue,staff problem',
    'Error adding staff — what should I check?',
    'Cannot add staff / staff save failed',
    'Staff login not working',
)

FAQ_EXTRA += _faq(
    'inventory',
    '1. Open Inventory / Stock for the active branch.\n'
    '2. Confirm ingredients exist and quantities are numeric.\n'
    '3. For transfer errors, check source stock is enough and destination branch is selected.\n'
    '4. 400 on stock save usually means invalid quantity or missing item.',
    'inventory error,stock error,stock 400,transfer failed,cannot update stock,'
    'inventory issue,warehouse error',
    'Inventory / stock error — what should I check?',
    'Stock transfer failed',
)

FAQ_EXTRA += _faq(
    'general',
    '1. Open Menu Management for the branch and confirm category + item fields.\n'
    '2. Price and name are required; image is optional.\n'
    '3. A 400 on save means validation failed — fix highlighted fields.\n'
    '4. Toggle availability if the item should not show on POS/kiosk/customer menu.',
    'menu error,add item failed,menu 400,cannot add menu item,item not saving,'
    'menu problem,catalogue error',
    'Error adding menu item — what should I check?',
    'Menu item not saving',
)

FAQ_EXTRA += _faq(
    'billing',
    '1. Open Plans & Billing and confirm the active plan / add-ons.\n'
    '2. Retry Razorpay checkout if payment failed; do not double-pay.\n'
    '3. Billing 400s are often incomplete checkout or expired payment link.\n'
    '4. After success, refresh the panel so entitlements reload.',
    'billing error,payment failed,razorpay error,checkout 400,subscription error,'
    'plan payment issue,billing problem',
    'Billing / payment error — what should I check?',
    'Razorpay checkout failed',
)
