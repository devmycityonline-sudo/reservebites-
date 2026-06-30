"""
Generate ReserveBites Progress Report — styled Excel workbook (Jun 29, 2026).
"""

from __future__ import annotations

import re
from collections import defaultdict
from datetime import date
from pathlib import Path

import openpyxl
from openpyxl.chart import BarChart, Reference
from openpyxl.chart.label import DataLabelList
from openpyxl.formatting.rule import DataBarRule, FormulaRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "ReserveBites_Progress_Report.xlsx"
OUTPUT = ROOT / "ReserveBites_Progress_Report_Jun29.xlsx"
REPORT_DATE = date(2026, 6, 29)

# Brand palette
C_ORANGE = "F97316"
C_ORANGE_DARK = "EA580C"
C_NAVY = "1E293B"
C_SLATE = "334155"
C_LIGHT = "F8FAFC"
C_WHITE = "FFFFFF"
C_GREEN_BG = "DCFCE7"
C_GREEN_FG = "166534"
C_AMBER_BG = "FEF3C7"
C_AMBER_FG = "92400E"
C_RED_BG = "FEE2E2"
C_RED_FG = "991B1B"
C_UPDATE_BG = "F9C74F"
C_BLUE_BAR = "638EC6"

THIN = Side(style="thin", color="E2E8F0")
BORDER = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)

FONT_TITLE = Font(name="Calibri", size=18, bold=True, color=C_WHITE)
FONT_SUB = Font(name="Calibri", size=11, color="CBD5E1")
FONT_HDR = Font(name="Calibri", size=10, bold=True, color=C_WHITE)
FONT_BODY = Font(name="Calibri", size=10, color=C_SLATE)
FONT_BOLD = Font(name="Calibri", size=10, bold=True, color=C_SLATE)
FONT_PHASE = Font(name="Calibri", size=11, bold=True, color=C_ORANGE_DARK)
FONT_KPI = Font(name="Calibri", size=22, bold=True, color=C_ORANGE_DARK)
FONT_KPI_LBL = Font(name="Calibri", size=9, color=C_SLATE)

FILL_NAVY = PatternFill("solid", fgColor=C_NAVY)
FILL_ORANGE = PatternFill("solid", fgColor=C_ORANGE)
FILL_LIGHT = PatternFill("solid", fgColor=C_LIGHT)
FILL_PHASE = PatternFill("solid", fgColor="FFF7ED")
FILL_UPDATE = PatternFill("solid", fgColor=C_UPDATE_BG)


def clean_phase_name(phase: str, phase_num: int) -> str:
    if not phase:
        return f"Phase {phase_num}"
    match = re.search(r"MODULE\s+(\d+)\s*(.*)", phase, re.I | re.DOTALL)
    if not match:
        return f"Phase {phase_num}"
    rest = match.group(2)
    rest = re.sub(r"[^\x20-\x7E]", " ", rest)
    rest = re.sub(r"\s+", " ", rest).strip(" -")
    return rest or f"Phase {phase_num}"


def pct(v) -> float | None:
    if v is None or v == "":
        return None
    if isinstance(v, (int, float)):
        return float(v)
    return None


def pct_str(v) -> str:
    p = pct(v)
    return "—" if p is None else f"{p * 100:.0f}%"


def status_style(status: str | None):
    s = (status or "").strip().lower()
    if s == "done":
        return PatternFill("solid", fgColor=C_GREEN_BG), Font(name="Calibri", size=10, bold=True, color=C_GREEN_FG)
    if s in {"partial", "in progress"}:
        return PatternFill("solid", fgColor=C_AMBER_BG), Font(name="Calibri", size=10, bold=True, color=C_AMBER_FG)
    if s in {"not started", "n/a"}:
        return PatternFill("solid", fgColor=C_RED_BG), Font(name="Calibri", size=10, bold=True, color=C_RED_FG)
    return PatternFill("solid", fgColor=C_LIGHT), FONT_BODY


def style_header_row(ws, row: int, cols: int):
    for c in range(1, cols + 1):
        cell = ws.cell(row, c)
        cell.fill = FILL_NAVY
        cell.font = FONT_HDR
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        cell.border = BORDER


