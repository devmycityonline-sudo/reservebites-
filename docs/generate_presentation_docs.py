"""
Generate ReserveBites presentation Word documents from progress Excel.
Run: python docs/generate_presentation_docs.py
"""
from __future__ import annotations

import re
import sys
import time
from datetime import datetime
from pathlib import Path

import openpyxl
from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor

ROOT = Path(__file__).resolve().parents[1]
PRESENTATION_DIR = ROOT / "docs" / "presentation"
OUT_DIR = PRESENTATION_DIR / "word_exports"
SCREENSHOT_DIR = PRESENTATION_DIR / "screenshots"

if str(PRESENTATION_DIR) not in sys.path:
    sys.path.insert(0, str(PRESENTATION_DIR))
EXCEL_PATH = ROOT / "ReserveBites_Progress_Report_Jun29.xlsx"

BRAND = RGBColor(0xE8, 0x47, 0x1A)
PAGE_WAIT_MS = 60_000
LOADING_TEXT_MARKERS = (
    "Loading floor plan",
    "Failed to load",
    "Unable to load",
    "Please try again",
    "Loading...",
    "Loading analytics",
    "Loading orders",
)


def load_modules():
    wb = openpyxl.load_workbook(EXCEL_PATH, data_only=True)
    ws = wb["All Modules"]
    headers = [c.value for c in next(ws.iter_rows(min_row=4, max_row=4))]
    idx = {h: i for i, h in enumerate(headers) if h}
    modules = []
    current_phase = ""
    for row in ws.iter_rows(min_row=5, values_only=True):
        if row[idx["Phase"]]:
            current_phase = str(row[idx["Phase"]])
        if not row[idx.get("Module ID")]:
            continue
        modules.append(
            {
                "phase": current_phase,
                "id": row[idx["Module ID"]],
                "module": row[idx["Module Name"]] or "",
                "feature": row[idx["Sub-Feature"]] or "",
                "layer": row[idx["Layer"]] or "",
                "role": row[idx["User Role"]] or "",
                "description": row[idx["Description"]] or "",
                "status": row[idx["Overall Status"]] or "",
                "jun29": row[idx["29-Jun"]],
                "priority": row[idx["Priority"]] or "",
                "done": row[idx["What's Done"]] or "",
                "pending": row[idx["What's Pending"]] or "",
                "routes": row[idx["API / Routes"]] or "",
                "notes": row[idx["Notes"]] or "",
            }
        )
    return modules, wb


def load_dashboard_stats(wb):
    ws = wb["Dashboard"]
    return {
        "overall": ws["A3"].value,
        "done": ws["C3"].value,
        "partial": ws["E3"].value,
        "not_started": ws["G3"].value,
    }


def pct(value) -> str:
    if value is None:
        return "—"
    try:
        return f"{float(value) * 100:.0f}%"
    except (TypeError, ValueError):
        return str(value)


def status_color(status: str) -> RGBColor:
    s = (status or "").lower()
    if s == "done":
        return RGBColor(0x16, 0xA3, 0x4A)
    if s == "partial":
        return RGBColor(0xEA, 0x58, 0x0C)
    return RGBColor(0xDC, 0x26, 0x26)


def set_doc_styles(doc: Document):
    style = doc.styles["Normal"]
    style.font.name = "Calibri"
    style.font.size = Pt(11)
    rfonts = style.element.rPr.rFonts
    rfonts.set(qn("w:ascii"), "Calibri")
    rfonts.set(qn("w:hAnsi"), "Calibri")


def add_cover(doc: Document, title: str, subtitle: str):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = p.add_run("ReserveBites")
    run.bold = True
    run.font.size = Pt(28)
    run.font.color.rgb = BRAND

    p2 = doc.add_paragraph()
    p2.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r2 = p2.add_run(title)
    r2.bold = True
    r2.font.size = Pt(20)

    p3 = doc.add_paragraph()
    p3.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r3 = p3.add_run(subtitle)
    r3.font.size = Pt(12)
    r3.font.color.rgb = RGBColor(0x66, 0x66, 0x66)

    p4 = doc.add_paragraph()
    p4.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p4.add_run(f"Generated: {datetime.now().strftime('%d %b %Y')}  |  Source: ReserveBites_Progress_Report_Jun29.xlsx")

    doc.add_page_break()


def add_flow_overview(doc: Document, flow_steps: list[dict]):
    doc.add_heading("Screen Flow Overview", level=1)
    table = doc.add_table(rows=1, cols=4)
    table.style = "Table Grid"
    hdr = table.rows[0].cells
    hdr[0].text = "Step"
    hdr[1].text = "Screen"
    hdr[2].text = "Route"
    hdr[3].text = "Status"
    for i, step in enumerate(flow_steps, 1):
        row = table.add_row().cells
        row[0].text = str(i)
        row[1].text = step["screen"]
        row[2].text = step["route"]
        row[3].text = step.get("status", "—")
    doc.add_paragraph()


def find_modules_for_route(modules: list[dict], route: str, roles: list[str]) -> list[dict]:
    route_key = route.strip("/").split("/")[0] if route != "/" else ""
    matched = []
    for m in modules:
        role = (m["role"] or "").lower()
        if roles and not any(r.lower() in role for r in roles):
            continue
        routes = (m["routes"] or "").lower()
        if route == "/" and (routes.startswith("/") or " /" in routes or routes == "/"):
            if route in routes or routes.strip() == "/":
                matched.append(m)
                continue
        if route.lower() in routes or route_key and route_key in routes:
            matched.append(m)
    return matched


