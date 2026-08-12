/**
 * ReserveBites — full flow-wise screenshot capture
 * Run: node capture.mjs
 * Requires: frontend http://localhost:8080, backend http://localhost:8000
 */
import { chromium } from "playwright";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BASE = process.env.RB_BASE_URL || "http://localhost:8080";
const API = process.env.RB_API_URL || "http://localhost:8000";
const OUT = path.join(__dirname, "screenshots");
const OTP = "123456";

const CREDENTIALS = {
  superadmin: "vanjaragargi@gmail.com",
  owner: "mairusharma05@gmail.com",
  customer: "vanjaragargi3@gmail.com",
  delivery: "presharma293@gmail.com",
  staff: {
    username: "ss_pos",
    password: "Staff@123456",
    restaurant_slug: "bitess-1",
    branch_code: "paldi-branch-14",
  },
};

/** @type {{ module: string; flow: string; name: string; path: string; role: string; functionality: string }[]} */
const SCREENS = [];

function add(module, flow, name, routePath, role, functionality) {
  SCREENS.push({ module, flow, name, path: routePath, role, functionality });
}

// ——— Public marketplace ———
add("01-Public-Home", "Guest browse", "01-home", "/", "public", "Customer home — modes, offers, featured restaurants");
add("01-Public-Home", "Guest browse", "02-restaurants-listing", "/restaurants", "public", "Browse all restaurants with filters");
add("01-Public-Home", "Guest browse", "03-delivery-mode", "/delivery", "public", "Delivery mode marketplace — dishes, offers, restaurants");
add("01-Public-Home", "Guest browse", "04-takeaway-mode", "/takeaway", "public", "Takeaway mode restaurant discovery");
add("01-Public-Home", "Guest browse", "05-dine-in-mode", "/dine-in", "public", "Dine-in mode discovery and collections");
add("01-Public-Home", "Guest browse", "06-drive-through-mode", "/drive-through", "public", "Drive-through mode discovery");
add("01-Public-Home", "Guest browse", "07-offers", "/offers", "public", "Marketplace-wide offers page");
add("01-Public-Home", "Guest browse", "08-search", "/search", "public", "Global search for restaurants and dishes");
add("01-Public-Home", "Guest browse", "09-about", "/about", "public", "About ReserveBites");
add("01-Public-Home", "Guest browse", "10-help", "/help", "public", "Help center");
add("01-Public-Home", "Guest browse", "11-cart-guest", "/cart", "public", "Cart (guest) before checkout");
add("01-Public-Home", "Restaurant detail", "12-restaurant-detail-dinein", "/restaurant/bitess-1?mode=dine-in", "public", "Restaurant detail — dine-in menu browse + book table");
add("01-Public-Home", "Restaurant detail", "13-restaurant-detail-delivery", "/restaurant/bitess-1?mode=delivery", "public", "Restaurant detail — delivery menu and order");
add("01-Public-Home", "Restaurant detail", "14-restaurant-reserve", "/restaurant/bitess-1/reserve", "public", "Table reservation booking flow entry");
add("01-Public-Home", "Partner marketing", "15-partner-landing", "/restaurant", "public", "Restaurant partner landing — how it works, what you get");
add("01-Public-Home", "Partner marketing", "16-partner-register", "/restaurant/register", "public", "Restaurant partner registration application");
add("01-Public-Home", "Partner marketing", "17-partner-login", "/restaurant/login", "public", "Restaurant owner OTP login");
add("01-Public-Home", "Auth portals", "18-admin-login", "/admin/login", "public", "Super admin / area admin OTP login");
add("01-Public-Home", "Auth portals", "19-delivery-agent-landing", "/delivery-agent", "public", "Delivery agent marketing / portal landing");
add("01-Public-Home", "Auth portals", "20-delivery-agent-login", "/delivery-agent/login", "public", "Delivery agent email OTP login");
add("01-Public-Home", "Auth portals", "21-delivery-agent-register", "/delivery-agent/register", "public", "Delivery agent registration");
add("01-Public-Home", "Auth portals", "22-staff-login", "/restaurant-staff/bitess-1/paldi-branch-14/login", "public", "Staff / POS / KDS username-password login for branch");
add("01-Public-Home", "Kiosk", "23-kiosk-setup", "/kiosk/setup", "public", "Kiosk device setup / pairing");