def style_title_block(ws, title: str, subtitle: str, merge_to_col: int = 10):
    ws.merge_cells(start_row=1, start_column=1, end_row=1, end_column=merge_to_col)
    ws.merge_cells(start_row=2, start_column=1, end_row=2, end_column=merge_to_col)
    t = ws.cell(1, 1, title)
    t.fill = FILL_ORANGE
    t.font = FONT_TITLE
    t.alignment = Alignment(horizontal="left", vertical="center")
    ws.row_dimensions[1].height = 34
    s = ws.cell(2, 1, subtitle)
    s.fill = PatternFill("solid", fgColor=C_ORANGE_DARK)
    s.font = FONT_SUB
    s.alignment = Alignment(horizontal="left", vertical="center")
    ws.row_dimensions[2].height = 22


def add_pct_bar(ws, col_letter: str, start_row: int, end_row: int):
    ws.conditional_formatting.add(
        f"{col_letter}{start_row}:{col_letter}{end_row}",
        DataBarRule(
            start_type="num",
            start_value=0,
            end_type="num",
            end_value=1,
            color=C_BLUE_BAR,
            showValue=True,
        ),
    )


def load_source_data():
    wb = openpyxl.load_workbook(SOURCE, data_only=True)
    modules = []
    phase = ""
    ws = wb["All Modules"]
    for r in range(4, ws.max_row + 1):
        mid = ws.cell(r, 1).value
        if mid and str(mid).startswith("MODULE"):
            phase = str(mid)
            continue
        if not mid:
            continue
        j24 = pct(ws.cell(r, 11).value)
        j29 = pct(ws.cell(r, 12).value)
        modules.append(
            {
                "phase": phase,
                "phase_num": int(re.search(r"MODULE\s+(\d+)", phase).group(1)) if re.search(r"MODULE\s+(\d+)", phase) else 99,
                "id": str(mid),
                "name": ws.cell(r, 2).value or "",
                "sub": ws.cell(r, 3).value or "",
                "layer": ws.cell(r, 4).value or "",
                "role": ws.cell(r, 5).value or "",
                "desc": ws.cell(r, 6).value or "",
                "be": ws.cell(r, 7).value or "",
                "fe": ws.cell(r, 8).value or "",
                "status": ws.cell(r, 9).value or "",
                "pct": pct(ws.cell(r, 10).value),
                "jun24": j24,
                "jun29": j29 if j29 is not None else j24,
                "done": ws.cell(r, 14).value or "",
                "pending": ws.cell(r, 15).value or "",
                "api": ws.cell(r, 16).value or "",
                "priority": ws.cell(r, 17).value or "",
                "notes": ws.cell(r, 18).value or "",
            }
        )

    summary = []
    ws = wb["Summary"]
    for r in range(6, 23):
        area = ws.cell(r, 2).value
        if not area or area == "OVERALL PROJECT":
            continue
        summary.append(
            {
                "area": area,
                "backend": pct(ws.cell(r, 3).value),
                "frontend": pct(ws.cell(r, 4).value),
                "combined": pct(ws.cell(r, 5).value),
                "jun24": pct(ws.cell(r, 6).value),
                "jun29": pct(ws.cell(r, 7).value),
                "notes": ws.cell(r, 8).value or "",
            }
        )

    by_role = []
    ws = wb["By User Role"]
    for r in range(4, ws.max_row + 1):
        if not ws.cell(r, 2).value or "sub-features" in str(ws.cell(r, 1).value or ""):
            continue
        by_role.append(
            {
                "role": ws.cell(r, 1).value,
                "id": ws.cell(r, 2).value,
                "name": ws.cell(r, 3).value,
                "sub": ws.cell(r, 4).value,
                "status": ws.cell(r, 5).value,
                "pct": pct(ws.cell(r, 6).value),
                "jun24": pct(ws.cell(r, 7).value),
                "jun29": pct(ws.cell(r, 8).value),
                "priority": ws.cell(r, 9).value,
            }
        )

    critical = []
    ws = wb["Critical Path"]
    for r in range(5, ws.max_row + 1):
        if not ws.cell(r, 1).value:
            continue
        critical.append(
            {
                "id": ws.cell(r, 1).value,
                "name": ws.cell(r, 2).value,
                "sub": ws.cell(r, 3).value,
                "role": ws.cell(r, 4).value,
                "status": ws.cell(r, 5).value,
                "pct": pct(ws.cell(r, 6).value),
                "jun24": pct(ws.cell(r, 7).value),
                "jun29": pct(ws.cell(r, 8).value),
                "pending": ws.cell(r, 9).value or "",
                "api": ws.cell(r, 10).value or "",
                "priority": ws.cell(r, 11).value or "",
                "notes": ws.cell(r, 12).value or "",
            }
        )

    return modules, summary, by_role, critical


