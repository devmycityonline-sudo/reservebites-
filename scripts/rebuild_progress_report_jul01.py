"""
Rebuild ReserveBites_Progress_Report_Jul01.xlsx — single-date snapshot (01-Jul-2026).

- Removes historical date columns (24-Jun, 29-Jun, 30-Jun, Baseline %, Change)
- Applies code-audited completion % for all 158 modules
- Recomputes Dashboard, Phase Overview, By User Role, Critical Path, Sprint Backlog
"""

from __future__ import annotations

import json
from collections import defaultdict
from copy import copy
from pathlib import Path

import openpyxl
from openpyxl.formatting.rule import DataBarRule
from openpyxl.styles import Font, PatternFill
from openpyxl.utils import get_column_letter

ROOT = Path(__file__).resolve().parents[1]
WORKBOOK = ROOT / "ReserveBites_Progress_Report_Jul01.xlsx"
WORKBOOK_TMP = ROOT / "ReserveBites_Progress_Report_Jul01_new.xlsx"
AUDIT_JSON = Path(__file__).with_name("module_audit_jul01.json")
REPORT_DATE = "01-Jul-2026"
COL_PROGRESS = "01-Jul"
DATA_BAR_COLOR = "638EC6"

STATUS_FROM_PCT = [(0.90, "Done"), (0.01, "Partial")]

SPRINT_BACKLOG = [
    (1, "Migrate Cart + TableOrder to public_api", "Remove dual discovery stack; unify customer menu fetch"),
    (2, "Cart service_type: takeaway + drive-through", "Unified server cart across all order modes (ORD-02)"),
    (3, "Saved restaurants / favorites API", "Replace mockData in SavedRestaurants + DineCollection (CUST-15)"),
    (4, "Manual Razorpay E2E validation", "Live test keys for checkout, POS QR, kiosk (PAY-01/02)"),
    (5, "Delivery auto-dispatch flow", "Zone assignment + agent push notifications (DEL-06)"),
    (6, "WebSocket real-time order updates", "KDS, owner live orders, customer tracking (ORD-04)"),
    (7, "Frontend E2E + CI/CD pipeline", "Playwright suite + GitHub Actions (INF-05/06)"),
    (8, "Admin orphan pages cleanup", "Route or remove Coupons/Queue/Tables mock pages (ADM-15)"),
]

CRITICAL_IDS = [
  "CUST-18", "ORD-02", "CUST-15", "PAY-01", "PAY-02", "ORD-04",
  "DEL-06", "INF-05", "INF-06", "MENU-08", "RBAC-03", "NOTIF-02",
]

AREA_ROLLUP: dict[str, list[str]] = {
    "Authentication & Sessions": ["AUTH-"],
    "Restaurant Partner Onboarding": ["PART-", "ADM-APP-"],
    "Restaurant & Branch Management": ["OWN-REST-"],
    "Menu Management": ["MENU-"],
    "Admin Panel (Approvals + RBAC)": ["ADM-", "AREA-", "RBAC-"],
    "Customer Marketplace": ["CUST-"],
    "Orders & Checkout": ["ORD-"],
    "Payments": ["PAY-"],
    "Reservations / Table Booking": ["RES-"],
    "Delivery Operations": ["DEL-"],
    "Restaurant Staff Panel": ["STAFF-"],
    "POS": ["POS-"],
    "Kiosk": ["KIOSK-"],
    "Notifications": ["NOTIF-", "EMAIL-"],
    "Testing & QA": ["INF-05", "INF-06"],
    "DevOps / Production": ["INF-06"],
}


def find_col(ws, header_row: int, name: str) -> int | None:
    for col in range(1, ws.max_column + 1):
        if ws.cell(header_row, col).value == name:
            return col
    return None


def to_float(value):
    if value is None or value == "":
        return None
    if isinstance(value, (int, float)):
        return float(value)
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def infer_overall(pct: float) -> str:
    for threshold, label in STATUS_FROM_PCT:
        if pct >= threshold:
            return label
    return "Not Started"


def load_audit() -> dict[str, dict]:
    with AUDIT_JSON.open(encoding="utf-8") as fh:
        return json.load(fh)


def delete_columns_by_header(ws, header_row: int, headers_to_remove: set[str]):
    cols_to_delete = []
    for col in range(1, ws.max_column + 1):
        val = ws.cell(header_row, col).value
        if val in headers_to_remove:
            cols_to_delete.append(col)
    for col in sorted(cols_to_delete, reverse=True):
        ws.delete_cols(col)


