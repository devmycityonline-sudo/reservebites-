# ReserveBites — Complete Screen Flow Guide

Generated: 2026-08-08T06:39:44.154Z

Base URL: `http://localhost:8080`

## Credentials used

| Role | Login |
|---|---|
| Super Admin | vanjaragargi@gmail.com (OTP `123456`) |
| Restaurant Admin / Owner | mairusharma05@gmail.com (OTP `123456`) |
| Customer | vanjaragargi3@gmail.com (OTP `123456`) |
| Delivery Agent | presharma293@gmail.com (OTP `123456`) — from DB |
| Staff / POS / KDS | username `ss_pos` / password `Staff@123456` @ `bitess-1/paldi-branch-14` (also `ss_manager`, `ss_kitchen`) |

## How to use

Screens are ordered **module → flow**. Each entry shows route, role, what it does, and the screenshot.

Re-run: `node capture.mjs` (full) or `node capture-resume.mjs` (remaining).

---

## Public Home

### Flow: Guest browse

#### 01-home — Customer home — modes, offers, featured restaurants

- **Route:** `/`
- **Role:** `public`
- **Screenshot file:** `screenshots/01-Public-Home/01-home.png`

![01-home](screenshots/01-Public-Home/01-home.png)

#### 02-restaurants-listing — Browse all restaurants with filters

- **Route:** `/restaurants`
- **Role:** `public`
- **Screenshot file:** `screenshots/01-Public-Home/02-restaurants-listing.png`

![02-restaurants-listing](screenshots/01-Public-Home/02-restaurants-listing.png)

#### 03-delivery-mode — Delivery mode marketplace — dishes, offers, restaurants

- **Route:** `/delivery`
- **Role:** `public`
- **Screenshot file:** `screenshots/01-Public-Home/03-delivery-mode.png`

![03-delivery-mode](screenshots/01-Public-Home/03-delivery-mode.png)

#### 04-takeaway-mode — Takeaway mode restaurant discovery

- **Route:** `/takeaway`
- **Role:** `public`
- **Screenshot file:** `screenshots/01-Public-Home/04-takeaway-mode.png`

![04-takeaway-mode](screenshots/01-Public-Home/04-takeaway-mode.png)

#### 05-dine-in-mode — Dine-in mode discovery and collections

- **Route:** `/dine-in`
- **Role:** `public`
- **Screenshot file:** `screenshots/01-Public-Home/05-dine-in-mode.png`

![05-dine-in-mode](screenshots/01-Public-Home/05-dine-in-mode.png)

#### 06-drive-through-mode — Drive-through mode discovery

- **Route:** `/drive-through`
- **Role:** `public`
- **Screenshot file:** `screenshots/01-Public-Home/06-drive-through-mode.png`

![06-drive-through-mode](screenshots/01-Public-Home/06-drive-through-mode.png)

#### 07-offers — Marketplace-wide offers page

- **Route:** `/offers`
- **Role:** `public`
- **Screenshot file:** `screenshots/01-Public-Home/07-offers.png`

![07-offers](screenshots/01-Public-Home/07-offers.png)

#### 08-search — Global search for restaurants and dishes

- **Route:** `/search`
- **Role:** `public`
- **Screenshot file:** `screenshots/01-Public-Home/08-search.png`

![08-search](screenshots/01-Public-Home/08-search.png)

#### 09-about — About ReserveBites

- **Route:** `/about`
- **Role:** `public`
- **Screenshot file:** `screenshots/01-Public-Home/09-about.png`

![09-about](screenshots/01-Public-Home/09-about.png)

#### 10-help — Help center

- **Route:** `/help`
- **Role:** `public`
- **Screenshot file:** `screenshots/01-Public-Home/10-help.png`

![10-help](screenshots/01-Public-Home/10-help.png)

#### 11-cart-guest — Cart (guest) before checkout

- **Route:** `/cart`
- **Role:** `public`
- **Screenshot file:** `screenshots/01-Public-Home/11-cart-guest.png`

![11-cart-guest](screenshots/01-Public-Home/11-cart-guest.png)

### Flow: Restaurant detail

#### 12-restaurant-detail-dinein — Restaurant detail — dine-in menu browse + book table

- **Route:** `/restaurant/bitess-1?mode=dine-in`
- **Role:** `public`
- **Screenshot file:** `screenshots/01-Public-Home/12-restaurant-detail-dinein.png`