def build_dashboard(wb, modules, summary):
    ws = wb.active
    ws.title = "Dashboard"
    style_title_block(
        ws,
        "RESERVEBITES — PROJECT PROGRESS DASHBOARD",
        f"Django REST + React/TS/Vite + MySQL  |  Report: {REPORT_DATE.strftime('%d-%b-%Y')}  |  158 sub-features across 23 phases",
        12,
    )

    avg_jun29 = sum(m["jun29"] or 0 for m in modules) / len(modules)
    done = sum(1 for m in modules if (m["status"] or "").lower() == "done")
    partial = sum(1 for m in modules if (m["status"] or "").lower() == "partial")
    not_started = sum(1 for m in modules if (m["status"] or "").lower() == "not started")
    improved = sum(1 for m in modules if m["jun29"] and m["jun24"] and m["jun29"] > m["jun24"] + 0.004)

    kpis = [
        ("Overall Progress", f"{avg_jun29 * 100:.0f}%", "29-Jun snapshot"),
        ("Modules Done", str(done), f"of {len(modules)} sub-features"),
        ("In Progress", str(partial), "Partial implementation"),
        ("Not Started", str(not_started), "Remaining build"),
        ("Updated Since 24-Jun", str(improved), "Orange cells in detail sheets"),
    ]
    row = 4
    for i, (label, value, hint) in enumerate(kpis):
        col = 1 + i * 2
        for r, (text, font) in enumerate([(value, FONT_KPI), (label, FONT_BOLD), (hint, FONT_KPI_LBL)]):
            cell = ws.cell(row + r, col, text)
            cell.font = font
            cell.fill = FILL_LIGHT
            cell.border = BORDER
            cell.alignment = Alignment(horizontal="center", vertical="center")
        ws.column_dimensions[get_column_letter(col)].width = 16

    # Area progress table
    row = 8
    headers = ["Area", "Backend", "Frontend", "Combined", "24-Jun", "29-Jun", "Change", "Notes"]
    for c, h in enumerate(headers, 1):
        ws.cell(row, c, h)
    style_header_row(ws, row, len(headers))
    row += 1
    for item in summary:
        ch = None
        if item["jun29"] is not None and item["jun24"] is not None:
            ch = item["jun29"] - item["jun24"]
        ws.cell(row, 1, item["area"]).font = FONT_BOLD
        for c, key in enumerate(["backend", "frontend", "combined", "jun24", "jun29"], 2):
            v = item[key]
            cell = ws.cell(row, c, v)
            cell.number_format = "0%"
            cell.alignment = Alignment(horizontal="center")
        ch_cell = ws.cell(row, 7)
        if ch is not None:
            ch_cell.value = ch
            ch_cell.number_format = "+0%;-0%;—"
            if ch > 0.004:
                ch_cell.fill = FILL_UPDATE
                ch_cell.font = FONT_BOLD
        ws.cell(row, 8, item["notes"]).font = FONT_BODY
        row += 1

    add_pct_bar(ws, "F", 9, row - 1)
    widths = [34, 10, 10, 10, 10, 10, 10, 48]
    for i, w in enumerate(widths, 1):
        ws.column_dimensions[get_column_letter(i)].width = w
    ws.freeze_panes = "A9"

    # Chart
    chart_row = row + 2
    ws.cell(chart_row, 1, "Top areas — 29-Jun progress").font = FONT_BOLD
    chart = BarChart()
    chart.type = "bar"
    chart.title = "Area Progress (29-Jun)"
    chart.style = 10
    chart.y_axis.title = "Area"
    chart.x_axis.title = "Completion"
    data = Reference(ws, min_col=6, min_row=8, max_row=8 + len(summary))
    cats = Reference(ws, min_col=1, min_row=9, max_row=8 + len(summary))
    chart.add_data(data, titles_from_data=True)
    chart.set_categories(cats)
    chart.height = 12
    chart.width = 22
    chart.dataLabels = DataLabelList()
    chart.dataLabels.showVal = True
    ws.add_chart(chart, f"A{chart_row + 1}")