def apply_audit_to_all_modules(wb, audit: dict[str, dict]) -> list[dict]:
    ws = wb["All Modules"]
    hdr = 4
    col_map = {name: find_col(ws, hdr, name) for name in [
        "Module ID", "Backend", "Frontend", "Overall Status", COL_PROGRESS,
        "What's Done", "What's Pending", "API / Routes", "Notes",
    ]}

    # subtitle
    sub = ws.cell(2, 1).value or ""
    ws.cell(2, 1).value = (
        f"Code audit snapshot {REPORT_DATE}  |  Blue bars = completion %  |  158 sub-features"
    )

    rows_data = []
    for row in range(hdr + 1, ws.max_row + 1):
        mid = ws.cell(row, col_map["Module ID"]).value
        if not mid or not isinstance(mid, str) or "-" not in mid:
            continue
        mid = str(mid).strip()
        entry = audit.get(mid)
        if not entry:
            pct = to_float(ws.cell(row, col_map[COL_PROGRESS]).value) or 0.0
        else:
            pct = float(entry["jul01"])
            ws.cell(row, col_map[COL_PROGRESS]).value = round(pct, 2)
            for key, col_name in [
                ("backend", "Backend"), ("frontend", "Frontend"), ("overall", "Overall Status"),
            ]:
                if key in entry and col_map.get(col_name):
                    ws.cell(row, col_map[col_name]).value = entry[key]
            for key, col_name in [
                ("whats_done", "What's Done"), ("whats_pending", "What's Pending"),
                ("api", "API / Routes"), ("notes", "Notes"),
            ]:
                if key in entry and entry[key] and col_map.get(col_name):
                    ws.cell(row, col_map[col_name]).value = entry[key]

        overall = entry.get("overall") if entry else ws.cell(row, col_map["Overall Status"]).value
        if not overall:
            overall = infer_overall(pct)
            ws.cell(row, col_map["Overall Status"]).value = overall

        rows_data.append({"id": mid, "pct": pct, "status": str(overall).lower(), "entry": entry})

    # remove historical cols
    delete_columns_by_header(ws, hdr, {
        "Baseline %", "24-Jun", "29-Jun", "30-Jun", "Change",
    })
    return rows_data


def apply_audit_to_by_role(wb, audit: dict[str, dict]):
    ws = wb["By User Role"]
    hdr = 4
    col_id = find_col(ws, hdr, "Module ID")
    col_status = find_col(ws, hdr, "Status")
    col_prog = find_col(ws, hdr, COL_PROGRESS)

    for row in range(hdr + 1, ws.max_row + 1):
        mid = ws.cell(row, col_id).value
        if not mid:
            continue
        entry = audit.get(str(mid))
        if entry:
            ws.cell(row, col_prog).value = round(float(entry["jul01"]), 2)
            if col_status and "overall" in entry:
                ws.cell(row, col_status).value = entry["overall"]

    delete_columns_by_header(ws, hdr, {
        "Baseline %", "24-Jun", "29-Jun", "30-Jun", "Change",
    })
    ws.cell(2, 1).value = f"Per-role feature completion — {REPORT_DATE}"


def apply_audit_to_critical_path(wb, audit: dict[str, dict]):
    ws = wb["Critical Path"]
    hdr = 4
    col_id = find_col(ws, hdr, "Module ID")
    col_status = find_col(ws, hdr, "Status")
    col_prog = find_col(ws, hdr, COL_PROGRESS)
    col_pending = find_col(ws, hdr, "Pending")
    col_api = find_col(ws, hdr, "API")
    col_notes = find_col(ws, hdr, "Notes")

    for row in range(hdr + 1, ws.max_row + 1):
        mid = ws.cell(row, col_id).value
        if not mid:
            continue
        entry = audit.get(str(mid))
        if entry:
            ws.cell(row, col_prog).value = round(float(entry["jul01"]), 2)
            if col_status and "overall" in entry:
                ws.cell(row, col_status).value = entry["overall"]
            if col_pending and entry.get("whats_pending"):
                ws.cell(row, col_pending).value = entry["whats_pending"]
            if col_api and entry.get("api"):
                ws.cell(row, col_api).value = entry["api"]
            if col_notes and entry.get("notes"):
                ws.cell(row, col_notes).value = entry["notes"]

    delete_columns_by_header(ws, hdr, {"24-Jun", "29-Jun", "30-Jun", "Change"})
    ws.cell(2, 1).value = f"High/Critical priority items — {REPORT_DATE}"


