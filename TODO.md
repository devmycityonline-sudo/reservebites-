# Standalone TODOs (do not lose before 19-Jul-2026 deadline)

## Loyalty redeem discount GST funding model (PRODUCT DECISION)
- **Status:** Open — engineering exposed a config flag; **product must decide**. Logged 04-Aug-2026.
- **Current default (preserves prior behavior):** `LoyaltyProgramConfig.discount_funded_by = 'platform'` — loyalty redeem does **not** reduce restaurant GST taxable value.
- **Alternative:** set to `'restaurant'` via Admin Loyalty settings (API field `program.discount_funded_by`) if product wants loyalty to reduce restaurant GST base like restaurant-funded offers.
- **Do not** flip the default in code without an explicit product decision.
- **Code:** `rb/loyalty_models.py`, `get_loyalty_discount_funded_by()`, checkout in `customer_serializers.py`.

## Offer.disabled_branch_ids schema drift
- **Status:** Open — logged 14-Jul-2026; do not fix mid-sprint unless blocking a must-ship flow.
- **Symptom:** DB column `offers.disabled_branch_ids` exists (NOT NULL, no default). Model field was later added in some trees — re-verify whether migrations + model still diverge before treating as done.
- **Impact:** `Offer.objects.create()` can raise `IntegrityError` when the column lacks a default and the ORM omits it.
- **Fix later:** Ensure `disabled_branch_ids = models.JSONField(default=list, blank=True)` + migration **or** drop the orphan column after confirming nothing reads it.
- **Also noted:** comment / field on `rb/offer_models.py`.

## Area-admin: unscoped marketing APIs if marketing.manage granted
- **Status:** Open — logged 14-Jul-2026; default seed does **not** grant `marketing.manage` to area admins.
- **Symptom:** Platform banners / offers / experiments admin list+mutate views are **not** geo-scoped (`PlatformBanner` / `PlatformOffer` / `MarketingExperiment` — full table access).
- **Impact:** If Roles UI grants `marketing.manage` to an area admin, they can read/change **platform-wide** marketing via API (UI already behind that permission).
- **Fix later:** Geo-scope where meaningful, or keep marketing endpoints `IsSuperAdmin`-only.

## Area-admin: support-admins directory not geo-scoped
- **Status:** Fixed — 14-Jul-2026. `support_admins_queryset_for_admin` in `admin_scope.py`; area admins only see peer area admins with overlapping cities/states; super still sees everyone.
- **Symptom (was):** `AdminSupportAdminsListView` returned all `super_admin` + `area_admin` users (emails/names), not limited to region.
- **Test:** `test_area_admin_support_admins_directory_is_geo_scoped` in `tests_customer_support.py`.

## Area-admin: coupon create missing restaurant-scope validation
- **Status:** Open — logged 14-Jul-2026; default seed does **not** grant `marketing.manage`.
- **Symptom:** Coupon **list** is scoped via `coupons_queryset_for_admin`; **create** (`POST`) does not validate `restaurant` against area coverage (can create global/`null` or out-of-area coupons).
- **Impact:** Only if `marketing.manage` is granted to an area admin.
- **Fix later:** On create/update, require `restaurant_id` ∈ `restaurant_ids_for_admin(user)` (reject platform-wide coupons for area admins).

## AreaAdmin.areas JSON unused in list scoping
- **Status:** Open — logged 14-Jul-2026; not blocking.
- **Symptom:** `AreaAdmin.areas` (localities) is editable in CRUD/UI but `build_area_admin_location_filter` / list helpers only use **cities** and **states**.
- **Impact:** Finer locality scope is not enforced — admins with only `areas` filled and empty cities/states get empty coverage (or city/state alone is coarser than intended).
- **Fix later:** Include locality/`areas` match against restaurant locality (or documented “display only”).

## Area-admin: Financials nav hidden even if financials.view is later granted
- **Status:** Open — logged 14-Jul-2026; intentional UX hide for default seed (area admins lack `financials.view`).
- **Symptom:** Admin sidebar marks **Financials** (and Settlements / Partner Pay / Access Control / Loyalty / Settings / Device allocations) with `hideForAreaAdmin` in `PanelLayout.tsx`, independent of RBAC.
- **Impact:** If Roles later grants `financials.view` to an area admin, the BE financials API is geo-scoped and usable, but the **Financials** nav link stays hidden until someone removes/adjusts `hideForAreaAdmin` (or gates nav on `hasPermission('financials.view')` instead).
- **Fix later:** Drive those nav items from permissions (and super-only flags) instead of a hard `hideForAreaAdmin`, or document that granting `financials.view` also requires a nav change.