// ——— Customer ———
add("02-Customer", "Account", "01-profile", "/profile", "customer", "Customer profile, addresses, preferences");
add("02-Customer", "Account", "02-orders", "/orders", "customer", "Order history list");
add("02-Customer", "Account", "03-reservations", "/reservations", "customer", "My table reservations");
add("02-Customer", "Account", "04-reviews", "/reviews", "customer", "My reviews");
add("02-Customer", "Account", "05-saved", "/saved", "customer", "Saved / favourite restaurants");
add("02-Customer", "Account", "06-support-tickets", "/support-tickets", "customer", "Customer support tickets");
add("02-Customer", "Account", "07-checkout", "/checkout", "customer", "Checkout — address, payment, place order");
add("02-Customer", "Account", "08-onboarding", "/onboarding", "customer", "Customer onboarding preferences");

// ——— Restaurant owner ———
add("03-Restaurant-Owner", "Dashboard", "01-dashboard", "/restaurant-panel", "owner", "Owner home dashboard — KPIs and shortcuts");
add("03-Restaurant-Owner", "Operations", "02-live-orders", "/restaurant-panel/orders", "owner", "Live orders / KDS ops for owner");
add("03-Restaurant-Owner", "Operations", "03-all-orders", "/restaurant-panel/orders/all", "owner", "All orders history");
add("03-Restaurant-Owner", "Operations", "04-menu", "/restaurant-panel/menu", "owner", "Menu management — categories and items");
add("03-Restaurant-Owner", "Operations", "05-tables", "/restaurant-panel/tables", "owner", "Table / floor management");
add("03-Restaurant-Owner", "Operations", "06-walkin", "/restaurant-panel/walkin", "owner", "Walk-in waiting queue");
add("03-Restaurant-Owner", "Operations", "07-reservations", "/restaurant-panel/reservations", "owner", "Reservation calendar and list");
add("03-Restaurant-Owner", "Operations", "08-pickup", "/restaurant-panel/pickup", "owner", "Takeaway / pickup orders");
add("03-Restaurant-Owner", "Drive-through", "09-dt-settings", "/restaurant-panel/drive-through/settings", "owner", "Drive-through settings");
add("03-Restaurant-Owner", "Drive-through", "10-dt-queue", "/restaurant-panel/drive-through/queue", "owner", "Drive-through live queue");
add("03-Restaurant-Owner", "Inventory", "11-inventory", "/restaurant-panel/inventory", "owner", "Stock / inventory overview");
add("03-Restaurant-Owner", "Inventory", "12-purchasing", "/restaurant-panel/inventory/purchasing", "owner", "Purchasing, vendors, POs");
add("03-Restaurant-Owner", "Inventory", "13-transfers", "/restaurant-panel/inventory/transfers", "owner", "Stock transfers between branches");
add("03-Restaurant-Owner", "Inventory", "14-audits", "/restaurant-panel/inventory/audits", "owner", "Stock audits");
add("03-Restaurant-Owner", "Branches-Staff", "15-branches", "/restaurant-panel/branches", "owner", "Branch / restaurant management");
add("03-Restaurant-Owner", "Branches-Staff", "16-staff", "/restaurant-panel/staff", "owner", "Staff management — roles, login URLs");
add("03-Restaurant-Owner", "Branches-Staff", "17-staff-add", "/restaurant-panel/staff/add", "owner", "Add new staff member");
add("03-Restaurant-Owner", "Marketing", "18-offers", "/restaurant-panel/offers", "owner", "Restaurant offers management");
add("03-Restaurant-Owner", "Marketing", "19-offers-new", "/restaurant-panel/offers/new", "owner", "Create new offer");
add("03-Restaurant-Owner", "Marketing", "20-deals", "/restaurant-panel/deals", "owner", "Deals management");
add("03-Restaurant-Owner", "Marketing", "21-reviews", "/restaurant-panel/reviews", "owner", "Customer reviews moderation");
add("03-Restaurant-Owner", "Business", "22-analytics", "/restaurant-panel/analytics", "owner", "Analytics and reports");
add("03-Restaurant-Owner", "Business", "23-settlements", "/restaurant-panel/settlements", "owner", "Settlements / payouts");
add("03-Restaurant-Owner", "Business", "24-billing", "/restaurant-panel/billing", "owner", "SaaS billing overview");
add("03-Restaurant-Owner", "Business", "25-billing-plans", "/restaurant-panel/billing/plans", "owner", "Subscription plans");
add("03-Restaurant-Owner", "Business", "26-billing-addons", "/restaurant-panel/billing/addons", "owner", "Branch add-ons");
add("03-Restaurant-Owner", "Business", "27-billing-devices", "/restaurant-panel/billing/devices", "owner", "Device usage / allocations");
add("03-Restaurant-Owner", "Business", "28-billing-history", "/restaurant-panel/billing/history", "owner", "Billing history");
add("03-Restaurant-Owner", "Settings", "29-account", "/restaurant-panel/account", "owner", "Owner account details");
add("03-Restaurant-Owner", "Settings", "30-settings", "/restaurant-panel/settings", "owner", "Restaurant settings");
add("03-Restaurant-Owner", "Menu", "31-add-menu-item", "/restaurant-panel/menu/add-item", "owner", "Add menu item form");
add("03-Restaurant-Owner", "Tables", "32-add-table", "/restaurant-panel/tables/add", "owner", "Add table form");