def aggregate_status(mods: list[dict]) -> tuple[str, str]:
    if not mods:
        return "Partial", "—"
    statuses = [m["status"] for m in mods if m["status"]]
    if all(s == "Done" for s in statuses):
        return "Done", pct(max(m["jun29"] or 0 for m in mods))
    if any(s == "Done" for s in statuses):
        return "Partial", pct(sum(float(m["jun29"] or 0) for m in mods) / len(mods))
    if statuses:
        return statuses[0], pct(sum(float(m["jun29"] or 0) for m in mods) / len(mods))
    return "Partial", "—"


def add_screenshot(doc: Document, slug: str, screen_name: str):
    candidates = [
        SCREENSHOT_DIR / f"{slug}.png",
        SCREENSHOT_DIR / f"{slug}.jpg",
    ]
    for path in candidates:
        if path.exists():
            doc.add_paragraph(f"Screenshot — {screen_name}", style="Intense Quote")
            doc.add_picture(str(path), width=Inches(6.5))
            doc.add_paragraph()
            return True
    p = doc.add_paragraph()
    p.add_run("Screenshot: ").bold = True
    p.add_run(f"[Capture {screen_name} at docs/presentation/screenshots/{slug}.png]")
    doc.add_paragraph()
    return False


def add_screen_section(doc: Document, step: int, step_data: dict, modules: list[dict], roles: list[str]):
    doc.add_heading(f"Step {step}: {step_data['screen']}", level=1)

    mods = find_modules_for_route(modules, step_data["route"], roles)
    if step_data.get("module_ids"):
        extra = [m for m in modules if m["id"] in step_data["module_ids"]]
        seen = {m["id"] for m in mods}
        mods.extend([m for m in extra if m["id"] not in seen])
    status, progress = aggregate_status(mods)
    if step_data.get("status"):
        status = step_data["status"]

    table = doc.add_table(rows=6, cols=2)
    table.style = "Table Grid"
    rows = [
        ("Route / URL", step_data["route"]),
        ("Portal / access", step_data.get("auth", "public")),
        ("User role(s)", ", ".join(roles)),
        ("Implementation status", status),
        ("Progress (29-Jun)", progress),
        ("Purpose", step_data.get("purpose", step_data.get("description", "—"))),
    ]
    for i, (k, v) in enumerate(rows):
        table.rows[i].cells[0].text = k
        table.rows[i].cells[1].text = str(v)

    doc.add_paragraph()
    add_screenshot(doc, step_data["slug"], step_data["screen"])

    if mods:
        doc.add_heading("Linked modules from progress tracker", level=2)
        for m in mods[:6]:
            p = doc.add_paragraph(style="List Bullet")
            p.add_run(f"{m['id']} — {m['module']} / {m['feature']}").bold = True
            p.add_run(f"  [{m['status']} | {pct(m['jun29'])}]")
            if m["done"]:
                doc.add_paragraph(f"Done: {m['done']}", style="List Bullet 2")
            if m["pending"]:
                doc.add_paragraph(f"Pending: {m['pending']}", style="List Bullet 2")
    else:
        doc.add_paragraph("No exact module mapping in tracker — screen documented from application routes.")

    if step_data.get("flow_note"):
        doc.add_paragraph(step_data["flow_note"])

    doc.add_paragraph()


def build_flow_doc(title: str, subtitle: str, roles: list[str], flow_steps: list[dict], modules: list[dict], filename: str):
    doc = Document()
    set_doc_styles(doc)
    add_cover(doc, title, subtitle)
    add_flow_overview(doc, [{**s, "status": s.get("status") or aggregate_status(find_modules_for_route(modules, s["route"], roles))[0]} for s in flow_steps])

    doc.add_heading("Screen-by-screen walkthrough", level=1)
    doc.add_paragraph(
        "Each section follows the user journey in order. Screenshots are stored under "
        "docs/presentation/screenshots/. Re-run the capture script after UI changes."
    )

    for i, step in enumerate(flow_steps, 1):
        add_screen_section(doc, i, step, modules, roles)

    path = OUT_DIR / filename
    doc.save(path)
    return path


def wait_for_page_ready(page, timeout_ms: int = PAGE_WAIT_MS) -> bool:
    """Wait until spinners and transient error/loading copy disappear."""
    deadline = time.time() + timeout_ms / 1000
    try:
        page.wait_for_load_state("domcontentloaded", timeout=min(15000, timeout_ms))
    except Exception:
        pass
    try:
        page.wait_for_load_state("networkidle", timeout=min(30000, timeout_ms))
    except Exception:
        pass

    while time.time() < deadline:
        try:
            spinner_count = page.locator(".animate-spin").count()
            body_text = page.locator("body").inner_text(timeout=5000)
        except Exception:
            page.wait_for_timeout(1000)
            continue

        has_loading_text = any(marker in body_text for marker in LOADING_TEXT_MARKERS)
        if spinner_count == 0 and not has_loading_text:
            page.wait_for_timeout(800)
            return True
        page.wait_for_timeout(1000)

    print("  Warning: page may still be loading after wait timeout")
    return False