![12-restaurant-detail-dinein](screenshots/01-Public-Home/12-restaurant-detail-dinein.png)

#### 13-restaurant-detail-delivery — Restaurant detail — delivery menu and order

- **Route:** `/restaurant/bitess-1?mode=delivery`
- **Role:** `public`
- **Screenshot file:** `screenshots/01-Public-Home/13-restaurant-detail-delivery.png`

![13-restaurant-detail-delivery](screenshots/01-Public-Home/13-restaurant-detail-delivery.png)

#### 14-restaurant-reserve — Table reservation booking flow entry

- **Route:** `/restaurant/bitess-1/reserve`
- **Role:** `public`
- **Screenshot file:** `screenshots/01-Public-Home/14-restaurant-reserve.png`

![14-restaurant-reserve](screenshots/01-Public-Home/14-restaurant-reserve.png)

### Flow: Partner marketing

#### 15-partner-landing — Restaurant partner landing — how it works, what you get

- **Route:** `/restaurant`
- **Role:** `public`
- **Screenshot file:** `screenshots/01-Public-Home/15-partner-landing.png`

![15-partner-landing](screenshots/01-Public-Home/15-partner-landing.png)

#### 16-partner-register — Restaurant partner registration application

- **Route:** `/restaurant/register`
- **Role:** `public`
- **Screenshot file:** `screenshots/01-Public-Home/16-partner-register.png`

![16-partner-register](screenshots/01-Public-Home/16-partner-register.png)

#### 17-partner-login — Restaurant owner OTP login

- **Route:** `/restaurant/login`
- **Role:** `public`
- **Screenshot file:** `screenshots/01-Public-Home/17-partner-login.png`

![17-partner-login](screenshots/01-Public-Home/17-partner-login.png)

### Flow: Auth portals

#### 18-admin-login — Super admin / area admin OTP login

- **Route:** `/admin/login`
- **Role:** `public`
- **Screenshot file:** `screenshots/01-Public-Home/18-admin-login.png`

![18-admin-login](screenshots/01-Public-Home/18-admin-login.png)

#### 19-delivery-agent-landing — Delivery agent marketing / portal landing

- **Route:** `/delivery-agent`
- **Role:** `public`
- **Screenshot file:** `screenshots/01-Public-Home/19-delivery-agent-landing.png`

![19-delivery-agent-landing](screenshots/01-Public-Home/19-delivery-agent-landing.png)

#### 20-delivery-agent-login — Delivery agent email OTP login

- **Route:** `/delivery-agent/login`
- **Role:** `public`
- **Screenshot file:** `screenshots/01-Public-Home/20-delivery-agent-login.png`

![20-delivery-agent-login](screenshots/01-Public-Home/20-delivery-agent-login.png)

#### 21-delivery-agent-register — Delivery agent registration

- **Route:** `/delivery-agent/register`
- **Role:** `public`
- **Screenshot file:** `screenshots/01-Public-Home/21-delivery-agent-register.png`

![21-delivery-agent-register](screenshots/01-Public-Home/21-delivery-agent-register.png)

#### 22-staff-login — Staff / POS / KDS username-password login for branch

- **Route:** `/restaurant-staff/bitess-1/paldi-branch-14/login`
- **Role:** `public`
- **Screenshot file:** `screenshots/01-Public-Home/22-staff-login.png`

![22-staff-login](screenshots/01-Public-Home/22-staff-login.png)

### Flow: Kiosk

#### 23-kiosk-setup — Kiosk device setup / pairing

- **Route:** `/kiosk/setup`
- **Role:** `public`
- **Screenshot file:** `screenshots/01-Public-Home/23-kiosk-setup.png`

![23-kiosk-setup](screenshots/01-Public-Home/23-kiosk-setup.png)

---

## Customer

### Flow: Account

#### 01-profile — Customer profile, addresses, preferences

- **Route:** `/profile`
- **Role:** `customer`
- **Screenshot file:** `screenshots/02-Customer/01-profile.png`

![01-profile](screenshots/02-Customer/01-profile.png)

#### 02-orders — Order history list

- **Route:** `/orders`
- **Role:** `customer`
- **Screenshot file:** `screenshots/02-Customer/02-orders.png`

![02-orders](screenshots/02-Customer/02-orders.png)

#### 03-reservations — My table reservations

- **Route:** `/reservations`
- **Role:** `customer`
- **Screenshot file:** `screenshots/02-Customer/03-reservations.png`