## Admin Users: support ticket history in user drill-down
- **Status:** Open — logged 14-Jul-2026; deferred from User Management polish (c); skip this sprint.
- **Symptom:** User detail drawer has no support tickets. Admin Support list API/UI has **no `user_id` (or email) filter**, so history cannot be loaded scoped to one customer without a new query param + FE section.
- **Impact:** Admins must hunt tickets manually on `/admin/support` by name/email; incomplete “deeper drill-down” for Users.
- **Fix later:** Add `user_id` (and/or email) filter on support ticket list API; show tickets section in `AdminUsers` drawer with optional link to Support.

## Admin Users: account status change audit trail
- **Status:** Open — logged 14-Jul-2026; deferred from User Management polish (d); greenfield — not a 2h polish item.
- **Symptom:** Suspend/activate (single + bulk) only flips `User.is_active`. No audit model/table or status-history UI in the user drawer.
- **Impact:** No who/when/why for account status changes; compliance/support investigations need a trail.
- **Fix later:** New model (e.g. `UserStatusChangeLog`) + write on PATCH/bulk deactivate/activate + expose on user detail API + render in Users drawer.

## Admin Support: time since last response
- **Status:** Open — logged 14-Jul-2026; deferred from Support SLA polish; skip this sprint.
- **Symptom:** Queue has Created + Due/Overdue, but no “last response” age. `SupportTicket` has no `first_response_at` / `last_reply_at`; only `TicketMessage.created_at` exists.
- **Impact:** Agents can’t see reply lag at a glance; SLA is create→due only (does not reset on admin reply).
- **Fix later:** Add denormalized `last_reply_at` (and optionally `first_response_at`) updated on message create; expose on list serializer; show “Last reply” column / relative time.

## Admin Support: area-admin ticket scope is assignee-only (product decision)
- **Status:** Open — logged 14-Jul-2026; **not a code bug** — product discussion for later.
- **Symptom:** Area admins only see tickets `assigned_to` them (`support_tickets_queryset_for_admin`). Not geo-scoped by restaurant city/state. Only super admin can assign.
- **Impact:** Regional SLA/overdue view is incomplete unless someone assigns tickets into the area admin’s queue; unassigned tickets stay on the super-admin queue.
- **Fix later (product):** Decide assignee-vs-geo (or hybrid) scoping; if geo, filter via ticket.order.restaurant / user location and revisit who can assign.

## Admin Support: cross-region ticket assignment has no geo-guard
- **Status:** Open — logged 14-Jul-2026; deferred from assignment verify; product decision needed.
- **Symptom:** Super-admin `PATCH assigned_to` accepts any active `super_admin` / `area_admin` id — no check that assignee coverage matches ticket/order restaurant city/state.
- **Impact:** A Mumbai-region ticket can be assigned to a Delhi-region area admin (and they then see that ticket’s customer thread via assignee scope).
- **Fix later (product):** Decide whether assignment should be restricted to same-region admins, or cross-region assignment is intentional; if restricted, validate assignee against ticket geo (or coverage overlap).

## Admin Support: no assignment audit trail
- **Status:** Open — logged 14-Jul-2026; deferred from assignment verify.
- **Symptom:** `SupportTicket.assigned_to` is a single FK overwrite; no log of who assigned, when, or previous assignee.
- **Impact:** Cannot reconstruct assignment history for disputes/compliance; only `updated_at` + in-app notification on assign.
- **Fix later:** Assignment history model (or events) written on assign/unassign/reassign; expose on ticket detail.

## Admin Support: deactivated assignee not checked on assign PATCH
- **Status:** Open — logged 14-Jul-2026; deferred from assignment verify.
- **Symptom:** Assign target filter is role ∈ {super, area} only — does not require `is_active=True`. Deactivating an assignee leaves the FK set (`SET_NULL` only on user delete).
- **Impact:** Ticket can look orphaned (assigned to inactive admin who cannot log in) until a super reassigns; API can also assign to an already-inactive admin.
- **Fix later:** Require `is_active=True` on assign; optionally auto-unassign or flag tickets when assignee is deactivated.

## Admin Support: assignment notification is in-app only
- **Status:** Open — logged 14-Jul-2026; deferred from assignment verify.
- **Symptom:** On assign, creates `Notification` only (title “Support ticket assigned”). No email/push. Reuses `Notification` type `RESERVATION_UPDATE`.
- **Impact:** Assignees may miss new tickets if they don’t watch in-app bell; wrong type enum pollutes notification filtering.
- **Fix later:** Dedicated notification type + optional email/push when product wants it.