def build_phase_overview(wb, modules):
    ws = wb.create_sheet("Phase Overview")
    style_title_block(ws, "PHASE OVERVIEW", "Completion by project phase — 29-Jun-2026", 10)
    headers = ["Phase", "Modules", "Done", "Partial", "Not Started", "Avg 24-Jun", "Avg 29-Jun", "Change", "Status"]
    hr = 4
    for c, h in enumerate(headers, 1):
        ws.cell(hr, c, h)
    style_header_row(ws, hr, len(headers))

    phases: dict[str, list] = defaultdict(list)
    for m in modules:
        phases[m["phase"]].append(m)

    row = hr + 1
    for phase in sorted(phases.keys(), key=lambda p: phases[p][0]["phase_num"]):
        items = phases[phase]
        done = sum(1 for i in items if (i["status"] or "").lower() == "done")
        partial = sum(1 for i in items if (i["status"] or "").lower() == "partial")
        ns = sum(1 for i in items if (i["status"] or "").lower() == "not started")
        avg24 = sum(i["jun24"] or 0 for i in items) / len(items)
        avg29 = sum(i["jun29"] or 0 for i in items) / len(items)
        ch = avg29 - avg24
        short = clean_phase_name(phase, items[0]["phase_num"])
        ws.cell(row, 1, short).font = FONT_BOLD
        ws.cell(row, 2, len(items)).alignment = Alignment(horizontal="center")
        ws.cell(row, 3, done)
        ws.cell(row, 4, partial)
        ws.cell(row, 5, ns)
        for c, v in enumerate([avg24, avg29], 6):
            cell = ws.cell(row, c, v)
            cell.number_format = "0%"
            cell.alignment = Alignment(horizontal="center")
        ch_cell = ws.cell(row, 8, ch)
        ch_cell.number_format = "+0%;-0%;—"
        if ch > 0.004:
            ch_cell.fill = FILL_UPDATE
        status = "Strong" if avg29 >= 0.85 else "On Track" if avg29 >= 0.6 else "Needs Work"
        st_cell = ws.cell(row, 9, status)
        fill, font = status_style("Done" if avg29 >= 0.85 else "Partial" if avg29 >= 0.5 else "Not Started")
        st_cell.fill = fill
        st_cell.font = font
        st_cell.alignment = Alignment(horizontal="center")
        row += 1

    add_pct_bar(ws, "G", hr + 1, row - 1)
    ws.freeze_panes = f"A{hr + 1}"
    widths = [42, 10, 8, 8, 12, 12, 12, 10, 14]
    for i, w in enumerate(widths, 1):
        ws.column_dimensions[get_column_letter(i)].width = w


def build_all_modules(wb, modules):
    ws = wb.create_sheet("All Modules")
    style_title_block(
        ws,
        "ALL MODULES — DETAILED TRACKER",
        "Orange 29-Jun cells = progress increased since 24-Jun  |  Blue bars = completion %",
        18,
    )
    headers = [
        "Phase",
        "Module ID",
        "Module Name",
        "Sub-Feature",
        "Layer",
        "User Role",
        "Description",
        "Backend",
        "Frontend",
        "Overall Status",
        "Baseline %",
        "24-Jun",
        "29-Jun",
        "Change",
        "Priority",
        "What's Done",
        "What's Pending",
        "API / Routes",
        "Notes",
    ]
    hr = 4
    for c, h in enumerate(headers, 1):
        ws.cell(hr, c, h)
    style_header_row(ws, hr, len(headers))

    row = hr + 1
    current_phase = None
    for m in sorted(modules, key=lambda x: (x["phase_num"], x["id"])):
        if m["phase"] != current_phase:
            current_phase = m["phase"]
            ws.merge_cells(start_row=row, start_column=1, end_row=row, end_column=len(headers))
            pc = ws.cell(row, 1, clean_phase_name(current_phase, m["phase_num"]))
            pc.fill = FILL_PHASE
            pc.font = FONT_PHASE
            pc.alignment = Alignment(vertical="center")
            ws.row_dimensions[row].height = 22
            row += 1

        vals = [
            "",
            m["id"],
            m["name"],
            m["sub"],
            m["layer"],
            m["role"],
            m["desc"],
            m["be"],
            m["fe"],
            m["status"],
            m["pct"],
            m["jun24"],
            m["jun29"],
            (m["jun29"] - m["jun24"]) if m["jun29"] is not None and m["jun24"] is not None else None,
            m["priority"],
            m["done"],
            m["pending"],
            m["api"],
            m["notes"],
        ]
        for c, v in enumerate(vals, 1):
            cell = ws.cell(row, c, v)
            cell.font = FONT_BODY
            cell.border = BORDER
            cell.alignment = Alignment(vertical="top", wrap_text=c in {7, 16, 17, 18, 19})
            if c in {11, 12, 13} and v is not None:
                cell.number_format = "0%"
                cell.alignment = Alignment(horizontal="center")
            if c == 14 and v is not None:
                cell.number_format = "+0%;-0%;—"
                cell.alignment = Alignment(horizontal="center")
            if c == 10:
                fill, font = status_style(str(v))
                cell.fill = fill
                cell.font = font
                cell.alignment = Alignment(horizontal="center")
            if c in {8, 9} and v:
                fill, font = status_style(str(v) if str(v) != "N/A" else "Done")
                cell.fill = fill
                cell.font = font
                cell.alignment = Alignment(horizontal="center")
        j29_cell = ws.cell(row, 13)
        if m["jun29"] and m["jun24"] and m["jun29"] > m["jun24"] + 0.004:
            j29_cell.fill = FILL_UPDATE
            j29_cell.font = FONT_BOLD
        row += 1

    add_pct_bar(ws, "M", hr + 1, row - 1)
    ws.auto_filter.ref = f"A{hr}:S{row - 1}"
    ws.freeze_panes = f"A{hr + 1}"
    widths = [6, 12, 22, 24, 10, 14, 36, 10, 10, 12, 10, 9, 9, 9, 10, 36, 36, 28, 24]
    for i, w in enumerate(widths, 1):
        ws.column_dimensions[get_column_letter(i)].width = w