def add_executive_summary_sections(doc: Document, modules: list[dict], stats: dict, wb):
    doc.add_heading("Overall progress", level=1)
    t = doc.add_table(rows=5, cols=2)
    t.style = "Table Grid"
    for i, (k, v) in enumerate(
        [
            ("Overall completion", pct(stats["overall"])),
            ("Modules done", stats["done"]),
            ("In progress", stats["partial"]),
            ("Not started", stats["not_started"]),
            ("Total sub-features tracked", "158 across 23 phases"),
        ]
    ):
        t.rows[i].cells[0].text = k
        t.rows[i].cells[1].text = str(v)

    doc.add_heading("Portal sections in this guide", level=1)
    sections = [
        ("Customer App", "Marketplace browse, order, track, and profile"),
        ("Restaurant Partner", "Onboarding, registration, approval"),
        ("Restaurant Owner Panel", "Dashboard, menu, operations, inventory"),
        ("Restaurant Staff Panel", "KDS, tables, takeaway, inventory"),
        ("Admin Panel", "Platform administration and financials"),
        ("Delivery Agent", "Partner registration and deliveries"),
        ("POS & Kiosk", "In-store POS table floor and self-service kiosk"),
    ]
    for name, desc in sections:
        doc.add_paragraph(f"{name} — {desc}", style="List Bullet")

    doc.add_heading("Phase overview", level=1)
    ws = wb["Phase Overview"]
    table = doc.add_table(rows=1, cols=5)
    table.style = "Table Grid"
    h = table.rows[0].cells
    h[0].text, h[1].text, h[2].text, h[3].text, h[4].text = "Phase", "Done", "Partial", "Not Started", "29-Jun %"
    for row in ws.iter_rows(min_row=4, max_row=ws.max_row, values_only=True):
        if not row[0]:
            continue
        r = table.add_row().cells
        r[0].text = str(row[0])
        r[1].text = str(row[2] or 0)
        r[2].text = str(row[3] or 0)
        r[3].text = str(row[4] or 0)
        r[4].text = pct(row[6])

    doc.add_heading("Critical path (next priorities)", level=1)
    ws2 = wb["Critical Path"]
    for row in ws2.iter_rows(min_row=4, max_row=min(20, ws2.max_row), values_only=True):
        if not row[0]:
            continue
        p = doc.add_paragraph(style="List Bullet")
        p.add_run(f"{row[0]} — {row[2]}").bold = True
        p.add_run(f"  ({row[4]} | {pct(row[6])}) — Pending: {row[9] or '—'}")


def build_combined_document(modules: list[dict], stats: dict, wb, flow_sections: list[tuple]) -> Path:
    doc = Document()
    set_doc_styles(doc)
    add_cover(
        doc,
        "Complete Platform Guide",
        "All portals — screen flows, screenshots, and progress tracker links",
    )

    add_executive_summary_sections(doc, modules, stats, wb)
    doc.add_page_break()

    for part_num, (title, subtitle, roles, flow_steps) in enumerate(flow_sections, 1):
        doc.add_heading(f"Part {part_num}: {title}", level=1)
        p = doc.add_paragraph()
        p.add_run(subtitle).italic = True
        doc.add_paragraph()

        enriched = [
            {**s, "status": s.get("status") or aggregate_status(find_modules_for_route(modules, s["route"], roles))[0]}
            for s in flow_steps
        ]
        add_flow_overview(doc, enriched)

        doc.add_heading("Screen-by-screen walkthrough", level=2)
        for i, step in enumerate(flow_steps, 1):
            add_screen_section(doc, i, step, modules, roles)

        if part_num < len(flow_sections):
            doc.add_page_break()

    path = OUT_DIR / "ReserveBites_Complete_Platform_Guide.docx"
    doc.save(path)
    return path


def build_executive_summary(modules: list[dict], stats: dict, wb) -> Path:
    doc = Document()
    set_doc_styles(doc)
    add_cover(doc, "Project Progress Report", "Executive summary & portal index — 29 Jun 2026")
    add_executive_summary_sections(doc, modules, stats, wb)
    path = OUT_DIR / "00_ReserveBites_Executive_Summary.docx"
    doc.save(path)
    return path


CUSTOMER_FLOW = [
    {"screen": "Homepage", "route": "/", "slug": "01_home", "auth": "public", "purpose": "Landing page with hero, service modes, categories, and restaurant discovery."},
    {"screen": "Restaurant listing", "route": "/restaurants", "slug": "02_restaurants", "auth": "public", "purpose": "Browse all restaurants with filters."},
    {"screen": "Search", "route": "/search", "slug": "03_search", "auth": "public", "purpose": "Search restaurants and dishes."},
    {"screen": "Category browse", "route": "/category/pizza", "slug": "04_category", "auth": "public", "purpose": "Explore restaurants by food category."},
    {"screen": "Delivery mode", "route": "/delivery", "slug": "05_delivery", "auth": "public", "purpose": "Delivery-enabled restaurant browse."},
    {"screen": "Takeaway mode", "route": "/takeaway", "slug": "06_takeaway", "auth": "public", "purpose": "Pickup / takeaway restaurant browse."},
    {"screen": "Dine-in mode", "route": "/dine-in", "slug": "07_dine_in", "auth": "public", "purpose": "Dine-out restaurants and collections."},
    {"screen": "Drive-through mode", "route": "/drive-through", "slug": "08_drive_through", "auth": "public", "purpose": "Drive-through restaurant browse."},
    {"screen": "Restaurant detail & menu", "route": "/restaurant/demo", "slug": "09_restaurant_detail", "auth": "public", "purpose": "Menu, add to cart, service-specific actions."},
    {"screen": "Table reservation", "route": "/restaurant/demo/reserve", "slug": "10_reserve", "auth": "public", "purpose": "Multi-step table booking wizard."},
    {"screen": "Shopping cart", "route": "/cart", "slug": "11_cart", "auth": "public", "purpose": "Review items and quantities before checkout."},
    {"screen": "Checkout", "route": "/checkout", "slug": "12_checkout", "auth": "customer", "purpose": "Address, payment method, place order."},
    {"screen": "Order history", "route": "/orders", "slug": "13_orders", "auth": "customer", "purpose": "Past orders list."},
    {"screen": "Order tracking", "route": "/order-tracking/1", "slug": "14_tracking", "auth": "customer", "purpose": "Live delivery order status."},
    {"screen": "My reservations", "route": "/reservations", "slug": "15_reservations", "auth": "customer", "purpose": "View and manage table bookings."},
    {"screen": "Profile & addresses", "route": "/profile", "slug": "16_profile", "auth": "customer", "purpose": "Customer profile and saved addresses."},
]