## Owner Settlements: automation BLOCKED on RazorpayX
- **Status:** Blocked — logged 14-Jul-2026 after Analytics/Reviews/Settlements STEP 0; **no owner STEP 1** until RazorpayX lands (Financials & Settlements / Payouts & Settlement Automation).
- **Symptom:** Owner settlement ledger + bank details work read-only today; payouts are super-admin **manual mark-paid only** (UTR entered by admin). **Automated Razorpay X payouts are not implemented** — no `RAZORPAYX_*` env vars, no Contacts/Fund Accounts/Payouts API code, no payout-status webhooks.
- **Impact:** Building owner automation UI now would guess at an interface that does not exist yet. Mark-paid requires verified `PayoutBankDetail` but still does not move money via Razorpay.
- **Needed for automation:** Razorpay X account; payout API integration (create contact / fund account / initiate payout); webhook for payout status confirmation (processed / failed / reversed) to update settlement status instead of manual mark-paid.
- **Hook-in when RazorpayX lands:** Keep using `OwnerSettlements.tsx` status display + `OwnerPayoutBankView` / owner payout-bank APIs (already work read-only). Backend should trigger real payouts and update settlement status automatically instead of manual mark-paid — owner UI should then reflect paid/failed without new invent-from-scratch screens.

## Table QR order track: static printed token (accepted residual risk)
- **Status:** Documented decision — logged 29-Jul-2026 after public-track auth lockdown.
- **Symptom:** `Table.qr_token` is a random UUID (`uuid.uuid4`) but **static for the physical table** (printed QR). It is not rotated per dine-in session.
- **Mitigation shipped:** `GET /api/table/<token>/orders/<order_number>/` binds order to that table’s branch + `table_number` + dine-in, and only returns **in-progress** statuses (pending→ready_for_pickup). Completed/cancelled/historical orders → 404.
- **Residual risk:** Anyone who knows/scans the printed QR can track an *active* order at that table until it finishes (same trust model as sitting at the table). Not equivalent to a one-time session token.
- **Fix later (if product wants):** per-occupancy session tokens, or rotate QR when table returns to available (breaks fixed printed codes unless digital QR displays are used).

## Admin Restaurants: branch-settings deep links need a destination page first
- **Status:** Open — logged 14-Jul-2026; deferred from Restaurant & Application Management STEP 1 (item 2 skipped).
- **Symptom:** Approved detail (`AdminRestaurantDetail`) lists branches display-only. Global Branches “View” links to restaurant detail. There is **no** admin branch-settings route — branch settings live under owner panel (`/restaurant-panel/branches/:id/edit`, `branchSettingsApi`).
- **Impact:** Cannot “just fix the link target” for admin; deep links have nowhere useful to go.
- **Fix later:** Build admin branch-settings (or read-only branch ops) page scoped via `get_restaurant_queryset_for_admin` / branch helpers, then wire links from detail + global list. **Rough estimate: 1–2+ days** (new page + APIs/permissions), not polish.

## Admin Restaurants: tabbed approved-restaurant detail hub
- **Status:** Open — logged 14-Jul-2026; deferred from STEP 1 (bigger than polish).
- **Symptom:** `AdminRestaurantDetail` is a single scroll snapshot (overview / branches / menu names / orders / staff) — no Overview/Branches/Menu/Docs tabs.
- **Impact:** Ops feel fragmented vs pending application drawer; admins jump to Branch Menus / Catalog / list for related work.
- **Fix later:** Tabbed shell on same detail route; keep area-admin scoping on all tab data loaders. **Rough estimate: ~1 day**.

## Admin Restaurants: docs/bank on approved detail
- **Status:** Open — logged 14-Jul-2026; deferred from STEP 1.
- **Symptom:** Documents & bank appear on pending review (`ApplicationReadOnlyPanel`) but not on approved `AdminRestaurantDetail`.
- **Impact:** Admins must hunt application/pending UX or other screens to re-check KYC/bank after approval.
- **Fix later:** Reuse read-only application sections on approved detail (or dedicated Docs tab). **Rough estimate: ~0.5–1 day**.

## Admin Restaurants: suspended restaurants richer view
- **Status:** Open — logged 14-Jul-2026; deferred from STEP 1.
- **Symptom:** Suspended is a status filter on All list only; detail has no suspended-specific context (why suspended, reactivation cues beyond Activate button shipped on detail).
- **Impact:** Weak ops UX for investigating / reactivating suspended partners.
- **Fix later:** Dedicated filter tab or suspended detail extras (reason/audit if available). **Rough estimate: ~0.5–1 day** (more if audit trail must be built first).

## Delivery Ordering: Live agent GPS map (greenfield module)
- **Status:** Open — logged 14-Jul-2026; **do not polish** — full feature build, deferred from Delivery Ordering STEP 1.
- **Symptom:** `OrderTracking.tsx` / `OrderDetail.tsx` show “Live map tracking coming soon” placeholder only. No agent lat/lng model, no location POST API, no `/ws/...` agent-location channel (order WS is status-only).
- **Scope when prioritized:** (1) agent app location capture + persist, (2) new WebSocket (or poll) fan-out for assignee tracking, (3) customer map + agent marker on tracking screen. Leave placeholder as-is until then.
- **Rough estimate: 1.5–2 full days** (not a hours-scale polish item). Depends on map SDK choice + agent app FE work.