![03-reservations](screenshots/02-Customer/03-reservations.png)

#### 04-reviews — My reviews

- **Route:** `/reviews`
- **Role:** `customer`
- **Screenshot file:** `screenshots/02-Customer/04-reviews.png`

![04-reviews](screenshots/02-Customer/04-reviews.png)

#### 05-saved — Saved / favourite restaurants

- **Route:** `/saved`
- **Role:** `customer`
- **Screenshot file:** `screenshots/02-Customer/05-saved.png`

![05-saved](screenshots/02-Customer/05-saved.png)

#### 06-support-tickets — Customer support tickets

- **Route:** `/support-tickets`
- **Role:** `customer`
- **Screenshot file:** `screenshots/02-Customer/06-support-tickets.png`

![06-support-tickets](screenshots/02-Customer/06-support-tickets.png)

#### 07-checkout — Checkout — address, payment, place order

- **Route:** `/checkout`
- **Role:** `customer`
- **Screenshot file:** `screenshots/02-Customer/07-checkout.png`

![07-checkout](screenshots/02-Customer/07-checkout.png)

#### 08-onboarding — Customer onboarding preferences

- **Route:** `/onboarding`
- **Role:** `customer`
- **Screenshot file:** `screenshots/02-Customer/08-onboarding.png`

![08-onboarding](screenshots/02-Customer/08-onboarding.png)

---

## Restaurant Owner

### Flow: Dashboard

#### 01-dashboard — Owner home dashboard — KPIs and shortcuts

- **Route:** `/restaurant-panel`
- **Role:** `owner`
- **Screenshot file:** `screenshots/03-Restaurant-Owner/01-dashboard.png`

![01-dashboard](screenshots/03-Restaurant-Owner/01-dashboard.png)

### Flow: Operations

#### 02-live-orders — Live orders / KDS ops for owner

- **Route:** `/restaurant-panel/orders`
- **Role:** `owner`
- **Screenshot file:** `screenshots/03-Restaurant-Owner/02-live-orders.png`

![02-live-orders](screenshots/03-Restaurant-Owner/02-live-orders.png)

#### 03-all-orders — All orders history

- **Route:** `/restaurant-panel/orders/all`
- **Role:** `owner`
- **Screenshot file:** `screenshots/03-Restaurant-Owner/03-all-orders.png`

![03-all-orders](screenshots/03-Restaurant-Owner/03-all-orders.png)

#### 04-menu — Menu management — categories and items

- **Route:** `/restaurant-panel/menu`
- **Role:** `owner`
- **Screenshot file:** `screenshots/03-Restaurant-Owner/04-menu.png`

![04-menu](screenshots/03-Restaurant-Owner/04-menu.png)

#### 05-tables — Table / floor management

- **Route:** `/restaurant-panel/tables`
- **Role:** `owner`
- **Screenshot file:** `screenshots/03-Restaurant-Owner/05-tables.png`

![05-tables](screenshots/03-Restaurant-Owner/05-tables.png)

#### 06-walkin — Walk-in waiting queue

- **Route:** `/restaurant-panel/walkin`
- **Role:** `owner`
- **Screenshot file:** `screenshots/03-Restaurant-Owner/06-walkin.png`

![06-walkin](screenshots/03-Restaurant-Owner/06-walkin.png)

#### 07-reservations — Reservation calendar and list

- **Route:** `/restaurant-panel/reservations`
- **Role:** `owner`
- **Screenshot file:** `screenshots/03-Restaurant-Owner/07-reservations.png`

![07-reservations](screenshots/03-Restaurant-Owner/07-reservations.png)

#### 08-pickup — Takeaway / pickup orders

- **Route:** `/restaurant-panel/pickup`
- **Role:** `owner`
- **Screenshot file:** `screenshots/03-Restaurant-Owner/08-pickup.png`

![08-pickup](screenshots/03-Restaurant-Owner/08-pickup.png)

### Flow: Drive-through

#### 09-dt-settings — Drive-through settings

- **Route:** `/restaurant-panel/drive-through/settings`
- **Role:** `owner`
- **Screenshot file:** `screenshots/03-Restaurant-Owner/09-dt-settings.png`

![09-dt-settings](screenshots/03-Restaurant-Owner/09-dt-settings.png)

#### 10-dt-queue — Drive-through live queue

- **Route:** `/restaurant-panel/drive-through/queue`
- **Role:** `owner`
- **Screenshot file:** `screenshots/03-Restaurant-Owner/10-dt-queue.png`