PARTNER_FLOW = [
    {"screen": "Partner marketing landing", "route": "/restaurant", "slug": "p01_partner_home", "auth": "public", "purpose": "Acquire restaurant partners."},
    {"screen": "Partner registration wizard", "route": "/restaurant/register", "slug": "p02_register", "auth": "public", "purpose": "Multi-step application with documents and branches."},
    {"screen": "Partner login", "route": "/restaurant/login", "slug": "p03_login", "auth": "public", "purpose": "OTP-based owner login."},
    {"screen": "Application status", "route": "/restaurant/application", "slug": "p04_application", "auth": "owner", "purpose": "Track approval status and resubmit if rejected."},
]

OWNER_FLOW = [
    {"screen": "Owner dashboard", "route": "/restaurant-panel", "slug": "o01_dashboard", "auth": "owner", "purpose": "KPIs, branch summary, live feed, quick actions."},
    {"screen": "Branches management", "route": "/restaurant-panel/branches", "slug": "o02_branches", "auth": "owner", "purpose": "CRUD branches, set primary, toggle active."},
    {"screen": "Menu management", "route": "/restaurant-panel/menu", "slug": "o03_menu", "auth": "owner", "purpose": "Categories, items, variants, add-ons."},
    {"screen": "Live orders / KDS", "route": "/restaurant-panel/orders", "slug": "o04_live_orders", "auth": "owner", "purpose": "Kitchen display and order queue."},
    {"screen": "All orders history", "route": "/restaurant-panel/orders/all", "slug": "o04b_all_orders", "auth": "owner", "purpose": "Full order history with filters."},
    {"screen": "Tables & floor plan", "route": "/restaurant-panel/tables", "slug": "o05_tables", "auth": "owner", "purpose": "Table layout and status."},
    {"screen": "Reservations", "route": "/restaurant-panel/reservations", "slug": "o06_reservations", "auth": "owner", "purpose": "Manage dine-in bookings."},
    {"screen": "Walk-in queue", "route": "/restaurant-panel/walkin", "slug": "o06b_walkin", "auth": "owner", "purpose": "Walk-in customer queue management."},
    {"screen": "Takeaway queue", "route": "/restaurant-panel/pickup", "slug": "o07_pickup", "auth": "owner", "purpose": "Pickup order queue."},
    {"screen": "Drive-through settings", "route": "/restaurant-panel/drive-through/settings", "slug": "o08_drive_settings", "auth": "owner", "purpose": "Configure drive-through lanes and timing."},
    {"screen": "Drive-through queue", "route": "/restaurant-panel/drive-through/queue", "slug": "o08_drive_queue", "auth": "owner", "purpose": "Drive-through order queue."},
    {"screen": "Inventory dashboard", "route": "/restaurant-panel/inventory", "slug": "o09_inventory", "auth": "owner", "purpose": "Stock overview, low-stock alerts."},
    {"screen": "Inventory items", "route": "/restaurant-panel/inventory/items", "slug": "o09b_inventory_items", "auth": "owner", "purpose": "Manage inventory item catalog."},
    {"screen": "Staff management", "route": "/restaurant-panel/staff", "slug": "o10_staff", "auth": "owner", "purpose": "Add staff and permissions."},
    {"screen": "Offers & promotions", "route": "/restaurant-panel/offers", "slug": "o11_offers", "auth": "owner", "purpose": "Restaurant-level offers."},
    {"screen": "Analytics", "route": "/restaurant-panel/analytics", "slug": "o12_analytics", "auth": "owner", "purpose": "Revenue and order trends."},
    {"screen": "Settlements", "route": "/restaurant-panel/settlements", "slug": "o12b_settlements", "auth": "owner", "purpose": "Payouts and settlement history."},
    {"screen": "Reviews", "route": "/restaurant-panel/reviews", "slug": "o13_reviews", "auth": "owner", "purpose": "Customer reviews and replies."},
    {"screen": "Settings", "route": "/restaurant-panel/settings", "slug": "o14_settings", "auth": "owner", "purpose": "Restaurant configuration."},
]