## Delivery zone geofencing: coords-missing fallback = city-only (Option A)
- **Status:** Decided — logged 14-Jul-2026; intentionally leave as-is for launch.
- **Decision:** When branch or address lat/lng is missing, keep **city-only** matching (Option A). Do **not** hard-fail until coords are set (Option B deferred).
- **Revisit:** Post-launch Option B once more branches have pinned locations on the map / owner branch form.
- **Note:** FE radius check still applies whenever both sides have coordinates (mirrors BE).
- **Local DB snapshot (14-Jul-2026):** active branches on approved+active restaurants = **9**; missing lat **and** lng = **9 (100%)**; with both coords = **0**. Radius geofence is effectively inactive until owners pin locations.

## Delivery zone geofencing: radius data is empty for all live branches
- **Status:** Open — logged 14-Jul-2026; **not urgent for launch** (Option A city-only fallback covers it), but should be addressed post-launch.
- **Symptom:** Branch lat/lng fields were added in migration `0071` (~Jul 7), after all 9 currently active branches were created. The fields are optional and not required on branch create/edit, and the partner registration form’s map picker (`Step1RestaurantInfo` / `LocationMap`) collects coordinates but never copies them onto the Branch record on approval. Result: **0 of 9** live branches have coordinates, so radius-based geofencing never actually runs — only city-name matching is active.
- **Impact:** Delivery zone enforcement is currently weaker than intended platform-wide, not a bug in the zone-check code itself.
- **Fix later (two options, pick one post-launch; ideally both):**
  1. Copy lat/lng from the registration application’s LocationMap step onto the Branch record automatically when a restaurant is approved (fixes future onboarding).
  2. Prompt/require existing owners to pin their branch location via Branches → Edit → Location & delivery area (fixes existing 9 branches).

## Analytics & Platform Settings: which additional PlatformSettings fields (if any)?
- **Status:** Open product question — logged 14-Jul-2026; do **not** invent fields without a defined list.
- **Symptom:** Tracker historically said “more platform config fields,” but `AdminSettings` already exposes all `PlatformSettings` model fields. Some (`default_delivery_fee`, `min_order_amount`, `gst_percent`, service feature flags) appear unused by order/checkout runtime today.
- **Impact:** Speculative new fields risk unused UI and wasted sprint time; dead existing fields may still confuse ops.
- **Decide later:** Product to list concrete fields needed (or mark unused ones as deprecate/wire-up). No engineering until that list exists.
- **Done this STEP 1:** Analytics custom-range `from > to` FE guard; `PlatformSettingsSerializer` + `SuperadminPricingConfigSerializer` basic numeric range validation.

## Shared TKW- sequence for takeaway, dine-in table, POS, kiosk, DT
- **Status:** RESOLVED / NOT-A-RISK — verified 30-Jul-2026.
- **Note:** Shared sequence is intentional design (one continuous kitchen ticket numbering per branch across all order channels). Protected by SELECT FOR UPDATE row locking, atomic increment, retry-on-conflict, and a global unique constraint on `Order.order_number` as a hard backstop. Confirmed safe under concurrent load testing across mixed channels. No action needed.
- **Files:** `takeaway_services.py` (`generate_takeaway_order_number`); callers in table/POS/kiosk/DT create paths.

## Checkout payments: RAZORPAY_WEBHOOK_SECRET missing from .env.example; reconcile cron not wired
- **Status:** RESOLVED / OUTDATED — verified 30-Jul-2026 — both concerns are already addressed. (1) `.env.example` now documents `RAZORPAY_WEBHOOK_SECRET` with a fail-closed warning. (2) Webhook signature verification is enforced and fails closed (rejects with HTTP 400) when the secret is unset — no forged "payment succeeded" webhook can be silently accepted. (3) `reconcile_checkout_payments` cron is already wired in `deploy/crontab` (`*/15` min) with an install script and docs. Remaining action, if any, is purely operational: confirm `install-crontab.sh` has actually been run on the production VPS, and set the real `RAZORPAY_WEBHOOK_SECRET` value in production `.env` (not `.env.example`) before going live. No code changes needed.
- **Files:** `rb-backend/.env.example`; `deploy/crontab`; `deploy/scripts/install-crontab.sh`; `rb/kiosk_razorpay.py` (`verify_razorpay_webhook_signature`).

## Legacy GET /api/orders/ prefetch but no pagination
- **Status:** RESOLVED / OUTDATED — verified 30-Jul-2026 — pagination was already added to `OrderListView` (default `page_size=20`, hard cap 100), with Deprecation and Link/successor-version headers pointing to the newer `/api/orders/my/` endpoint. Current frontend UI (Order History, Reviews, Order Detail) already exclusively uses `/api/orders/my/` — this legacy endpoint is effectively unused/dead code today, kept only for potential external/older clients. No unbounded performance risk exists. Optional future cleanup: fully remove `OrderListView`/`orderApi.list` once confirmed no external clients depend on it — not required to close this risk item.
- **Files:** `rb/customer_views.py` (`OrderListView`); `rb-frontend/src/services/customerApi.ts` (`orderApi.list`).