![10-dt-queue](screenshots/03-Restaurant-Owner/10-dt-queue.png)

### Flow: Inventory

#### 11-inventory — Stock / inventory overview

- **Route:** `/restaurant-panel/inventory`
- **Role:** `owner`
- **Screenshot file:** `screenshots/03-Restaurant-Owner/11-inventory.png`

![11-inventory](screenshots/03-Restaurant-Owner/11-inventory.png)

#### 12-purchasing — Purchasing, vendors, POs

- **Route:** `/restaurant-panel/inventory/purchasing`
- **Role:** `owner`
- **Screenshot file:** `screenshots/03-Restaurant-Owner/12-purchasing.png`

![12-purchasing](screenshots/03-Restaurant-Owner/12-purchasing.png)

#### 13-transfers — Stock transfers between branches

- **Route:** `/restaurant-panel/inventory/transfers`
- **Role:** `owner`
- **Screenshot file:** `screenshots/03-Restaurant-Owner/13-transfers.png`

![13-transfers](screenshots/03-Restaurant-Owner/13-transfers.png)

#### 14-audits — Stock audits

- **Route:** `/restaurant-panel/inventory/audits`
- **Role:** `owner`
- **Screenshot file:** `screenshots/03-Restaurant-Owner/14-audits.png`

![14-audits](screenshots/03-Restaurant-Owner/14-audits.png)

### Flow: Branches-Staff

#### 15-branches — Branch / restaurant management

- **Route:** `/restaurant-panel/branches`
- **Role:** `owner`
- **Screenshot file:** `screenshots/03-Restaurant-Owner/15-branches.png`

![15-branches](screenshots/03-Restaurant-Owner/15-branches.png)

#### 16-staff — Staff management — roles, login URLs

- **Route:** `/restaurant-panel/staff`
- **Role:** `owner`
- **Screenshot file:** `screenshots/03-Restaurant-Owner/16-staff.png`

![16-staff](screenshots/03-Restaurant-Owner/16-staff.png)

#### 17-staff-add — Add new staff member

- **Route:** `/restaurant-panel/staff/add`
- **Role:** `owner`
- **Screenshot file:** `screenshots/03-Restaurant-Owner/17-staff-add.png`

![17-staff-add](screenshots/03-Restaurant-Owner/17-staff-add.png)

### Flow: Marketing

#### 18-offers — Restaurant offers management

- **Route:** `/restaurant-panel/offers`
- **Role:** `owner`
- **Screenshot file:** `screenshots/03-Restaurant-Owner/18-offers.png`

![18-offers](screenshots/03-Restaurant-Owner/18-offers.png)

#### 19-offers-new — Create new offer

- **Route:** `/restaurant-panel/offers/new`
- **Role:** `owner`
- **Screenshot file:** `screenshots/03-Restaurant-Owner/19-offers-new.png`

![19-offers-new](screenshots/03-Restaurant-Owner/19-offers-new.png)

#### 20-deals — Deals management

- **Route:** `/restaurant-panel/deals`
- **Role:** `owner`
- **Screenshot file:** `screenshots/03-Restaurant-Owner/20-deals.png`

![20-deals](screenshots/03-Restaurant-Owner/20-deals.png)

#### 21-reviews — Customer reviews moderation

- **Route:** `/restaurant-panel/reviews`
- **Role:** `owner`
- **Screenshot file:** `screenshots/03-Restaurant-Owner/21-reviews.png`

![21-reviews](screenshots/03-Restaurant-Owner/21-reviews.png)

### Flow: Business

#### 22-analytics — Analytics and reports

- **Route:** `/restaurant-panel/analytics`
- **Role:** `owner`
- **Screenshot file:** `screenshots/03-Restaurant-Owner/22-analytics.png`

![22-analytics](screenshots/03-Restaurant-Owner/22-analytics.png)

#### 23-settlements — Settlements / payouts

- **Route:** `/restaurant-panel/settlements`
- **Role:** `owner`
- **Screenshot file:** `screenshots/03-Restaurant-Owner/23-settlements.png`

![23-settlements](screenshots/03-Restaurant-Owner/23-settlements.png)

#### 24-billing — SaaS billing overview

- **Route:** `/restaurant-panel/billing`
- **Role:** `owner`
- **Screenshot file:** `screenshots/03-Restaurant-Owner/24-billing.png`

![24-billing](screenshots/03-Restaurant-Owner/24-billing.png)

