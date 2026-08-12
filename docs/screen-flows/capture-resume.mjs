/**
 * Resume capture for screens that are missing or marked FAILED.
 * Usage: node capture-resume.mjs
 */
import { chromium } from "playwright";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { pathToFileURL } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Re-import screen list by evaluating capture.mjs exports — instead duplicate remaining list here.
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

const REMAINING = [
  { module: "01-Public-Home", flow: "Auth portals", name: "22-staff-login", path: "/restaurant-staff/bitess-1/paldi-branch-14/login", role: "public", functionality: "Staff / POS / KDS username-password login for branch" },
  { module: "04-Super-Admin", flow: "Catalog", name: "31-branch-menus", path: "/admin/branch-menus", role: "admin", functionality: "Branch menus oversight" },
  { module: "04-Super-Admin", flow: "Catalog", name: "32-catalog-restaurants", path: "/admin/catalog/restaurants", role: "admin", functionality: "Catalog restaurants" },
  { module: "04-Super-Admin", flow: "Catalog", name: "33-food-items", path: "/admin/catalog/food-items", role: "admin", functionality: "Catalog food items" },
  { module: "04-Super-Admin", flow: "Access", name: "34-area-admins", path: "/admin/area-admins", role: "admin", functionality: "Area admin management" },
  { module: "04-Super-Admin", flow: "Access", name: "35-roles", path: "/admin/roles", role: "admin", functionality: "RBAC roles" },
  { module: "04-Super-Admin", flow: "Access", name: "36-permissions", path: "/admin/permissions", role: "admin", functionality: "Permissions matrix" },
  { module: "05-Delivery-Agent", flow: "Portal", name: "01-home", path: "/delivery-agent/home", role: "delivery", functionality: "Agent home — available / active deliveries" },
  { module: "05-Delivery-Agent", flow: "Portal", name: "02-dashboard", path: "/delivery-agent/dashboard", role: "delivery", functionality: "Agent status / approval dashboard" },
  { module: "05-Delivery-Agent", flow: "Portal", name: "03-history", path: "/delivery-agent/history", role: "delivery", functionality: "Delivery history" },
  { module: "05-Delivery-Agent", flow: "Portal", name: "04-earnings", path: "/delivery-agent/earnings", role: "delivery", functionality: "Earnings breakdown" },
  { module: "05-Delivery-Agent", flow: "Portal", name: "05-profile", path: "/delivery-agent/profile", role: "delivery", functionality: "Agent profile" },
  { module: "06-Staff-POS-KDS", flow: "Staff panel", name: "01-home", path: "/restaurant-staff", role: "staff", functionality: "Staff home after login" },
  { module: "06-Staff-POS-KDS", flow: "Staff panel", name: "02-live-orders-kds", path: "/restaurant-staff/live-orders", role: "staff", functionality: "KDS / live kitchen orders" },
  { module: "06-Staff-POS-KDS", flow: "Staff panel", name: "03-menu", path: "/restaurant-staff/menu", role: "staff", functionality: "Staff menu view / management" },
  { module: "06-Staff-POS-KDS", flow: "Staff panel", name: "04-tables", path: "/restaurant-staff/tables", role: "staff", functionality: "Captain / table management" },
  { module: "06-Staff-POS-KDS", flow: "Staff panel", name: "05-walkin", path: "/restaurant-staff/walkin", role: "staff", functionality: "Staff walk-in queue" },
  { module: "06-Staff-POS-KDS", flow: "Staff panel", name: "06-reservations", path: "/restaurant-staff/reservations", role: "staff", functionality: "Staff reservations" },
  { module: "06-Staff-POS-KDS", flow: "Staff panel", name: "07-takeaway", path: "/restaurant-staff/takeaway", role: "staff", functionality: "Staff takeaway orders" },
  { module: "06-Staff-POS-KDS", flow: "Staff panel", name: "08-orders", path: "/restaurant-staff/orders", role: "staff", functionality: "Staff orders list" },
  { module: "06-Staff-POS-KDS", flow: "Staff panel", name: "09-inventory", path: "/restaurant-staff/inventory", role: "staff", functionality: "Staff inventory" },
  { module: "06-Staff-POS-KDS", flow: "POS", name: "10-pos", path: "/pos", role: "staff", functionality: "POS billing screen (requires POS access)" },
];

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
  if (!res.ok) throw new Error(`${method} ${urlPath} → ${res.status}: ${text.slice(0, 300)}`);
  return json;
}

async function loginSessions() {
  const sessions = {};
  await api("POST", "/api/auth/admin/send-otp/", { email: CREDENTIALS.superadmin });
  sessions.admin = await api("POST", "/api/auth/login/admin/", { email: CREDENTIALS.superadmin, otp: OTP });
  await api("POST", "/api/delivery-agent/send-otp/", { email: CREDENTIALS.delivery });
  sessions.delivery = await api("POST", "/api/delivery-agent/verify-otp/", { email: CREDENTIALS.delivery, otp: OTP });
  const staffRaw = await api("POST", "/api/auth/login/staff/", CREDENTIALS.staff);
  sessions.staff = staffRaw.data || staffRaw;
  return sessions;
}

async function injectSession(page, role, session) {
  await page.goto(BASE + "/", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.evaluate(
    ({ role, session }) => {
      localStorage.clear();
      sessionStorage.clear();
      const save = (a, r, u, access, refresh, user) => {
        localStorage.setItem(a, access);
        localStorage.setItem(r, refresh);
        if (user) localStorage.setItem(u, JSON.stringify(user));
      };
      if (role === "admin") save("rb_admin_access", "rb_admin_refresh", "rb_admin_user", session.access, session.refresh, session.user);
      else if (role === "delivery") save("rb_delivery_access", "rb_delivery_refresh", "rb_delivery_user", session.access, session.refresh, session.user);
      else if (role === "staff") {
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
        if (s.saas_access) localStorage.setItem("staff_saas_access", JSON.stringify(s.saas_access));
      }
    },
    { role, session },
  );
}

async function waitForSettled(page) {
  try {
    await page.waitForLoadState("networkidle", { timeout: 15000 });
  } catch {}
  await page.waitForTimeout(1500);
}

async function main() {
  // wait for servers
  for (let i = 0; i < 30; i++) {
    try {
      const r = await fetch(BASE);
      if (r.ok || r.status === 200) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 2000));
  }

  console.log("Logging in…");
  const sessions = await loginSessions();
  const browser = await chromium.launch({ headless: true, channel: "chrome" });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

  let currentRole = null;
  for (const screen of REMAINING) {
    if (screen.role !== currentRole) {
      currentRole = screen.role;
      if (screen.role === "public") {
        await page.goto(BASE + "/", { waitUntil: "domcontentloaded", timeout: 60000 });
        await page.evaluate(() => {
          localStorage.clear();
          sessionStorage.clear();
        });
      } else {
        await injectSession(page, screen.role, sessions[screen.role]);
      }
    }
    const dest = path.join(OUT, screen.module, `${screen.name}.png`);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    console.log(`→ ${screen.module}/${screen.name}`);
    try {
      await page.goto(BASE + screen.path, { waitUntil: "domcontentloaded", timeout: 45000 });
      await waitForSettled(page);
      await page.screenshot({ path: dest, fullPage: true });
    } catch (err) {
      console.error("  FAIL", err.message);
      try {
        await page.screenshot({ path: dest, fullPage: true });
      } catch {}
    }
  }
  await browser.close();
  console.log("Resume done");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