def recompute_phase_overview(wb, rows_data: list[dict]):
    ws = wb["Phase Overview"]
    hdr = 4
    am = wb["All Modules"]
    am_hdr = 4
    c_phase = find_col(am, am_hdr, "Phase")
    c_id = find_col(am, am_hdr, "Module ID")
    c_status = find_col(am, am_hdr, "Overall Status")
    c_prog = find_col(am, am_hdr, COL_PROGRESS)

    phase_stats: dict[str, dict] = {}
    current_phase = ""
    for row in range(am_hdr + 1, am.max_row + 1):
        phase_cell = am.cell(row, c_phase).value
        mid = am.cell(row, c_id).value
        if phase_cell and not mid:
            current_phase = str(phase_cell)
            continue
        if not mid:
            continue
        pct = to_float(am.cell(row, c_prog).value) or 0.0
        status = (am.cell(row, c_status).value or infer_overall(pct)).strip().lower()
        st = phase_stats.setdefault(current_phase, {"vals": [], "done": 0, "partial": 0, "ns": 0})
        st["vals"].append(pct)
        if status == "done":
            st["done"] += 1
        elif status == "partial":
            st["partial"] += 1
        else:
            st["ns"] += 1

    delete_columns_by_header(ws, hdr, {
        "Avg 24-Jun", "Avg 29-Jun", "Avg 30-Jun", "Change",
    })
    col_avg = find_col(ws, hdr, f"Avg {COL_PROGRESS}") or find_col(ws, hdr, COL_PROGRESS)
    ws.cell(2, 1).value = f"Completion by project phase — {REPORT_DATE}"

    for row in range(hdr + 1, ws.max_row + 1):
        phase_name = ws.cell(row, 1).value
        if not phase_name:
            continue
        stats = None
        for key, st in phase_stats.items():
            if key and (str(phase_name) in key or key in str(phase_name)):
                stats = st
                break
        if not stats or not stats["vals"]:
            continue
        avg = sum(stats["vals"]) / len(stats["vals"])
        ws.cell(row, 2, len(stats["vals"]))
        ws.cell(row, 3, stats["done"])
        ws.cell(row, 4, stats["partial"])
        ws.cell(row, 5, stats["ns"])
        if col_avg:
            cell = ws.cell(row, col_avg)
            cell.value = round(avg, 2)
            cell.number_format = "0%"
        status = "Strong" if avg >= 0.85 else "On Track" if avg >= 0.60 else "Needs Work"
        ws.cell(row, find_col(ws, hdr, "Status"), status)


def module_matches_prefix(mid: str, prefixes: list[str]) -> bool:
    return any(mid.startswith(p) if p.endswith("-") else mid == p for p in prefixes)


def recompute_dashboard(wb, rows_data: list[dict], audit: dict[str, dict]):
    ws = wb["Dashboard"]
    ws.cell(2, 1).value = (
        f"Django REST + React/TS/Vite + MySQL  |  Report: {REPORT_DATE}  |  158 sub-features across 23 phases"
    )

    pcts = [r["pct"] for r in rows_data]
    avg = sum(pcts) / len(pcts) if pcts else 0
    done = sum(1 for r in rows_data if r["status"] == "done")
    partial = sum(1 for r in rows_data if r["status"] == "partial")
    ns = len(rows_data) - done - partial

    ws.cell(4, 1).value = f"{avg * 100:.0f}%"
    ws.cell(6, 1).value = f"{REPORT_DATE} snapshot"
    ws.cell(4, 3).value = str(done)
    ws.cell(4, 5).value = str(partial)
    ws.cell(4, 7).value = str(ns)
    ws.cell(4, 9).value = "—"
    ws.cell(6, 9).value = "Single-date audit"

    # area rollups from module prefixes
    by_id = {r["id"]: r for r in rows_data}
    row_hdr = 8
    delete_columns_by_header(ws, row_hdr, {"24-Jun", "29-Jun", "30-Jun", "Change"})
    col_prog = find_col(ws, row_hdr, COL_PROGRESS)
    col_notes = find_col(ws, row_hdr, "Notes")

    for row in range(row_hdr + 1, ws.max_row + 1):
        area = ws.cell(row, 1).value
        if not area or area == "Top areas":
            break
        prefixes = AREA_ROLLUP.get(str(area), [])
        if not prefixes:
            continue
        matched = [by_id[mid] for mid in by_id if module_matches_prefix(mid, prefixes)]
        if not matched:
            continue
        avg_area = sum(m["pct"] for m in matched) / len(matched)
        ws.cell(row, 4).value = round(avg_area, 2)  # Combined
        ws.cell(row, 4).number_format = "0%"
        if col_prog:
            ws.cell(row, col_prog).value = round(avg_area, 2)
            ws.cell(row, col_prog).number_format = "0%"
        # rough BE/FE split from audit
        bes, fes = [], []
        for m in matched:
            e = m.get("entry") or audit.get(m["id"], {})
            be = e.get("backend", "")
            fe = e.get("frontend", "")
            bes.append(1.0 if be == "Done" else 0.7 if be == "Partial" else 0.0 if be == "Not Started" else 0.5)
            fes.append(1.0 if fe == "Done" else 0.7 if fe == "Partial" else 0.0 if fe == "Not Started" else 0.5 if fe != "N/A" else None)
        if bes:
            ws.cell(row, 2).value = round(sum(bes) / len(bes), 2)
            ws.cell(row, 2).number_format = "0%"
        fe_vals = [v for v in fes if v is not None]
        if fe_vals:
            ws.cell(row, 3).value = round(sum(fe_vals) / len(fe_vals), 2)
            ws.cell(row, 3).number_format = "0%"