#### 25-billing-plans — Subscription plans

- **Route:** `/restaurant-panel/billing/plans`
- **Role:** `owner`
- **Screenshot file:** `screenshots/03-Restaurant-Owner/25-billing-plans.png`

![25-billing-plans](screenshots/03-Restaurant-Owner/25-billing-plans.png)

#### 26-billing-addons — Branch add-ons

- **Route:** `/restaurant-panel/billing/addons`
- **Role:** `owner`
- **Screenshot file:** `screenshots/03-Restaurant-Owner/26-billing-addons.png`

![26-billing-addons](screenshots/03-Restaurant-Owner/26-billing-addons.png)

#### 27-billing-devices — Device usage / allocations

- **Route:** `/restaurant-panel/billing/devices`
- **Role:** `owner`
- **Screenshot file:** `screenshots/03-Restaurant-Owner/27-billing-devices.png`

![27-billing-devices](screenshots/03-Restaurant-Owner/27-billing-devices.png)

#### 28-billing-history — Billing history

- **Route:** `/restaurant-panel/billing/history`
- **Role:** `owner`
- **Screenshot file:** `screenshots/03-Restaurant-Owner/28-billing-history.png`

![28-billing-history](screenshots/03-Restaurant-Owner/28-billing-history.png)

### Flow: Settings

#### 29-account — Owner account details

- **Route:** `/restaurant-panel/account`
- **Role:** `owner`
- **Screenshot file:** `screenshots/03-Restaurant-Owner/29-account.png`

![29-account](screenshots/03-Restaurant-Owner/29-account.png)

#### 30-settings — Restaurant settings

- **Route:** `/restaurant-panel/settings`
- **Role:** `owner`
- **Screenshot file:** `screenshots/03-Restaurant-Owner/30-settings.png`

![30-settings](screenshots/03-Restaurant-Owner/30-settings.png)

### Flow: Menu

#### 31-add-menu-item — Add menu item form

- **Route:** `/restaurant-panel/menu/add-item`
- **Role:** `owner`
- **Screenshot file:** `screenshots/03-Restaurant-Owner/31-add-menu-item.png`

![31-add-menu-item](screenshots/03-Restaurant-Owner/31-add-menu-item.png)

### Flow: Tables

#### 32-add-table — Add table form

- **Route:** `/restaurant-panel/tables/add`
- **Role:** `owner`
- **Screenshot file:** `screenshots/03-Restaurant-Owner/32-add-table.png`

![32-add-table](screenshots/03-Restaurant-Owner/32-add-table.png)

---

## Super Admin

### Flow: Core

#### 01-dashboard — Admin dashboard overview

- **Route:** `/admin`
- **Role:** `admin`
- **Screenshot file:** `screenshots/04-Super-Admin/01-dashboard.png`

![01-dashboard](screenshots/04-Super-Admin/01-dashboard.png)

#### 02-users — Platform users management

- **Route:** `/admin/users`
- **Role:** `admin`
- **Screenshot file:** `screenshots/04-Super-Admin/02-users.png`

![02-users](screenshots/04-Super-Admin/02-users.png)

#### 03-profile — Admin profile

- **Route:** `/admin/profile`
- **Role:** `admin`
- **Screenshot file:** `screenshots/04-Super-Admin/03-profile.png`

![03-profile](screenshots/04-Super-Admin/03-profile.png)

#### 04-settings — Platform settings

- **Route:** `/admin/settings`
- **Role:** `admin`
- **Screenshot file:** `screenshots/04-Super-Admin/04-settings.png`

![04-settings](screenshots/04-Super-Admin/04-settings.png)

### Flow: Restaurants

#### 05-restaurants — All restaurants list

- **Route:** `/admin/restaurants`
- **Role:** `admin`
- **Screenshot file:** `screenshots/04-Super-Admin/05-restaurants.png`

![05-restaurants](screenshots/04-Super-Admin/05-restaurants.png)

#### 06-restaurants-pending — Pending restaurant applications

- **Route:** `/admin/restaurants/pending`
- **Role:** `admin`
- **Screenshot file:** `screenshots/04-Super-Admin/06-restaurants-pending.png`

![06-restaurants-pending](screenshots/04-Super-Admin/06-restaurants-pending.png)

#### 07-restaurants-incomplete — Incomplete registration drafts

- **Route:** `/admin/restaurants/incomplete`
- **Role:** `admin`
- **Screenshot file:** `screenshots/04-Super-Admin/07-restaurants-incomplete.png`

