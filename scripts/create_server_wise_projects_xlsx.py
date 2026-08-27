"""Create Server_Wise_Projects.xlsx — one workbook, projects grouped by server."""

from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "Server_Wise_Projects.xlsx"

header_fill = PatternFill("solid", fgColor="1F4E79")
header_font = Font(bold=True, color="FFFFFF")
thin = Border(
    left=Side(style="thin", color="D0D7DE"),
    right=Side(style="thin", color="D0D7DE"),
    top=Side(style="thin", color="D0D7DE"),
    bottom=Side(style="thin", color="D0D7DE"),
)
alt_fill = PatternFill("solid", fgColor="F2F7FB")
wrap = Alignment(vertical="center", wrap_text=True)
center_wrap = Alignment(horizontal="center", vertical="center", wrap_text=True)


def style_header(ws, headers):
    for col, h in enumerate(headers, 1):
        cell = ws.cell(1, col, h)
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = center_wrap
        cell.border = thin
    ws.row_dimensions[1].height = 28
    ws.freeze_panes = "A2"


def fill_rows(ws, headers, sample, extra_empty=15):
    total = 1 + extra_empty
    for r in range(2, 2 + total):
        for c in range(1, len(headers) + 1):
            value = sample[c - 1] if r == 2 and sample else ""
            cell = ws.cell(r, c, value)
            cell.border = thin
            cell.alignment = wrap
            if r % 2 == 0:
                cell.fill = alt_fill
    last = 1 + total
    ws.auto_filter.ref = f"A1:{get_column_letter(len(headers))}{last}"
    return last


def set_widths(ws, widths):
    for i, w in enumerate(widths, 1):
        ws.column_dimensions[get_column_letter(i)].width = w


def main():
    wb = Workbook()

    # --- Sheet 1: Projects by Server ---
    ws = wb.active
    ws.title = "Projects by Server"
    headers = [
        "Server Name",
        "IP / Host",
        "Provider",
        "Environment",
        "Project Name",
        "Project Path",
        "Tech Stack",
        "URL / Domain",
        "Port / Service",
        "Status",
        "Owner",
        "Notes",
    ]
    style_header(ws, headers)
    sample = [
        "Hostinger VPS",
        "YOUR_VPS_IP",
        "Hostinger",
        "Production",
        "ReserveBites",
        "/var/www/reservebites",
        "Django (Daphne) + React + Nginx + MySQL + Redis",
        "https://reservebites.com",
        "Nginx :443 → Daphne :8000",
        "Active",
        "",
        "See docs/DEPLOY_HOSTINGER.md",
    ]
    last = fill_rows(ws, headers, sample, extra_empty=15)
    set_widths(ws, [18, 16, 12, 14, 18, 28, 42, 28, 26, 12, 14, 40])

    dv_status = DataValidation(
        type="list",
        formula1='"Active,Staging,Dev,Stopped,Planned"',
        allow_blank=True,
    )
    ws.add_data_validation(dv_status)
    dv_status.add(f"J2:J{last}")

    dv_env = DataValidation(
        type="list",
        formula1='"Production,Staging,Development,Local"',
        allow_blank=True,
    )
    ws.add_data_validation(dv_env)
    dv_env.add(f"D2:D{last}")

    # --- Sheet 2: Servers ---
    ws2 = wb.create_sheet("Servers")
    server_headers = [
        "Server Name",
        "IP / Host",
        "Provider",
        "OS",
        "CPU / RAM",
        "SSH User",
        "SSH Port",
        "Region",
        "Monthly Cost",
        "Purpose",
        "Notes",
    ]
    style_header(ws2, server_headers)
    server_sample = [
        "Hostinger VPS",
        "YOUR_VPS_IP",
        "Hostinger",
        "Ubuntu",
        "",
        "root",
        "22",
        "",
        "",
        "ReserveBites production",
        "Fill IP from Hostinger VPS → SSH access",
    ]
    fill_rows(ws2, server_headers, server_sample, extra_empty=9)
    set_widths(ws2, [18, 16, 12, 12, 12, 12, 10, 12, 14, 28, 36])

    # --- Sheet 3: How to use ---
    ws3 = wb.create_sheet("How to use")
    ws3["A1"] = "Server-wise Projects — how to use"
    ws3["A1"].font = Font(bold=True, size=14, color="1F4E79")
    tips = [
        "",
        '1. Start on the "Servers" sheet — one row per machine (VPS, shared host, cloud VM).',
        '2. On "Projects by Server", add one row per project. Repeat the same Server Name for all projects on that server.',
        "3. Filter by Server Name (column A) to see all projects on one server.",
        "4. Use Status and Environment dropdowns; leave Notes for deploy path, cron, SSL, etc.",
        "5. Replace YOUR_VPS_IP and blank cells with real values. Delete the sample row if not needed.",
        "",
        "Tip: Sort or filter by Server Name to get a clean server-wise view in one Excel file.",
    ]
    for i, t in enumerate(tips, 1):
        ws3.cell(i, 1, t)
    ws3.column_dimensions["A"].width = 110

    wb.save(OUT)
    print(f"Wrote {OUT}")


if __name__ == "__main__":
    main()