def update_sprint_backlog(wb):
    ws = wb["Sprint Backlog"]
    ws.cell(2, 1).value = f"Prioritized next build items — {REPORT_DATE} audit"
    hr = 4
    row = hr + 1
    for priority, epic, why in SPRINT_BACKLOG:
        ws.cell(row, 1, priority)
        ws.cell(row, 2, epic)
        ws.cell(row, 3, why)
        row += 1
    for clear_row in range(row, row + 4):
        for c in range(1, 4):
            ws.cell(clear_row, c).value = None


def update_legend(wb):
    ws = wb["Legend"]
    ws.cell(2, 1).value = f"Guide for clients and stakeholders — {REPORT_DATE}"
    for row in range(4, 12):
        label = ws.cell(row, 1).value
        if label and ("29-Jun" in str(label) or "30-Jun" in str(label) or "24-Jun" in str(label)):
            ws.cell(row, 1).value = str(label).replace("29-Jun", "01-Jul").replace("30-Jun", "01-Jul").replace("24-Jun", "01-Jul")
        desc = ws.cell(row, 2).value
        if desc and ("24-Jun" in str(desc) or "29-Jun" in str(desc) or "30-Jun" in str(desc)):
            ws.cell(row, 2).value = "Progress % reflects current codebase audit"
        if label and "Change" in str(label):
            ws.cell(row, 1).value = "Progress %"
            ws.cell(row, 2).value = "Current completion from code audit (01-Jul-2026)"


def apply_formatting(wb):
    sheets = [
        ("All Modules", 4, 4),
        ("By User Role", 4, 4),
        ("Critical Path", 4, 5),
        ("Dashboard", 8, 9),
        ("Phase Overview", 4, 5),
    ]
    for sheet_name, hdr, start in sheets:
        ws = wb[sheet_name]
        col_prog = find_col(ws, hdr, COL_PROGRESS) or find_col(ws, hdr, f"Avg {COL_PROGRESS}")
        if not col_prog:
            continue
        letter = get_column_letter(col_prog)
        last_row = ws.max_row
        for row in range(start, last_row + 1):
            cell = ws.cell(row, col_prog)
            if to_float(cell.value) is not None:
                cell.number_format = "0%"
        ws.conditional_formatting.add(
            f"{letter}{start}:{letter}{last_row}",
            DataBarRule(
                start_type="num", start_value=0,
                end_type="num", end_value=1,
                color=DATA_BAR_COLOR, showValue=True,
            ),
        )


def main():
    if not WORKBOOK.exists():
        raise SystemExit(f"Workbook not found: {WORKBOOK}")
    if not AUDIT_JSON.exists():
        raise SystemExit(f"Audit data not found: {AUDIT_JSON}")

    audit = load_audit()
    if len(audit) < 150:
        raise SystemExit(f"Audit incomplete: {len(audit)} modules (expected 158)")

    wb = openpyxl.load_workbook(WORKBOOK)
    rows_data = apply_audit_to_all_modules(wb, audit)
    apply_audit_to_by_role(wb, audit)
    apply_audit_to_critical_path(wb, audit)
    recompute_phase_overview(wb, rows_data)
    recompute_dashboard(wb, rows_data, audit)
    update_sprint_backlog(wb)
    update_legend(wb)
    apply_formatting(wb)

    out = WORKBOOK_TMP
    try:
        wb.save(WORKBOOK)
        out = WORKBOOK
    except PermissionError:
        wb.save(WORKBOOK_TMP)
        print(f"NOTE: {WORKBOOK.name} is locked — saved to {WORKBOOK_TMP.name}")
    avg = sum(r["pct"] for r in rows_data) / len(rows_data) * 100
    done = sum(1 for r in rows_data if r["status"] == "done")
    partial = sum(1 for r in rows_data if r["status"] == "partial")
    print(f"Rebuilt {out}")
    print(f"  Modules: {len(rows_data)} | Audit entries: {len(audit)}")
    print(f"  Average: {avg:.1f}% | Done: {done} | Partial: {partial} | Not started: {len(rows_data)-done-partial}")


if __name__ == "__main__":
    main()