![07-restaurants-incomplete](screenshots/04-Super-Admin/07-restaurants-incomplete.png)

#### 08-restaurants-branches — Branches across restaurants

- **Route:** `/admin/restaurants/branches`
- **Role:** `admin`
- **Screenshot file:** `screenshots/04-Super-Admin/08-restaurants-branches.png`

![08-restaurants-branches](screenshots/04-Super-Admin/08-restaurants-branches.png)

#### 09-add-restaurant — Add restaurant (admin)

- **Route:** `/admin/restaurants/add`
- **Role:** `admin`
- **Screenshot file:** `screenshots/04-Super-Admin/09-add-restaurant.png`

![09-add-restaurant](screenshots/04-Super-Admin/09-add-restaurant.png)

#### 10-restaurant-detail — Restaurant detail / approval view

- **Route:** `/admin/restaurants/14`
- **Role:** `admin`
- **Screenshot file:** `screenshots/04-Super-Admin/10-restaurant-detail.png`

![10-restaurant-detail](screenshots/04-Super-Admin/10-restaurant-detail.png)

### Flow: Ops

#### 11-orders — Platform orders

- **Route:** `/admin/orders`
- **Role:** `admin`
- **Screenshot file:** `screenshots/04-Super-Admin/11-orders.png`

![11-orders](screenshots/04-Super-Admin/11-orders.png)

#### 12-bookings — Platform bookings / reservations

- **Route:** `/admin/bookings`
- **Role:** `admin`
- **Screenshot file:** `screenshots/04-Super-Admin/12-bookings.png`

![12-bookings](screenshots/04-Super-Admin/12-bookings.png)

#### 13-walkin-queues — Walk-in queues across restaurants

- **Route:** `/admin/walkin-queues`
- **Role:** `admin`
- **Screenshot file:** `screenshots/04-Super-Admin/13-walkin-queues.png`

![13-walkin-queues](screenshots/04-Super-Admin/13-walkin-queues.png)

#### 14-tables — Tables overview

- **Route:** `/admin/tables`
- **Role:** `admin`
- **Screenshot file:** `screenshots/04-Super-Admin/14-tables.png`

![14-tables](screenshots/04-Super-Admin/14-tables.png)

### Flow: Finance

#### 15-settlements — Restaurant settlements

- **Route:** `/admin/settlements`
- **Role:** `admin`
- **Screenshot file:** `screenshots/04-Super-Admin/15-settlements.png`

![15-settlements](screenshots/04-Super-Admin/15-settlements.png)

#### 16-delivery-earnings — Delivery agent earnings

- **Route:** `/admin/delivery-earnings`
- **Role:** `admin`
- **Screenshot file:** `screenshots/04-Super-Admin/16-delivery-earnings.png`

![16-delivery-earnings](screenshots/04-Super-Admin/16-delivery-earnings.png)

#### 17-financials — Financial reports

- **Route:** `/admin/financials`
- **Role:** `admin`
- **Screenshot file:** `screenshots/04-Super-Admin/17-financials.png`

![17-financials](screenshots/04-Super-Admin/17-financials.png)

### Flow: Delivery

#### 18-agents — Delivery agents list

- **Route:** `/admin/agents`
- **Role:** `admin`
- **Screenshot file:** `screenshots/04-Super-Admin/18-agents.png`

![18-agents](screenshots/04-Super-Admin/18-agents.png)

#### 19-agents-add — Add delivery agent

- **Route:** `/admin/agents/add`
- **Role:** `admin`
- **Screenshot file:** `screenshots/04-Super-Admin/19-agents-add.png`

![19-agents-add](screenshots/04-Super-Admin/19-agents-add.png)

### Flow: Marketing

#### 20-marketing — Marketing banners / campaigns

- **Route:** `/admin/marketing`
- **Role:** `admin`
- **Screenshot file:** `screenshots/04-Super-Admin/20-marketing.png`

![20-marketing](screenshots/04-Super-Admin/20-marketing.png)

#### 21-marketing-add — Add offer banner

- **Route:** `/admin/marketing/add`
- **Role:** `admin`
- **Screenshot file:** `screenshots/04-Super-Admin/21-marketing-add.png`

![21-marketing-add](screenshots/04-Super-Admin/21-marketing-add.png)

#### 22-coupons — Platform coupons