## SaasLiveOpsGuard passes through when restaurantId missing
- **Status:** RESOLVED / OUTDATED — verified 30-Jul-2026 — the guard does not fail open. When `restaurantId` is missing for an owner, it correctly blocks with a "Select a restaurant" UI rather than rendering children (confirmed via `SaasLiveOpsGuard.tsx` code and a dedicated test: "blocks owner when restaurantId is missing"). Additionally, even in a hypothetical bypass, the backend independently enforces live-ops subscription status on all relevant APIs (Live Orders, KDS, POS) via `IsBranchStaffOrOwnerForOrders`/`IsBranchStaffOrOwnerForKds` checking `restaurant_saas_live_ops_allowed`, confirmed with passing tests for past_due/cancelled/pending_activation states returning 403. No unauthorized access possible via this path, frontend or backend. No code changes needed.
- **Files:** `rb-frontend/src/components/auth/SaasLiveOpsGuard.tsx`; `rb/restaurant_permissions.py`.

## Cron: reconcile_checkout_payments + generate_weekly_settlements
- **Status:** Documented — both management commands exist in-repo and are wired in `deploy/crontab` + `docs/DEPLOY_HOSTINGER.md` (30-Jul-2026).
- **Commands:**
  - `rb/management/commands/reconcile_checkout_payments.py` — every 15 min; syncs stuck checkout sessions via Razorpay and fulfills orders. **Requires Razorpay keys** (`RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET`) to do real work; if unset, logs a warning and skips (does not fail silently).
  - `rb/management/commands/generate_weekly_settlements.py` — Monday 03:00 with `--previous-week`; calls `generate_weekly_settlements_for_all` for active restaurants/branches. Ledger only (no Razorpay X autopayout).
- **Ops:** Confirm `install-crontab.sh` has been run on the VPS. No pager/Slack for failed cron yet — log files only.

## Checkout payments: Razorpay refund API for paid-but-cancelled orders
- **Status:** Open — logged 14-Jul-2026; deferred — bigger than visibility work.
- **Symptom:** Cancel/reject flips order status only; `payment_status` can stay `paid`; no Razorpay `/refunds` call; `PaymentStatus.REFUNDED` unused for money movement. Applies to **customer checkout, kiosk-placed orders, and POS/bill collections** — none have automated Razorpay refund today.
- **Impact:** Captured money not returned automatically when order/bill is cancelled/rejected after pay; ops must refund in Razorpay dashboard until API exists.
- **Fix later:** Integrate Razorpay refund (full + optional partial) across cancel/reject (+ POS void if needed) + admin action; flip `payment_status` / bill state to refunded. **Rough estimate: ~1–1.5 days**.
- **Visibility now:** Django admin proxies — “Paid sessions (no order)”, “Paid kiosk sessions (no order)”, and “Paid orders cancelled/rejected” (read-only).

## Checkout payments: razorpay_payment_id uniqueness hardening
- **Status:** Open — logged 14-Jul-2026; not urgent (session lock + order idempotency_key already prevent double fulfill).
- **Symptom:** `CustomerCheckoutPaymentSession.razorpay_payment_id` (and order_id) are blankable CharFields with **no** unique constraint; no webhook event-id ledger.
- **Impact:** Defense-in-depth gap only under unusual retries; practical double-order risk already low.
- **Fix later:** Unique constraint on non-blank `razorpay_payment_id` (partial unique / careful backfill) and/or processed webhook event table.

## Settlement commission vs Financials GMV commission (intentional divergence)
- **Status:** Noted — product review 14-Jul-2026; not a bug.
- **Symptom:** Settlement commission and Financials GMV commission use different rate concepts (flat restaurant rate vs per-service PlatformSettings rate) — intentional per product review on 14-Jul-2026, not a bug, but worth revisiting if these need to reconcile in the future.
- **Impact:** Settlements can disagree with Financials commission totals for the same GMV window; expected until product asks them to align.
- **Fix later:** Revisit only if ops/finance need one reconciled number (Option C).

## Admin Settlements: Hold + Unhold UI wiring
- **Status:** Open — logged 14-Jul-2026; deferred from Financials & Settlements STEP 1.
- **Symptom:** Hold API exists (`POST /api/admin/restaurant-settlements/<id>/hold/`) and unused client helpers live in `adminSettlementsApi.ts`, but live `AdminSettlements.tsx` has no Hold/Unhold actions (only generate + mark-paid). No unhold endpoint either.
- **Impact:** Ops cannot put settlements on hold from the product UI; on-hold rows (if set via API) cannot be released or marked paid from UI.
- **Fix later:** Wire Hold (+ Unhold or release-to-pending) into AdminSettlements; prefer `/api/admin/settlements/` consistent paths. Rough estimate: ~2–4h.