// ——— Super admin ———
add("04-Super-Admin", "Core", "01-dashboard", "/admin", "admin", "Admin dashboard overview");
add("04-Super-Admin", "Core", "02-users", "/admin/users", "admin", "Platform users management");
add("04-Super-Admin", "Core", "03-profile", "/admin/profile", "admin", "Admin profile");
add("04-Super-Admin", "Core", "04-settings", "/admin/settings", "admin", "Platform settings");
add("04-Super-Admin", "Restaurants", "05-restaurants", "/admin/restaurants", "admin", "All restaurants list");
add("04-Super-Admin", "Restaurants", "06-restaurants-pending", "/admin/restaurants/pending", "admin", "Pending restaurant applications");
add("04-Super-Admin", "Restaurants", "07-restaurants-incomplete", "/admin/restaurants/incomplete", "admin", "Incomplete registration drafts");
add("04-Super-Admin", "Restaurants", "08-restaurants-branches", "/admin/restaurants/branches", "admin", "Branches across restaurants");
add("04-Super-Admin", "Restaurants", "09-add-restaurant", "/admin/restaurants/add", "admin", "Add restaurant (admin)");
add("04-Super-Admin", "Restaurants", "10-restaurant-detail", "/admin/restaurants/14", "admin", "Restaurant detail / approval view");
add("04-Super-Admin", "Ops", "11-orders", "/admin/orders", "admin", "Platform orders");
add("04-Super-Admin", "Ops", "12-bookings", "/admin/bookings", "admin", "Platform bookings / reservations");
add("04-Super-Admin", "Ops", "13-walkin-queues", "/admin/walkin-queues", "admin", "Walk-in queues across restaurants");
add("04-Super-Admin", "Ops", "14-tables", "/admin/tables", "admin", "Tables overview");
add("04-Super-Admin", "Finance", "15-settlements", "/admin/settlements", "admin", "Restaurant settlements");
add("04-Super-Admin", "Finance", "16-delivery-earnings", "/admin/delivery-earnings", "admin", "Delivery agent earnings");
add("04-Super-Admin", "Finance", "17-financials", "/admin/financials", "admin", "Financial reports");
add("04-Super-Admin", "Delivery", "18-agents", "/admin/agents", "admin", "Delivery agents list");
add("04-Super-Admin", "Delivery", "19-agents-add", "/admin/agents/add", "admin", "Add delivery agent");
add("04-Super-Admin", "Marketing", "20-marketing", "/admin/marketing", "admin", "Marketing banners / campaigns");
add("04-Super-Admin", "Marketing", "21-marketing-add", "/admin/marketing/add", "admin", "Add offer banner");
add("04-Super-Admin", "Marketing", "22-coupons", "/admin/coupons", "admin", "Platform coupons");
add("04-Super-Admin", "Insights", "23-analytics", "/admin/analytics", "admin", "Platform analytics");
add("04-Super-Admin", "Support", "24-support", "/admin/support", "admin", "Support inbox");
add("04-Super-Admin", "Support", "25-support-tickets", "/admin/support-tickets", "admin", "Owner chatbot / support tickets");
add("04-Super-Admin", "SaaS", "26-saas-billing", "/admin/saas-billing", "admin", "SaaS plans, addons, offers");
add("04-Super-Admin", "SaaS", "27-device-allocations", "/admin/device-allocations", "admin", "Device allocations");
add("04-Super-Admin", "SaaS", "28-loyalty", "/admin/loyalty", "admin", "Loyalty program config");
add("04-Super-Admin", "Catalog", "29-categories", "/admin/categories", "admin", "Food / cuisine categories");
add("04-Super-Admin", "Catalog", "30-tax", "/admin/tax", "admin", "GST / tax configuration");
add("04-Super-Admin", "Catalog", "31-branch-menus", "/admin/branch-menus", "admin", "Branch menus oversight");
add("04-Super-Admin", "Catalog", "32-catalog-restaurants", "/admin/catalog/restaurants", "admin", "Catalog restaurants");
add("04-Super-Admin", "Catalog", "33-food-items", "/admin/catalog/food-items", "admin", "Catalog food items");
add("04-Super-Admin", "Access", "34-area-admins", "/admin/area-admins", "admin", "Area admin management");
add("04-Super-Admin", "Access", "35-roles", "/admin/roles", "admin", "RBAC roles");
add("04-Super-Admin", "Access", "36-permissions", "/admin/permissions", "admin", "Permissions matrix");