- **Route:** `/admin/coupons`
- **Role:** `admin`
- **Screenshot file:** `screenshots/04-Super-Admin/22-coupons.png`

![22-coupons](screenshots/04-Super-Admin/22-coupons.png)

### Flow: Insights

#### 23-analytics — Platform analytics

- **Route:** `/admin/analytics`
- **Role:** `admin`
- **Screenshot file:** `screenshots/04-Super-Admin/23-analytics.png`

![23-analytics](screenshots/04-Super-Admin/23-analytics.png)

### Flow: Support

#### 24-support — Support inbox

- **Route:** `/admin/support`
- **Role:** `admin`
- **Screenshot file:** `screenshots/04-Super-Admin/24-support.png`

![24-support](screenshots/04-Super-Admin/24-support.png)

#### 25-support-tickets — Owner chatbot / support tickets

- **Route:** `/admin/support-tickets`
- **Role:** `admin`
- **Screenshot file:** `screenshots/04-Super-Admin/25-support-tickets.png`

![25-support-tickets](screenshots/04-Super-Admin/25-support-tickets.png)

### Flow: SaaS

#### 26-saas-billing — SaaS plans, addons, offers

- **Route:** `/admin/saas-billing`
- **Role:** `admin`
- **Screenshot file:** `screenshots/04-Super-Admin/26-saas-billing.png`

![26-saas-billing](screenshots/04-Super-Admin/26-saas-billing.png)

#### 27-device-allocations — Device allocations

- **Route:** `/admin/device-allocations`
- **Role:** `admin`
- **Screenshot file:** `screenshots/04-Super-Admin/27-device-allocations.png`

![27-device-allocations](screenshots/04-Super-Admin/27-device-allocations.png)

#### 28-loyalty — Loyalty program config

- **Route:** `/admin/loyalty`
- **Role:** `admin`
- **Screenshot file:** `screenshots/04-Super-Admin/28-loyalty.png`

![28-loyalty](screenshots/04-Super-Admin/28-loyalty.png)

### Flow: Catalog

#### 29-categories — Food / cuisine categories

- **Route:** `/admin/categories`
- **Role:** `admin`
- **Screenshot file:** `screenshots/04-Super-Admin/29-categories.png`

![29-categories](screenshots/04-Super-Admin/29-categories.png)

#### 30-tax — GST / tax configuration

- **Route:** `/admin/tax`
- **Role:** `admin`
- **Screenshot file:** `screenshots/04-Super-Admin/30-tax.png`

![30-tax](screenshots/04-Super-Admin/30-tax.png)

#### 31-branch-menus — Branch menus oversight

- **Route:** `/admin/branch-menus`
- **Role:** `admin`
- **Screenshot file:** `screenshots/04-Super-Admin/31-branch-menus.png`

![31-branch-menus](screenshots/04-Super-Admin/31-branch-menus.png)

#### 32-catalog-restaurants — Catalog restaurants

- **Route:** `/admin/catalog/restaurants`
- **Role:** `admin`
- **Screenshot file:** `screenshots/04-Super-Admin/32-catalog-restaurants.png`

![32-catalog-restaurants](screenshots/04-Super-Admin/32-catalog-restaurants.png)

#### 33-food-items — Catalog food items

- **Route:** `/admin/catalog/food-items`
- **Role:** `admin`
- **Screenshot file:** `screenshots/04-Super-Admin/33-food-items.png`

![33-food-items](screenshots/04-Super-Admin/33-food-items.png)

### Flow: Access

#### 34-area-admins — Area admin management

- **Route:** `/admin/area-admins`
- **Role:** `admin`
- **Screenshot file:** `screenshots/04-Super-Admin/34-area-admins.png`

![34-area-admins](screenshots/04-Super-Admin/34-area-admins.png)

#### 35-roles — RBAC roles

- **Route:** `/admin/roles`
- **Role:** `admin`
- **Screenshot file:** `screenshots/04-Super-Admin/35-roles.png`

![35-roles](screenshots/04-Super-Admin/35-roles.png)

#### 36-permissions — Permissions matrix

- **Route:** `/admin/permissions`
- **Role:** `admin`
- **Screenshot file:** `screenshots/04-Super-Admin/36-permissions.png`

![36-permissions](screenshots/04-Super-Admin/36-permissions.png)

---

## Delivery Agent

### Flow: Portal

#### 01-home — Agent home — available / active deliveries

