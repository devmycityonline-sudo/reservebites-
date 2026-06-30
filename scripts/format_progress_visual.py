"""Apply percentage format, data bars, and orange highlights to 29/june column."""

from __future__ import annotations

import sys

import openpyxl
from openpyxl.formatting.rule import DataBarRule
from openpyxl.styles import Font, PatternFill
from openpyxl.utils import get_column_letter

WB_PATH = "ReserveBites_Progress_Report.xlsx"
COL_29 = "29/june"
COL_24 = "24-Jun-2026"

# Match existing 24-Jun update highlight (amber/gold)
UPDATE_FILL = PatternFill(start_color="F9C74F", end_color="F9C74F", fill_type="solid")
UPDATE_FONT = Font(bold=True, color="1F2937")
DATA_BAR_COLOR = "638EC6"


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
    if isinstance(value, str) and value.startswith("="):
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def format_sheet(ws, header_row: int, data_start: int, data_end: int | None = None):
    col_24 = find_col(ws, header_row, COL_24)
    col_29 = find_col(ws, header_row, COL_29)
    if not col_29:
        print(f"  skip {ws.title}: no {COL_29} column")
        return

    last_row = data_end or ws.max_row
    letter_29 = get_column_letter(col_29)
    updated_count = 0

    for row in range(data_start, last_row + 1):
        cell_29 = ws.cell(row, col_29)
        value_29 = to_float(cell_29.value)

        if isinstance(cell_29.value, (int, float)) or (
            isinstance(cell_29.value, str) and str(cell_29.value).startswith("=")
        ):
            cell_29.number_format = "0%"

        if value_29 is None:
            cell_29.fill = PatternFill(fill_type=None)
            continue

        prev = to_float(ws.cell(row, col_24).value) if col_24 else None
        if prev is not None and value_29 > prev + 0.004:
            cell_29.fill = UPDATE_FILL
            cell_29.font = UPDATE_FONT
            updated_count += 1
        else:
            cell_29.fill = PatternFill(fill_type=None)
            cell_29.font = Font(bold=False)

    cf_range = f"{letter_29}{data_start}:{letter_29}{last_row}"
    ws.conditional_formatting.add(
        cf_range,
        DataBarRule(
            start_type="num",
            start_value=0,
            end_type="num",
            end_value=1,
            color=DATA_BAR_COLOR,
            showValue=True,
        ),
    )
    print(f"  {ws.title}: col {letter_29}, {updated_count} cells highlighted orange")


def add_legend(ws, col_29: int, header_row: int):
    legend_row = header_row - 1
    if legend_row < 1:
        return
    cell = ws.cell(legend_row, col_29)
    if cell.value:
        return
    cell.value = "Orange = progress up vs 24-Jun"
    cell.font = Font(italic=True, size=9, color="92400E")
    cell.fill = UPDATE_FILL


def main(path: str = WB_PATH):
    wb = openpyxl.load_workbook(path)

    format_sheet(wb["Summary"], header_row=5, data_start=6, data_end=23)
    col_29 = find_col(wb["Summary"], 5, COL_29)
    if col_29:
        add_legend(wb["Summary"], col_29, 5)

    format_sheet(wb["All Modules"], header_row=3, data_start=4)
    col_29 = find_col(wb["All Modules"], 3, COL_29)
    if col_29:
        add_legend(wb["All Modules"], col_29, 3)

    format_sheet(wb["By User Role"], header_row=3, data_start=4)
    col_29 = find_col(wb["By User Role"], 3, COL_29)
    if col_29:
        add_legend(wb["By User Role"], col_29, 3)

    format_sheet(wb["Critical Path"], header_row=4, data_start=5)
    col_29 = find_col(wb["Critical Path"], 4, COL_29)
    if col_29:
        add_legend(wb["Critical Path"], col_29, 4)

    try:
        wb.save(path)
        print(f"Saved {path}")
    except PermissionError:
        alt = path.replace(".xlsx", "_formatted.xlsx")
        wb.save(alt)
        print(f"File locked. Saved as {alt}")


if __name__ == "__main__":
    target = sys.argv[1] if len(sys.argv) > 1 else WB_PATH
    main(target)