// ——— Delivery agent ———
add("05-Delivery-Agent", "Portal", "01-home", "/delivery-agent/home", "delivery", "Agent home — available / active deliveries");
add("05-Delivery-Agent", "Portal", "02-dashboard", "/delivery-agent/dashboard", "delivery", "Agent status / approval dashboard");
add("05-Delivery-Agent", "Portal", "03-history", "/delivery-agent/history", "delivery", "Delivery history");
add("05-Delivery-Agent", "Portal", "04-earnings", "/delivery-agent/earnings", "delivery", "Earnings breakdown");
add("05-Delivery-Agent", "Portal", "05-profile", "/delivery-agent/profile", "delivery", "Agent profile");

// ——— Staff / POS / KDS ———
add("06-Staff-POS-KDS", "Staff panel", "01-home", "/restaurant-staff", "staff", "Staff home after login");
add("06-Staff-POS-KDS", "Staff panel", "02-live-orders-kds", "/restaurant-staff/live-orders", "staff", "KDS / live kitchen orders");
add("06-Staff-POS-KDS", "Staff panel", "03-menu", "/restaurant-staff/menu", "staff", "Staff menu view / management");
add("06-Staff-POS-KDS", "Staff panel", "04-tables", "/restaurant-staff/tables", "staff", "Captain / table management");
add("06-Staff-POS-KDS", "Staff panel", "05-walkin", "/restaurant-staff/walkin", "staff", "Staff walk-in queue");
add("06-Staff-POS-KDS", "Staff panel", "06-reservations", "/restaurant-staff/reservations", "staff", "Staff reservations");
add("06-Staff-POS-KDS", "Staff panel", "07-takeaway", "/restaurant-staff/takeaway", "staff", "Staff takeaway orders");
add("06-Staff-POS-KDS", "Staff panel", "08-orders", "/restaurant-staff/orders", "staff", "Staff orders list");
add("06-Staff-POS-KDS", "Staff panel", "09-inventory", "/restaurant-staff/inventory", "staff", "Staff inventory");
add("06-Staff-POS-KDS", "POS", "10-pos", "/pos", "staff", "POS billing screen (requires POS access)");