STAFF_FLOW = [
    {"screen": "Staff home dashboard", "route": "/restaurant-staff", "slug": "s01_home", "auth": "staff", "purpose": "Staff panel entry and branch context."},
    {"screen": "Live orders (KDS)", "route": "/restaurant-staff/live-orders", "slug": "s02_live_orders", "auth": "staff", "purpose": "Accept, prep, and complete orders."},
    {"screen": "Menu (staff)", "route": "/restaurant-staff/menu", "slug": "s03_menu", "auth": "staff", "purpose": "Menu availability for staff role."},
    {"screen": "Tables", "route": "/restaurant-staff/tables", "slug": "s04_tables", "auth": "staff", "purpose": "Floor and table operations."},
    {"screen": "Walk-in queue", "route": "/restaurant-staff/walkin", "slug": "s05_walkin", "auth": "staff", "purpose": "Walk-in customer queue."},
    {"screen": "Reservations", "route": "/restaurant-staff/reservations", "slug": "s06_reservations", "auth": "staff", "purpose": "Staff reservation handling."},
    {"screen": "Takeaway", "route": "/restaurant-staff/takeaway", "slug": "s07_takeaway", "auth": "staff", "purpose": "Takeaway order handling."},
    {"screen": "Order history", "route": "/restaurant-staff/orders", "slug": "s07b_orders", "auth": "staff", "purpose": "Staff order history view."},
    {"screen": "Inventory", "route": "/restaurant-staff/inventory", "slug": "s08_inventory", "auth": "staff", "purpose": "Stock and ingredient management."},
]

ADMIN_FLOW = [
    {"screen": "Admin login", "route": "/admin/login", "slug": "a01_login", "auth": "public", "purpose": "Super admin / area admin authentication."},
    {"screen": "Admin dashboard", "route": "/admin", "slug": "a02_dashboard", "auth": "admin", "purpose": "Platform KPIs and overview."},
    {"screen": "Pending restaurant applications", "route": "/admin/restaurants/pending", "slug": "a03_pending", "auth": "admin", "purpose": "Review new partner applications."},
    {"screen": "Restaurants catalog", "route": "/admin/restaurants", "slug": "a04_restaurants", "auth": "admin", "purpose": "Approved restaurant catalog."},
    {"screen": "Users management", "route": "/admin/users", "slug": "a05_users", "auth": "admin", "purpose": "Platform user management."},
    {"screen": "Platform orders", "route": "/admin/orders", "slug": "a06_orders", "auth": "admin", "purpose": "Cross-restaurant order oversight."},
    {"screen": "Bookings", "route": "/admin/bookings", "slug": "a06b_bookings", "auth": "admin", "purpose": "Reservation oversight."},
    {"screen": "Delivery agents", "route": "/admin/agents", "slug": "a07_agents", "auth": "admin", "purpose": "Approve and manage delivery partners."},
    {"screen": "Financials", "route": "/admin/financials", "slug": "a08_financials", "auth": "admin", "purpose": "Platform revenue and commissions."},
    {"screen": "Settlements", "route": "/admin/settlements", "slug": "a08b_settlements", "auth": "admin", "purpose": "Restaurant settlement batches."},
    {"screen": "Delivery earnings", "route": "/admin/delivery-earnings", "slug": "a08c_delivery_earnings", "auth": "admin", "purpose": "Delivery partner payouts."},
    {"screen": "Area admins", "route": "/admin/area-admins", "slug": "a09_area_admins", "auth": "admin", "purpose": "Regional admin management."},
    {"screen": "Roles (RBAC)", "route": "/admin/roles", "slug": "a10_rbac", "auth": "admin", "purpose": "Roles and permissions."},
    {"screen": "Permissions", "route": "/admin/permissions", "slug": "a10b_permissions", "auth": "admin", "purpose": "Permission catalog."},
    {"screen": "Categories", "route": "/admin/categories", "slug": "a10c_categories", "auth": "admin", "purpose": "Food category management."},
    {"screen": "Marketing & banners", "route": "/admin/marketing", "slug": "a11_marketing", "auth": "admin", "purpose": "Platform offers and homepage banners."},
    {"screen": "Analytics", "route": "/admin/analytics", "slug": "a12_analytics", "auth": "admin", "purpose": "Platform-wide analytics."},
    {"screen": "Support", "route": "/admin/support", "slug": "a12b_support", "auth": "admin", "purpose": "Support tickets and admin help."},
    {"screen": "Settings", "route": "/admin/settings", "slug": "a13_settings", "auth": "admin", "purpose": "Platform configuration."},
]

DELIVERY_FLOW = [
    {"screen": "Delivery partner landing", "route": "/delivery-agent", "slug": "d01_landing", "auth": "public", "purpose": "Partner recruitment page."},
    {"screen": "Agent registration", "route": "/delivery-agent/register", "slug": "d02_register", "auth": "public", "purpose": "Email OTP + KYC registration."},
    {"screen": "Agent login", "route": "/delivery-agent/login", "slug": "d03_login", "auth": "public", "purpose": "OTP login for approved agents."},
    {"screen": "Agent dashboard", "route": "/delivery-agent/dashboard", "slug": "d04_dashboard", "auth": "delivery", "purpose": "Application status and onboarding hub."},
    {"screen": "Active deliveries home", "route": "/delivery-agent/home", "slug": "d04b_home", "auth": "delivery", "purpose": "Active delivery assignments map/list."},
    {"screen": "Delivery history", "route": "/delivery-agent/history", "slug": "d05_history", "auth": "delivery", "purpose": "Completed delivery history."},
    {"screen": "Earnings", "route": "/delivery-agent/earnings", "slug": "d06_earnings", "auth": "delivery", "purpose": "Earnings summary."},
    {"screen": "Agent profile", "route": "/delivery-agent/profile", "slug": "d07_profile", "auth": "delivery", "purpose": "Profile and documents."},
]