## Admin Settlements: dead adminSettlementsApi cleanup
- **Status:** Open — logged 14-Jul-2026; deferred (cleanup only).
- **Symptom:** `rb-frontend/src/services/adminSettlementsApi.ts` (approve/hold against `/api/admin/restaurant-settlements/`) is unused — live UI uses `settlementApi.ts`.
- **Impact:** Dead code + dual API surfaces confuse future work.
- **Fix later:** Delete unused client (and optionally retire duplicate approve/hold endpoints once Hold UI uses one path).

## Restaurant page ?mode= bypasses mode-switch cart guard
- **Status:** Open — logged 17-Jul-2026; out of scope for original QA hub-switch cases.
- **Symptom:** Restaurant page `?mode=` query param switches are not covered by the mode-switch cart guard (only hub-level navigation is) — cart can carry across via this path until the add-to-cart restaurant guard catches it.
- **Impact:** Customer can change service mode on a restaurant URL without the clear-cart confirm shown on Delivery/Takeaway/Drive-through/Dine-in hub switches; may confuse if they expect the same prompt.
- **Fix later:** Review whether `?mode=` changes should also go through `useModeSwitchGuard` / clear-cart confirm, or document as intentional until product decides.

## Dish search: multi-word non-contiguous queries
- **Status:** Open — logged 17-Jul-2026; not urgent pending QA retest.
- **Symptom:** Dish search doesn't handle multi-word non-contiguous queries (e.g. `bbq pizza` fails to match `BBQ Chicken Pizza` because `menu_search.py`'s `icontains` treats the whole query as one substring, no per-word tokenization). Restaurant search already handles this correctly via FULLTEXT per-token matching (`public_api/search.py`) — dish search could use the same approach.
- **Impact:** Multi-keyword dish queries that skip middle words return empty dish results even when a relevant item exists.
- **Note:** Not confirmed as the original QA bug (CUS-DISC-B03), which doesn't reproduce with single-word partials like `chicken` or `bbq` — recommend QA retest with those exact terms before treating this as urgent.
- **Fix later:** Align dish search with restaurant FULLTEXT/per-token matching (or equivalent tokenized AND/OR) if product wants multi-word dish discovery.

## Walk-in queue: "your turn" SMS deferred (not a quick stopgap)
- **Status:** Intentionally deferred — logged 22-Jul-2026; do **not** spike as walk-in-only SMS.
- **Decision:** Walk-in queue "your turn" SMS is intentionally deferred, not a quick stopgap. Code hook is small (~half day) but real India SMS requires DLT registration + approved sender/template + compliance setup (days-to-weeks), so it should be built as part of the full **Push & SMS Notifications** module rather than as a one-off walk-in-only spike.
- **Current stopgaps (shipped):** status-page sound + visual flash + browser Notification API cover the "tab open but not watching" case.
- **Still uncovered until real SMS/push:** guest fully closed the browser / left the site.
- **Fix later:** Implement transactional "table ready" SMS (and/or push) inside the Push & SMS Notifications module, hooked at staff `call` / `merge_and_call`.

## OrderTracking/OrderDetail restaurant image fallback polish
- **Status:** Open — cosmetic only; logged 22-Jul-2026 after QA on `/order-tracking/:orderNumber`. **Not a bug, not urgent.**
- **Symptom:** When a restaurant has no logo, `OrderTracking.tsx` / `OrderDetail.tsx` show a 🍽️ emoji in an orange box. Looks sparse/generic; QA mistook restaurant-hero + missing logo for a missing item image/name (item names correctly live in Order summary; same pattern as OrderDetail, unlike OrderHistory’s item-first cards).
- **Fix later:** Consider a stronger visual fallback (e.g. restaurant initial letter on a branded background) if this comes up again in QA or user feedback.

## Cart tax preview vs place-order discount
- **Status:** Open — logged 22-Jul-2026 after order-summary pricing audit. **Not a charge bug, not urgent.**
- **Symptom:** Cart tax preview doesn't include discount before place-order, so cart preview total can differ slightly from checkout confirmation until place-order completes — preview-vs-final display inconsistency.
- **Fix later:** Clarify with better copy and/or recalculate preview tax with discount applied.

## Order summary display rounding inconsistency
- **Status:** Open — logged 22-Jul-2026 after order-summary pricing audit. Cosmetic only.
- **Symptom:** Cart/Checkout/Tracking/Detail rounding is inconsistent between `.toFixed(0)` and `.toFixed(2)` / `formatMoneyAmount` depending on the surface.
- **Fix later:** Standardize to one rounding convention across all order summary displays for visual consistency.