def build_by_role(wb, by_role):
    ws = wb.create_sheet("By User Role")
    style_title_block(ws, "BREAKDOWN BY USER ROLE", "Per-role feature completion — 29-Jun-2026", 10)
    headers = ["User Role", "Module ID", "Module Name", "Sub-Feature", "Status", "Baseline %", "24-Jun", "29-Jun", "Change", "Priority"]
    hr = 4
    for c, h in enumerate(headers, 1):
        ws.cell(hr, c, h)
    style_header_row(ws, hr, len(headers))

    row = hr + 1
    current_role = None
    for item in by_role:
        role = item["role"]
        if role != current_role:
            current_role = role
            ws.merge_cells(start_row=row, start_column=1, end_row=row, end_column=len(headers))
            rc = ws.cell(row, 1, role)
            rc.fill = FILL_PHASE
            rc.font = FONT_PHASE
            row += 1
        ch = None
        if item["jun29"] is not None and item["jun24"] is not None:
            ch = item["jun29"] - item["jun24"]
        vals = [role, item["id"], item["name"], item["sub"], item["status"], item["pct"], item["jun24"], item["jun29"], ch, item["priority"]]
        for c, v in enumerate(vals, 1):
            cell = ws.cell(row, c, v)
            cell.border = BORDER
            cell.font = FONT_BODY
            if c in {6, 7, 8} and v is not None:
                cell.number_format = "0%"
                cell.alignment = Alignment(horizontal="center")
            if c == 9 and v is not None:
                cell.number_format = "+0%;-0%;—"
            if c == 5:
                fill, font = status_style(str(v))
                cell.fill = fill
                cell.font = font
                cell.alignment = Alignment(horizontal="center")
        j29 = ws.cell(row, 8)
        if item["jun29"] and item["jun24"] and item["jun29"] > item["jun24"] + 0.004:
            j29.fill = FILL_UPDATE
            j29.font = FONT_BOLD
        row += 1

    add_pct_bar(ws, "H", hr + 1, row - 1)
    ws.freeze_panes = f"A{hr + 1}"
    widths = [16, 12, 22, 28, 12, 10, 9, 9, 9, 10]
    for i, w in enumerate(widths, 1):
        ws.column_dimensions[get_column_letter(i)].width = w