POS_KIOSK_FLOW = [
    {
        "screen": "POS — table floor",
        "route": "/pos",
        "slug": "k01_pos_tables",
        "auth": "staff",
        "capture": "pos_tables",
        "purpose": "Staff POS landing screen — dine-in table grid with availability, occupancy, and billing status.",
        "flow_note": "Select an available table to start a new order or tap an occupied table to resume.",
    },
    {
        "screen": "POS — menu & order panel",
        "route": "/pos",
        "slug": "k01b_pos_menu",
        "auth": "staff",
        "capture": "pos_menu",
        "purpose": "Category rail, menu grid, and live order panel after a table is selected.",
    },
    {
        "screen": "Kiosk setup (PIN pairing)",
        "route": "/kiosk/setup",
        "slug": "k03_kiosk_setup",
        "auth": "public",
        "capture": "kiosk_setup",
        "purpose": "Pair a physical kiosk to a branch using the 6-digit PIN from the owner panel.",
        "flow_note": "Demo PIN used for screenshots: 151289.",
    },
    {
        "screen": "Kiosk welcome screen",
        "route": "/kiosk",
        "slug": "k02_kiosk_welcome",
        "auth": "kiosk",
        "capture": "kiosk_welcome",
        "purpose": "Attract / welcome screen — touch to start self-service ordering.",
    },
    {
        "screen": "Kiosk menu browsing",
        "route": "/kiosk",
        "slug": "k04_kiosk_menu",
        "auth": "kiosk",
        "capture": "kiosk_menu",
        "purpose": "Browse categories, add items to cart, and proceed to checkout on the kiosk.",
    },
]

FLOW_SECTIONS = [
    ("Customer App", "Screen-wise walkthrough — marketplace, ordering, and profile", ["Customer"], CUSTOMER_FLOW),
    ("Restaurant Partner", "Onboarding journey — landing, registration, login, application status", ["Owner", "prospect"], PARTNER_FLOW),
    ("Restaurant Owner Panel", "Post-approval operations — dashboard, menu, orders, inventory", ["Owner"], OWNER_FLOW),
    ("Restaurant Staff Panel", "In-store staff operations — KDS, tables, takeaway, inventory", ["Staff"], STAFF_FLOW),
    ("Admin Panel", "Platform administration — approvals, users, orders, financials", ["Super Admin", "Area Admin", "Admin"], ADMIN_FLOW),
    ("Delivery Agent", "Delivery partner journey — register, login, deliver, earn", ["Delivery Agent", "Delivery"], DELIVERY_FLOW),
    ("POS & Kiosk", "In-store ordering terminals — table floor, POS menu, kiosk pairing & self-service", ["Staff", "Customer"], POS_KIOSK_FLOW),
]


def _collect_steps(flows: list[list[dict]], key_only: bool, all_screenshots: bool) -> list[dict]:
    steps = []
    for flow in flows:
        if all_screenshots:
            batch = flow
        elif key_only:
            batch = flow[:2]
        else:
            batch = flow
        steps.extend(step for step in batch if not step.get("capture"))
    return steps


def _special_capture_steps(flows: list[list[dict]], all_screenshots: bool) -> list[dict]:
    if not all_screenshots:
        return []
    steps = []
    for flow in flows:
        steps.extend(step for step in flow if step.get("capture"))
    return steps


def _seed_browser_session(page, base_url: str, session: dict):
    from auth_sessions import build_local_storage_script

    page.goto(base_url, wait_until="domcontentloaded", timeout=30000)
    page.evaluate(build_local_storage_script(session))