async function api(method, urlPath, body) {
  const res = await fetch(`${API}${urlPath}`, {
    method,
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  if (!res.ok) {
    throw new Error(`${method} ${urlPath} → ${res.status}: ${text.slice(0, 300)}`);
  }
  return json;
}

async function loginSessions() {
  const sessions = {};

  await api("POST", "/api/auth/admin/send-otp/", { email: CREDENTIALS.superadmin });
  sessions.admin = await api("POST", "/api/auth/login/admin/", {
    email: CREDENTIALS.superadmin,
    otp: OTP,
  });

  await api("POST", "/api/auth/owner/send-otp/", {
    email: CREDENTIALS.owner,
    for_login: true,
  });
  sessions.owner = await api("POST", "/api/auth/login/restaurant/", {
    email: CREDENTIALS.owner,
    otp: OTP,
  });

  await api("POST", "/api/auth/customer/send-otp/", { email: CREDENTIALS.customer });
  sessions.customer = await api("POST", "/api/auth/customer/verify-otp/", {
    email: CREDENTIALS.customer,
    otp: OTP,
  });

  await api("POST", "/api/delivery-agent/send-otp/", { email: CREDENTIALS.delivery });
  sessions.delivery = await api("POST", "/api/delivery-agent/verify-otp/", {
    email: CREDENTIALS.delivery,
    otp: OTP,
  });

  const staffRaw = await api("POST", "/api/auth/login/staff/", CREDENTIALS.staff);
  sessions.staff = staffRaw.data || staffRaw;

  return sessions;
}

async function clearAuth(page) {
  await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
  await page.evaluate(() => {
    try {
      localStorage.clear();
      sessionStorage.clear();
    } catch {}
  });
}

async function injectSession(page, role, session) {
  await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
  await page.evaluate(
    ({ role, session }) => {
      localStorage.clear();
      sessionStorage.clear();
      const save = (accessKey, refreshKey, userKey, access, refresh, user) => {
        localStorage.setItem(accessKey, access);
        localStorage.setItem(refreshKey, refresh);
        if (user) localStorage.setItem(userKey, JSON.stringify(user));
      };
      if (role === "admin") {
        save("rb_admin_access", "rb_admin_refresh", "rb_admin_user", session.access, session.refresh, session.user);
      } else if (role === "owner") {
        save("rb_access", "rb_refresh", "rb_user", session.access, session.refresh, session.user);
      } else if (role === "customer") {
        save(
          "rb_customer_access",
          "rb_customer_refresh",
          "rb_customer_user",
          session.access,
          session.refresh,
          session.user,
        );
      } else if (role === "delivery") {
        save(
          "rb_delivery_access",
          "rb_delivery_refresh",
          "rb_delivery_user",
          session.access,
          session.refresh,
          session.user,
        );
      } else if (role === "staff") {
        const s = session;
        localStorage.setItem("staff_access", s.access);
        localStorage.setItem("staff_refresh", s.refresh);
        localStorage.setItem("staff_permissions", JSON.stringify(s.permissions || {}));
        localStorage.setItem("staff_id", String(s.staff_id ?? ""));
        localStorage.setItem("staff_role", s.staff_role || s.role || "staff");
        localStorage.setItem("staff_user_id", String(s.user_id ?? ""));
        localStorage.setItem("staff_restaurant_id", String(s.restaurant_id ?? ""));
        localStorage.setItem("staff_restaurant_name", s.restaurant_name || "");
        localStorage.setItem("staff_restaurant_logo", s.restaurant_logo || "");
        localStorage.setItem("staff_restaurant_slug", s.restaurant_slug || "");
        localStorage.setItem("staff_branch_id", s.branch_id != null ? String(s.branch_id) : "");
        localStorage.setItem("staff_branch_name", s.branch_name || "");
        localStorage.setItem("staff_branch_code", s.branch_code || "");
        localStorage.setItem("staff_branch_address", s.branch_address || "");
        localStorage.setItem("staff_has_all_branches", s.has_all_branches ? "1" : "0");
        localStorage.setItem("staff_name", s.name || "");
        localStorage.setItem("staff_username", s.username || "");
        localStorage.setItem("staff_pos_session_id", s.pos_session_id || "");
        if (s.saas_access) {
          localStorage.setItem("staff_saas_access", JSON.stringify(s.saas_access));
        }
      }
    },
    { role, session },
  );
}

async function waitForSettled(page) {
  try {
    await page.waitForLoadState("networkidle", { timeout: 20000 });
  } catch {
    /* some pages keep polling */
  }
  await page.waitForTimeout(1800);
}

function fileFor(screen) {
  return path.join(OUT, screen.module, `${screen.name}.png`);
}

function relFile(screen) {
  return `screenshots/${screen.module}/${screen.name}.png`;
}

async function captureScreen(page, screen) {
  const dest = fileFor(screen);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const url = BASE + screen.path;
  console.log(`→ [${screen.role}] ${screen.module}/${screen.name}  ${screen.path}`);
  try {
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 });
    await waitForSettled(page);
    await page.screenshot({ path: dest, fullPage: true });
    return { ok: true, error: null };
  } catch (err) {
    console.error(`  FAILED: ${err.message}`);
    try {
      await page.screenshot({ path: dest, fullPage: true });
    } catch {}
    return { ok: false, error: String(err.message || err) };
  }
}