def build_critical(wb, critical):
    ws = wb.create_sheet("Critical Path")
    style_title_block(ws, "CRITICAL PATH", "High/Critical priority items not yet complete", 12)
    headers = ["Module ID", "Module Name", "Sub-Feature", "User Role", "Status", "24-Jun", "29-Jun", "Change", "Priority", "Pending", "API", "Notes"]
    hr = 4
    for c, h in enumerate(headers, 1):
        ws.cell(hr, c, h)
    style_header_row(ws, hr, len(headers))

    row = hr + 1
    for item in critical:
        ch = None
        if item["jun29"] is not None and item["jun24"] is not None:
            ch = item["jun29"] - item["jun24"]
        vals = [item["id"], item["name"], item["sub"], item["role"], item["status"], item["jun24"], item["jun29"], ch, item["priority"], item["pending"], item["api"], item["notes"]]
        for c, v in enumerate(vals, 1):
            cell = ws.cell(row, c, v)
            cell.border = BORDER
            cell.font = FONT_BODY
            cell.alignment = Alignment(wrap_text=c in {10, 12})
            if c in {6, 7} and v is not None:
                cell.number_format = "0%"
            if c == 8 and v is not None:
                cell.number_format = "+0%;-0%;—"
            if c == 5:
                fill, font = status_style(str(v))
                cell.fill = fill
                cell.font = font
            if c == 9 and str(v).lower() == "critical":
                cell.fill = PatternFill("solid", fgColor=C_RED_BG)
                cell.font = Font(bold=True, color=C_RED_FG)
        if item["jun29"] and item["jun24"] and item["jun29"] > item["jun24"] + 0.004:
            ws.cell(row, 7).fill = FILL_UPDATE
        row += 1

    ws.freeze_panes = f"A{hr + 1}"


def build_legend(wb):
    ws = wb.create_sheet("Legend")
    style_title_block(ws, "LEGEND & HOW TO READ", "Guide for clients and stakeholders", 6)
    items = [
        ("Done", C_GREEN_BG, C_GREEN_FG, "Fully implemented and usable"),
        ("Partial", C_AMBER_BG, C_AMBER_FG, "Started — UI and/or API incomplete"),
        ("Not Started", C_RED_BG, C_RED_FG, "Not built yet"),
        ("Orange 29-Jun cell", C_UPDATE_BG, C_SLATE, "Progress increased since 24-Jun report"),
        ("Blue data bar", C_BLUE_BAR, C_SLATE, "Visual completion percentage"),
        ("+Change column", C_LIGHT, C_SLATE, "Positive = improvement since last report"),
    ]
    row = 4
    for label, bg, fg, desc in items:
        ws.cell(row, 1, label).fill = PatternFill("solid", fgColor=bg)
        ws.cell(row, 1, label).font = Font(bold=True, color=fg)
        ws.cell(row, 2, desc).font = FONT_BODY
        row += 1
    ws.column_dimensions["A"].width = 22
    ws.column_dimensions["B"].width = 50


def build_sprint_backlog(wb):
    ws = wb.create_sheet("Sprint Backlog")
    style_title_block(ws, "RECOMMENDED SPRINT BACKLOG", "Next build priorities to reach marketplace MVP", 4)
    items = [
        (1, "Public Restaurant + Menu API", "Unblocks customer browse-to-order flow"),
        (2, "Customer Cart + Place Order API", "Core marketplace transaction"),
        (3, "Payment Gateway (Razorpay)", "Online checkout completion"),
        (4, "Delivery Assignment Flow", "Connect orders to delivery agents"),
        (5, "Customer Order Tracking (live)", "Real status from backend, not mock"),
        (6, "Admin Orders + Financials (live data)", "Replace mock admin ops pages"),
        (7, "Production hardening", "DEBUG off, CI/CD, env secrets"),
    ]
    hr = 4
    for c, h in enumerate(["Priority", "Module / Epic", "Why"], 1):
        ws.cell(hr, c, h)
    style_header_row(ws, hr, 3)
    row = hr + 1
    for p, mod, why in items:
        ws.cell(row, 1, p).alignment = Alignment(horizontal="center")
        ws.cell(row, 1, p).font = FONT_BOLD
        ws.cell(row, 2, mod).font = FONT_BOLD
        ws.cell(row, 3, why).font = FONT_BODY
        row += 1
    ws.column_dimensions["A"].width = 10
    ws.column_dimensions["B"].width = 36
    ws.column_dimensions["C"].width = 48


def main():
    modules, summary, by_role, critical = load_source_data()
    wb = openpyxl.Workbook()
    build_dashboard(wb, modules, summary)
    build_phase_overview(wb, modules)
    build_all_modules(wb, modules)
    build_by_role(wb, by_role)
    build_critical(wb, critical)
    build_sprint_backlog(wb)
    build_legend(wb)
    wb.save(OUTPUT)
    print(f"Created {OUTPUT}")
    print(f"  Sheets: {', '.join(wb.sheetnames)}")
    print(f"  Modules: {len(modules)} | Phases: {len(set(m['phase'] for m in modules))}")


if __name__ == "__main__":
    main()