def _capture_special_screens(page, base_url: str, sessions: dict, creds: dict | None) -> int:
    from auth_sessions import build_local_storage_script

    captured = 0
    kiosk_module = (creds or {}).get("modules", {}).get("kiosk", {})
    pin = str(kiosk_module.get("pin") or (creds or {}).get("kiosk_pin") or "151289")

    def shot(slug: str) -> bool:
        nonlocal captured
        out = SCREENSHOT_DIR / f"{slug}.png"
        try:
            page.screenshot(path=str(out), full_page=False)
            if out.exists():
                captured += 1
                print(f"  Captured: {slug}")
                return True
        except Exception as exc:
            print(f"  Skip {slug}: {exc}")
        return False

    try:
        page.goto(f"{base_url}/kiosk/setup", wait_until="domcontentloaded", timeout=60000)
        wait_for_page_ready(page)
        try:
            page.get_by_role("tab", name="Enter PIN").click(timeout=5000)
        except Exception:
            pass
        wait_for_page_ready(page)
        otp_input = page.locator('[data-slot="input-otp"] input, input[autocomplete="one-time-code"]').first
        if otp_input.count() == 0:
            page.locator('[data-slot="input-otp"]').first.click(timeout=5000)
        else:
            otp_input.click(timeout=5000)
        page.keyboard.type(pin, delay=80)
        wait_for_page_ready(page)
        shot("k03_kiosk_setup")
    except Exception as exc:
        print(f"  Skip k03_kiosk_setup: {exc}")

    staff = sessions.get("staff")
    if staff:
        try:
            _seed_browser_session(page, base_url, staff)
            page.goto(f"{base_url}/pos", wait_until="domcontentloaded", timeout=60000)
            wait_for_page_ready(page)
            for label in ("Tap to start order", "Tap to resume", "Ready to bill", "Available"):
                try:
                    page.get_by_text(label, exact=False).first.wait_for(state="visible", timeout=PAGE_WAIT_MS)
                    break
                except Exception:
                    continue
            shot("k01_pos_tables")

            clicked = False
            for label in ("Tap to start order", "Tap to resume", "Ready to bill"):
                loc = page.get_by_text(label, exact=False)
                if loc.count() > 0:
                    loc.first.click(timeout=10000)
                    clicked = True
                    break
            if clicked:
                wait_for_page_ready(page)
                shot("k01b_pos_menu")
        except Exception as exc:
            print(f"  Skip POS captures: {exc}")

    kiosk = sessions.get("kiosk")
    if kiosk:
        try:
            page.goto(base_url, wait_until="domcontentloaded", timeout=30000)
            page.evaluate(build_local_storage_script(kiosk))
            page.goto(f"{base_url}/kiosk", wait_until="domcontentloaded", timeout=60000)
            wait_for_page_ready(page)
            try:
                page.get_by_text("To Start", exact=False).first.wait_for(state="visible", timeout=PAGE_WAIT_MS)
            except Exception:
                pass
            shot("k02_kiosk_welcome")

            try:
                page.get_by_text("Touch", exact=True).click(timeout=10000)
            except Exception:
                try:
                    page.get_by_text("Tap anywhere", exact=False).click(timeout=5000)
                except Exception:
                    page.mouse.click(720, 450)

            try:
                page.get_by_text("How would you like your order?", exact=False).wait_for(
                    state="visible", timeout=15000
                )
            except Exception:
                pass

            try:
                page.get_by_text("Dine In", exact=True).first.click(timeout=10000)
            except Exception:
                page.get_by_text("Takeaway", exact=True).first.click(timeout=10000)

            wait_for_page_ready(page)
            shot("k04_kiosk_menu")
        except Exception as exc:
            print(f"  Skip kiosk captures: {exc}")

    return captured


def _capture_with_playwright(
    steps: list[dict],
    base_url: str,
    sessions: dict,
    special_steps: list[dict] | None = None,
    creds: dict | None = None,
) -> int:
    from playwright.sync_api import sync_playwright

    captured = 0
    with sync_playwright() as p:
        try:
            browser = p.chromium.launch(channel="msedge", headless=True)
        except Exception:
            browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": 1440, "height": 900})

        current_portal = None
        for step in steps:
            portal = step.get("auth", "public")
            if portal != "public" and portal != current_portal:
                session = sessions.get(portal)
                if session:
                    _seed_browser_session(page, base_url, session)
                current_portal = portal
            if portal == "public":
                current_portal = None

            url = base_url + step["route"]
            try:
                page.goto(url, wait_until="domcontentloaded", timeout=60000)
                wait_for_page_ready(page)
                out = SCREENSHOT_DIR / f"{step['slug']}.png"
                page.screenshot(path=str(out), full_page=False)
                if out.exists():
                    captured += 1
                    print(f"  Captured: {step['slug']}")
            except Exception as exc:
                print(f"  Skip {step['slug']}: {exc}")

        if special_steps:
            captured += _capture_special_screens(page, base_url, sessions, creds)

        browser.close()
    return captured


def _capture_with_edge(steps: list[dict], base_url: str) -> int:
    import shutil
    import subprocess

    edge_candidates = [
        shutil.which("msedge"),
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    ]
    edge = next((p for p in edge_candidates if p and Path(p).exists()), None)
    if not edge:
        return 0

    captured = 0
    for step in steps:
        if step.get("auth", "public") != "public":
            continue
        url = base_url + step["route"]
        out = SCREENSHOT_DIR / f"{step['slug']}.png"
        try:
            subprocess.run(
                [edge, "--headless=new", "--window-size=1440,900", f"--screenshot={out}", url],
                check=False,
                timeout=45,
                capture_output=True,
            )
            if out.exists():
                captured += 1
                print(f"  Captured: {step['slug']}")
        except Exception as exc:
            print(f"  Skip {step['slug']}: {exc}")
    return captured


def _build_auth_sessions(creds: dict) -> dict:
    from auth_sessions import LOGIN_HANDLERS

    sessions = {}
    for portal, handler in LOGIN_HANDLERS.items():
        module = creds.get("modules", {}).get(portal, {})
        if portal == "staff":
            if not module.get("username"):
                continue
        elif portal == "kiosk":
            if not (module.get("pin") or creds.get("kiosk_pin")):
                continue
        elif not module.get("email"):
            continue
        try:
            print(f"  Logging in: {portal}")
            sessions[portal] = handler(creds)
        except Exception as exc:
            print(f"  Login failed ({portal}): {exc}")
    return sessions


def _resolve_frontend_base(creds: dict | None) -> str:
    import requests

    candidates = []
    if creds and creds.get("frontend_base"):
        candidates.append(creds["frontend_base"].rstrip("/"))
    candidates.extend(["http://localhost:8080", "http://localhost:8081"])
    seen = set()
    for base in candidates:
        if base in seen:
            continue
        seen.add(base)
        try:
            response = requests.get(base, timeout=3)
            if response.status_code < 500:
                return base
        except Exception:
            continue
    return candidates[0] if candidates else "http://localhost:8080"