## Waiter table routing (Phase B/C)
- **Status:** Open — scoped future feature; logged 22-Jul-2026. **Not urgent.** Phase A (“My tables” floor filter) shipped separately.
- **Blocked on product + data model:** requires (a) adding a real `Order.table` FK or snapshotting `assigned_waiter` at order placement instead of relying on `table_number` string matching, (b) a product decision on who sees/gets notified for orders on **UNASSIGNED** tables (all staff? managers only?), (c) then wiring new-order notifications to the specific waiter’s `User` via the existing in-app `Notification` model.
- **True live push** (not just in-app bell) would need per-user WebSocket rooms or FCM — both greenfield.
- **Estimate:** multi-day, not a quick add — don’t build until Order–Table FK exists and unassigned-table policy is decided.

## Call Waiter (customer table QR → staff)
- **Status:** **Done** (22-Jul-2026) — Stages 1–3 complete; no further stages. Public call API + customer button + staff shell toast/chime/persistent banner with ack + reconnect recovery. Ping API left as debug-only.
- **Product rules:** tap Call Waiter → resolve `Table.assigned_waiter` → that staff user’s `User`; **unassigned** tables → floor managers + always Notification for restaurant **owner**. Real-time toast + sound + persistent-until-acknowledged banner on **any** staff-app page. Ack = mark Notification read. Cooldown 60s/table.
- **Cooldown storage note:** Call Waiter cooldown uses FileBasedCache (`django_cache` on disk), which works correctly on the current single-host deployment but will NOT work correctly if ReserveBites ever moves to multi-instance/horizontally-scaled hosting (each instance would have its own disk cache, so cooldown wouldn't be shared). If deployment ever changes to multiple servers/containers, switch cooldown storage to a DB timestamp field or a shared cache backend (Redis, already configured for Channels, could be reused for this too) before that migration.
- **Residual:** `notified_user_count: 0` is unreachable in practice (`Restaurant.owner` is a required FK) — defensive log only; no customer false-success handling needed.
- **Known limitations (accepted, not open bugs):**
  - Owner-only accounts get an in-app Notification for unassigned calls but no staff-shell toast/banner — owners use their own panel; out of scope for this feature.
  - Browser autoplay may silence the **first** chime until the staff tab has had a user gesture (click/tap). Natural staff navigation usually unlocks audio; optional future mitigation is an early shell interaction, not urgent.

## Phone number storage inconsistency (customer)
- **Status:** Open — logged 23-Jul-2026 after Edit Profile validation (no fix yet).
- **Phone number storage inconsistency:** signup stores phone with +91 prefix, but editing profile normalizes it to bare 10 digits — creates inconsistent format across customer records (some +91-prefixed, some bare, depending on whether they've ever edited their profile). Not currently breaking anything (auth is email-based, offer matching already normalizes to last-10-digits), but should be standardized before building real SMS infrastructure (Push & SMS Notifications module), since SMS providers typically expect consistent E.164 format. Fix: either always store bare 10-digit (simplest, matches current edit-save behavior) or always store +91-prefixed (E.164, better if SMS is coming) — decide before that module, then run a one-time migration to normalize all existing records to the chosen format.

## Merged tables with mixed waiter assignments
- **Status:** Done — ANY-member rule implemented 30-Jul-2026.
- **What happens today:** Merge does **not** unify or clear `assigned_waiter`. Status updates on any member apply to the **whole group**. Waiter service permission (`deny_unless_can_service_table` / FE `canServiceTable`) allows a waiter assigned to **ANY** table in the merge group to service the whole group. `assigned_to_me` list expands to full merge groups. After split, checks revert to per-table assignment.
- **Why edge-case:** Merge/split are manager-only; typical flow is merge free tables for a party then assign **one** waiter (or assign before seating). Mixed assignments after merge usually means incomplete manager cleanup, not a normal dual-waiter party model.
- **Decided rule:** **ANY-member** — a waiter assigned to **ANY** table in a merged group may service the whole group, not just the primary.
- **Implemented in:** `rb/restaurant_permissions.py` (`deny_unless_can_service_table`), `rb/table_views.py` (`assigned_to_me` expansion), `RestaurantStaffTables.tsx` (`canServiceTable`).

## Assign Waiter: waiter-level-only restriction
- **Status:** Done — logged 22-Jul-2026. Dropdown + assign-waiter API now only allow waiter-level staff (managers / kitchen / owners excluded; FE list filtered via API, BE rejects non-waiter assigns).
- **Residual note:** Any table **previously** assigned to a manager-level staff member before this fix **keeps** that assignment until a manager manually clears/reassigns it — **not** auto-cleaned. Low risk; likely only test/demo data.

## Customer address: Home/Work uniqueness is app-level only
- **Status:** Open (known limitation) — logged 23-Jul-2026 after Home/Work uniqueness + Other nickname work. No code change needed now.
- **Home/Work address uniqueness** is enforced at the application/serializer level only, not with a DB unique constraint on `(user, label)`. Low risk at current scale, but a race condition (e.g. rapid double-submit or two simultaneous requests) could theoretically create two Home/Work addresses. Consider adding a DB-level unique constraint later for stronger guarantees, alongside a data-cleanup migration for any legacy duplicates that exist by then.
- **Also:** legacy Other-type addresses saved before this fix still show generic "Other" text until the customer edits them to add a nickname — expected, not a bug, consistent with the grandfather approach used elsewhere.

## Branch address: city/state/pincode geo validation (legacy grandfather)
- **Status:** Noted — logged 05-Aug-2026 after pincode↔state cross-validation shipped (`rb/india_pincode_lookup.py`, Owner Branch Address step).
- **API behavior:** Geo mismatch is enforced only when a create/update **touches** `city` / `state` / `pincode`. Unrelated patches (name, hours, map coords, warehouse flag, etc.) do **not** re-validate existing postal fields — same grandfather spirit as customer address “legacy row can still be edited” for non-address changes.
- **Owner edit form:** Save always sends the full branch payload (including address) and validates the Address step, so the next full Save after opening Edit can surface a mismatch. Opening Edit also auto-fills City/State from a successful pincode lookup, which usually soft-corrects bad data before save.
- **Acceptable outcome:** No silent rewrite of live branch rows; fix-on-next-address-edit (or soft autofill). Optional later: one-off admin report of branches whose stored state ≠ postal lookup for pincode — not required now.
- **Test:** `test_legacy_mismatched_branch_allows_unrelated_patch` in `rb/tests_india_pincode_lookup.py`.

## Walk-in queue: "find my spot" phone recovery (deferred)
- **Status:** Open — deferred; logged 27-Jul-2026. **NOT built.** Lower priority; not urgent.
- **Walk-in queue "find my spot" recovery flow (phone number lookup):** NOT built, deferred. Scope: new public endpoint `POST /api/walkin/<branch_id>/find/` with exact phone match, branch-scoped, generic 404 (no existence leak), rate-limited (5–10/min per IP), returns token only for waiting/called status. Estimate ~0.5–1 day. Covers the edge case where a guest loses their status link (cleared browser data, different device, or past the 4-hour QR-resume window). The misleading "keep page open" copy has already been fixed, which resolves the main QA-reported confusion; this recovery flow is a smaller, lower-priority follow-up, not urgent.

## Walk-in queue: schedule expire_stale_walkin_entries via cron
- **Status:** Resolved — 29-Jul-2026.
- **Was:** Walk-in queue auto-expiry (`expire_stale_walkin_entries`) only ran when a branch's queue GET/join endpoints were hit, so quiet branches could accumulate stale waiting/called entries overnight.
- **Fix:** Primary trigger is cron every 5 minutes: `manage.py expire_stale_walkin_entries` (documented in `docs/DEPLOY_HOSTINGER.md`). Inline expire calls on queue join/list remain as a safety net. Legacy alias `expire_stale_walkin_queue` still works.
- **Deploy note:** Add the `*/5` cron on production; without it, expiry still depends on API traffic.

## UTC vs IST timezone bug in date filtering (remaining call sites)
- **Status:** Resolved — 29-Jul-2026.
- **Was:** Loyalty, delivery earnings, drive-through completed queue, admin dashboard, and admin restaurant “today” counters used `timezone.localdate()` / `created_at__date` against Django `TIME_ZONE='UTC'`, so IST evenings after 18:30 rolled to the next UTC day.
- **Fix:** Switched those call sites to `rb.business_timezone` (`business_localdate` + half-open IST day bounds / `TruncDate(..., tzinfo=BUSINESS_TZ)`). Previously fixed: Owner Pickup, Inventory History, Admin Orders, Admin Analytics.
- **Note:** `timezone.localdate()` alone is **not** sufficient while `TIME_ZONE` remains UTC.

## Offer validate endpoint quantity fix (offer eligibility)
- **Status:** Noted — logged 07-Aug-2026 after cart BOGO eligibility contradiction fix. **No code change needed now.**
- **Current fix:** Frontend clients expand `menuItemIds` by quantity before calling the validate API (`expandMenuItemIdsByQuantity` — one ID per unit). Cart, RestaurantDetail, Kiosk, and POS are all updated.
- **Risk for future clients:** Any new client (e.g. mobile app, external API integration) that sends **one ID per cart line** instead of **one ID per unit** will silently undercount quantities again, causing the same “red banner contradicts green checkmark” bug to reappear.
- **Longer-term (not urgent):** Make the backend validate endpoint properly read actual quantities (either from a dedicated `quantities` param or by loading real cart state) instead of relying on every client correctly expanding IDs. More robust, but requires reworking the validate contract.