function buildMarkdown(results) {
  const byModule = new Map();
  for (const r of results) {
    if (!byModule.has(r.screen.module)) byModule.set(r.screen.module, []);
    byModule.get(r.screen.module).push(r);
  }

  let md = `# ReserveBites — Complete Screen Flow Guide\n\n`;
  md += `Generated: ${new Date().toISOString()}\n\n`;
  md += `Base URL: \`${BASE}\`\n\n`;
  md += `## Credentials used\n\n`;
  md += `| Role | Login |\n|---|---|\n`;
  md += `| Super Admin | ${CREDENTIALS.superadmin} (OTP \`${OTP}\`) |\n`;
  md += `| Restaurant Admin / Owner | ${CREDENTIALS.owner} (OTP \`${OTP}\`) |\n`;
  md += `| Customer | ${CREDENTIALS.customer} (OTP \`${OTP}\`) |\n`;
  md += `| Delivery Agent | ${CREDENTIALS.delivery} (OTP \`${OTP}\`) |\n`;
  md += `| Staff / POS / KDS | username \`${CREDENTIALS.staff.username}\` / password \`${CREDENTIALS.staff.password}\` @ \`${CREDENTIALS.staff.restaurant_slug}/${CREDENTIALS.staff.branch_code}\` |\n\n`;
  md += `## How to read this doc\n\n`;
  md += `Screens are grouped **module → flow**. Each entry has a screenshot filename, route, and what the screen does.\n\n`;
  md += `---\n\n`;

  for (const [module, items] of byModule) {
    md += `## ${module.replace(/^\d+-/, "").replace(/-/g, " ")}\n\n`;
    let currentFlow = "";
    for (const { screen, ok, error } of items) {
      if (screen.flow !== currentFlow) {
        currentFlow = screen.flow;
        md += `### Flow: ${currentFlow}\n\n`;
      }
      md += `#### ${screen.name} — ${screen.functionality}\n\n`;
      md += `- **Route:** \`${screen.path}\`\n`;
      md += `- **Role:** \`${screen.role}\`\n`;
      md += `- **Screenshot:** \`${relFile(screen)}\`\n`;
      if (!ok) md += `- **Note:** Capture issue — ${error}\n`;
      md += `\n![${screen.name}](${relFile(screen)})\n\n`;
    }
    md += `---\n\n`;
  }
  return md;
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  console.log("Logging in via API…");
  const sessions = await loginSessions();
  console.log("Sessions ready:", Object.keys(sessions).join(", "));

  // Use installed Google Chrome (avoids downloading Chromium to a full C: drive).
  const browser = await chromium.launch({
    headless: true,
    channel: "chrome",
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();

  const results = [];
  let currentRole = null;

  for (const screen of SCREENS) {
    if (screen.role !== currentRole) {
      currentRole = screen.role;
      if (screen.role === "public") {
        await clearAuth(page);
      } else {
        await injectSession(page, screen.role, sessions[screen.role]);
      }
    }
    const outcome = await captureScreen(page, screen);
    results.push({ screen, ...outcome });
  }

  await browser.close();

  const md = buildMarkdown(results);
  const mdPath = path.join(__dirname, "SCREEN_FLOW_GUIDE.md");
  fs.writeFileSync(mdPath, md, "utf8");

  const ok = results.filter((r) => r.ok).length;
  console.log(`\nDone: ${ok}/${results.length} screenshots`);
  console.log(`Guide: ${mdPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