- **Route:** `/delivery-agent/home`
- **Role:** `delivery`
- **Screenshot file:** `screenshots/05-Delivery-Agent/01-home.png`

![01-home](screenshots/05-Delivery-Agent/01-home.png)

#### 02-dashboard — Agent status / approval dashboard

- **Route:** `/delivery-agent/dashboard`
- **Role:** `delivery`
- **Screenshot file:** `screenshots/05-Delivery-Agent/02-dashboard.png`

![02-dashboard](screenshots/05-Delivery-Agent/02-dashboard.png)

#### 03-history — Delivery history

- **Route:** `/delivery-agent/history`
- **Role:** `delivery`
- **Screenshot file:** `screenshots/05-Delivery-Agent/03-history.png`

![03-history](screenshots/05-Delivery-Agent/03-history.png)

#### 04-earnings — Earnings breakdown

- **Route:** `/delivery-agent/earnings`
- **Role:** `delivery`
- **Screenshot file:** `screenshots/05-Delivery-Agent/04-earnings.png`

![04-earnings](screenshots/05-Delivery-Agent/04-earnings.png)

#### 05-profile — Agent profile

- **Route:** `/delivery-agent/profile`
- **Role:** `delivery`
- **Screenshot file:** `screenshots/05-Delivery-Agent/05-profile.png`

![05-profile](screenshots/05-Delivery-Agent/05-profile.png)

---

## Staff POS KDS

### Flow: Staff panel

#### 01-home — Staff home after login

- **Route:** `/restaurant-staff`
- **Role:** `staff`
- **Screenshot file:** `screenshots/06-Staff-POS-KDS/01-home.png`

![01-home](screenshots/06-Staff-POS-KDS/01-home.png)

#### 02-live-orders-kds — KDS / live kitchen orders

- **Route:** `/restaurant-staff/live-orders`
- **Role:** `staff`
- **Screenshot file:** `screenshots/06-Staff-POS-KDS/02-live-orders-kds.png`

![02-live-orders-kds](screenshots/06-Staff-POS-KDS/02-live-orders-kds.png)

#### 03-menu — Staff menu view / management

- **Route:** `/restaurant-staff/menu`
- **Role:** `staff`
- **Screenshot file:** `screenshots/06-Staff-POS-KDS/03-menu.png`

![03-menu](screenshots/06-Staff-POS-KDS/03-menu.png)

#### 04-tables — Captain / table management

- **Route:** `/restaurant-staff/tables`
- **Role:** `staff`
- **Screenshot file:** `screenshots/06-Staff-POS-KDS/04-tables.png`

![04-tables](screenshots/06-Staff-POS-KDS/04-tables.png)

#### 05-walkin — Staff walk-in queue

- **Route:** `/restaurant-staff/walkin`
- **Role:** `staff`
- **Screenshot file:** `screenshots/06-Staff-POS-KDS/05-walkin.png`

![05-walkin](screenshots/06-Staff-POS-KDS/05-walkin.png)

#### 06-reservations — Staff reservations

- **Route:** `/restaurant-staff/reservations`
- **Role:** `staff`
- **Screenshot file:** `screenshots/06-Staff-POS-KDS/06-reservations.png`

![06-reservations](screenshots/06-Staff-POS-KDS/06-reservations.png)

#### 07-takeaway — Staff takeaway orders

- **Route:** `/restaurant-staff/takeaway`
- **Role:** `staff`
- **Screenshot file:** `screenshots/06-Staff-POS-KDS/07-takeaway.png`

![07-takeaway](screenshots/06-Staff-POS-KDS/07-takeaway.png)

#### 08-orders — Staff orders list

- **Route:** `/restaurant-staff/orders`
- **Role:** `staff`
- **Screenshot file:** `screenshots/06-Staff-POS-KDS/08-orders.png`

![08-orders](screenshots/06-Staff-POS-KDS/08-orders.png)

#### 09-inventory — Staff inventory

- **Route:** `/restaurant-staff/inventory`
- **Role:** `staff`
- **Screenshot file:** `screenshots/06-Staff-POS-KDS/09-inventory.png`

![09-inventory](screenshots/06-Staff-POS-KDS/09-inventory.png)

### Flow: POS

#### 10-pos — POS billing screen (requires POS access)

- **Route:** `/pos`
- **Role:** `staff`
- **Screenshot file:** `screenshots/06-Staff-POS-KDS/10-pos.png`

![10-pos](screenshots/06-Staff-POS-KDS/10-pos.png)

---