def capture_screenshots(
    flows: list[list[dict]],
    base_url: str = "http://localhost:8080",
    key_only: bool = False,
    all_screenshots: bool = True,
    creds: dict | None = None,
):
    """Capture public + authenticated screens when credentials are provided."""
    SCREENSHOT_DIR.mkdir(parents=True, exist_ok=True)
    captured = 0

    asset_fallbacks = {
        "01_home": ROOT / "rb-frontend" / "src" / "assets" / "hero-food.jpg",
        "p01_partner_home": ROOT / "rb-frontend" / "src" / "assets" / "hero-food.jpg",
    }
    for slug, src in asset_fallbacks.items():
        if src.exists():
            dest = SCREENSHOT_DIR / f"{slug}{src.suffix}"
            if not dest.exists():
                try:
                    import shutil
                    shutil.copy(src, dest)
                    captured += 1
                except OSError:
                    pass

    steps = _collect_steps(flows, key_only=key_only, all_screenshots=all_screenshots)
    special_steps = _special_capture_steps(flows, all_screenshots=all_screenshots)
    sessions = _build_auth_sessions(creds) if creds else {}

    try:
        captured += _capture_with_playwright(
            steps,
            base_url,
            sessions,
            special_steps=special_steps if creds else None,
            creds=creds,
        )
        return captured
    except ImportError:
        print("Playwright not installed — public screens only via Edge headless.")
    except Exception as exc:
        print(f"Playwright capture failed: {exc}")

    captured += _capture_with_edge(steps, base_url)
    if not captured:
        print("No screenshot tool available — documents will include screenshot placeholders.")
    return captured


def main():
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument("--skip-screenshots", action="store_true")
    parser.add_argument("--all-screenshots", action="store_true", help="Capture every screen (default when credentials exist)")
    parser.add_argument("--key-screenshots", action="store_true", help="Capture only first 2 screens per portal")
    parser.add_argument("--split", action="store_true", help="Also generate separate per-portal Word files")
    args = parser.parse_args()
    if not EXCEL_PATH.exists():
        print(f"Excel not found: {EXCEL_PATH}")
        sys.exit(1)

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    SCREENSHOT_DIR.mkdir(parents=True, exist_ok=True)

    modules, wb = load_modules()
    stats = load_dashboard_stats(wb)

    all_flows = [CUSTOMER_FLOW, PARTNER_FLOW, OWNER_FLOW, STAFF_FLOW, ADMIN_FLOW, DELIVERY_FLOW, POS_KIOSK_FLOW]

    from auth_sessions import CREDENTIALS_PATH, load_credentials

    creds = load_credentials()
    if not creds and CREDENTIALS_PATH.with_name("credentials.example.json").exists():
        print("Tip: copy docs/presentation/credentials.example.json to credentials.json and add emails.")

    if not args.skip_screenshots:
        frontend = _resolve_frontend_base(creds)
        print(f"Capturing screenshots ({frontend})...")
        captured = capture_screenshots(
            all_flows,
            base_url=frontend,
            key_only=args.key_screenshots,
            all_screenshots=args.all_screenshots or bool(creds),
            creds=creds or None,
        )
        print(f"Screenshots captured: {captured}")
    else:
        print("Skipping screenshot capture.")

    paths = [build_combined_document(modules, stats, wb, FLOW_SECTIONS)]

    if args.split:
        paths.extend(
            [
                build_executive_summary(modules, stats, wb),
                build_flow_doc(
                    "Customer App Flow",
                    "Screen-wise walkthrough — marketplace, ordering, and profile",
                    ["Customer"],
                    CUSTOMER_FLOW,
                    modules,
                    "01_Customer_App_Flow.docx",
                ),
                build_flow_doc(
                    "Restaurant Partner Flow",
                    "Onboarding journey — landing, registration, login, application status",
                    ["Owner", "prospect"],
                    PARTNER_FLOW,
                    modules,
                    "02_Restaurant_Partner_Flow.docx",
                ),
                build_flow_doc(
                    "Restaurant Owner Panel Flow",
                    "Post-approval operations — dashboard, menu, orders, inventory",
                    ["Owner"],
                    OWNER_FLOW,
                    modules,
                    "03_Restaurant_Owner_Panel_Flow.docx",
                ),
                build_flow_doc(
                    "Restaurant Staff Panel Flow",
                    "In-store staff operations — KDS, tables, takeaway, inventory",
                    ["Staff"],
                    STAFF_FLOW,
                    modules,
                    "04_Restaurant_Staff_Panel_Flow.docx",
                ),
                build_flow_doc(
                    "Admin Panel Flow",
                    "Platform administration — approvals, users, orders, financials",
                    ["Super Admin", "Area Admin", "Admin"],
                    ADMIN_FLOW,
                    modules,
                    "05_Admin_Panel_Flow.docx",
                ),
                build_flow_doc(
                    "Delivery Agent Flow",
                    "Delivery partner journey — register, login, deliver, earn",
                    ["Delivery Agent", "Delivery"],
                    DELIVERY_FLOW,
                    modules,
                    "06_Delivery_Agent_Flow.docx",
                ),
                build_flow_doc(
                    "POS & Kiosk Flow",
                    "In-store ordering terminals",
                    ["Staff", "Customer"],
                    POS_KIOSK_FLOW,
                    modules,
                    "07_POS_and_Kiosk_Flow.docx",
                ),
            ]
        )

    print("\nGenerated documents:")
    for p in paths:
        print(f"  {p}")


if __name__ == "__main__":
    main()
