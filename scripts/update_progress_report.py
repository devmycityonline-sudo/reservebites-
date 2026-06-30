"""Add 29/june column to ReserveBites progress report with updated percentages."""

import openpyxl

COL_NAME = "29/june"
WB_PATH = "ReserveBites_Progress_Report.xlsx"

MODULE_UPDATES = {
    "INF-05": 0.58,
    "OWN-REST-06": 0.92,
    "OWN-OPS-02": 0.88,
    "OWN-OPS-05": 0.78,
    "OWN-OPS-06": 0.90,
    "OWN-OPS-10": 0.90,
    "OWN-OPS-11": 0.85,
    "OWN-OPS-13": 0.72,
    "STAFF-01": 0.92,
    "STAFF-03": 0.90,
    "STAFF-07": 0.90,
    "STAFF-08": 0.82,
    "ADM-09": 0.55,
    "ORD-01": 0.92,
    "ORD-04": 0.88,
    "ORD-06": 0.82,
    "ORD-09": 0.35,
    "PAY-03": 0.88,
    "PAY-04": 0.48,
    "RES-01": 0.88,
    "RES-04": 0.78,
    "POS-01": 0.72,
    "POS-02": 0.45,
    "POS-03": 0.75,
    "NOTIF-01": 0.72,
}

SUMMARY_UPDATES = {
    6: 0.92,
    8: 0.95,
    10: 0.78,
    12: 0.70,
    13: 0.62,
    14: 0.62,
    16: 0.86,
    17: 0.58,
    18: 0.90,
    19: 0.65,
    21: 0.55,
}


def to_float(value):
    if value is None or value == "":
        return None
    if isinstance(value, (int, float)):
        return float(value)
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def insert_col_after(ws, after_col, header_row, title):
    ws.insert_cols(after_col + 1)
    new_col = after_col + 1
    ws.cell(header_row, new_col).value = title
    return new_col


def pick_progress(ws, row, jun24_col, pct_col):
    jun24 = to_float(ws.cell(row, jun24_col).value)
    pct = to_float(ws.cell(row, pct_col).value)
    base = jun24 if jun24 is not None else pct
    module_id = ws.cell(row, 1).value
    if module_id and str(module_id) in MODULE_UPDATES:
        return MODULE_UPDATES[str(module_id)]
    return base


def main():
    wb = openpyxl.load_workbook(WB_PATH)

    ws = wb["All Modules"]
    jun24_col = 11
    pct_col = 10
    new_col = insert_col_after(ws, jun24_col, 3, COL_NAME)
    for row in range(4, ws.max_row + 1):
        module_id = ws.cell(row, 1).value
        if not module_id or str(module_id).startswith("MODULE"):
            continue
        value = pick_progress(ws, row, jun24_col, pct_col)
        if value is not None:
            ws.cell(row, new_col).value = round(value, 2)

    ws = wb["Summary"]
    jun24_col = 6
    new_col = insert_col_after(ws, jun24_col, 5, COL_NAME)
    for row in range(6, 23):
        if row in SUMMARY_UPDATES:
            ws.cell(row, new_col).value = SUMMARY_UPDATES[row]
        else:
            prev = to_float(ws.cell(row, jun24_col).value)
            if prev is not None:
                ws.cell(row, new_col).value = round(prev, 2)
    ws.cell(23, new_col).value = "=AVERAGE(G6:G22)"

    subtitle = ws.cell(3, 2).value
    if subtitle and "24-Jun-2026" in str(subtitle):
        ws.cell(3, 2).value = str(subtitle).replace(
            "24-Jun-2026", "29-Jun-2026 (updated)"
        )

    ws = wb["By User Role"]
    jun24_col = 7
    pct_col = 6
    new_col = insert_col_after(ws, jun24_col, 3, COL_NAME)
    for row in range(4, ws.max_row + 1):
        module_id = ws.cell(row, 2).value
        role_cell = str(ws.cell(row, 1).value or "")
        if not module_id or "sub-features" in role_cell:
            continue
        jun24 = to_float(ws.cell(row, jun24_col).value)
        pct = to_float(ws.cell(row, pct_col).value)
        base = jun24 if jun24 is not None else pct
        value = MODULE_UPDATES.get(str(module_id), base)
        if value is not None:
            ws.cell(row, new_col).value = round(value, 2)

    ws = wb["Critical Path"]
    jun24_col = 7
    pct_col = 6
    new_col = insert_col_after(ws, jun24_col, 4, COL_NAME)
    for row in range(5, ws.max_row + 1):
        module_id = ws.cell(row, 1).value
        if not module_id:
            continue
        value = pick_progress(ws, row, jun24_col, pct_col)
        if value is not None:
            ws.cell(row, new_col).value = round(value, 2)

    wb.save(WB_PATH)
    print(f"Updated {WB_PATH}")


def apply_percentage_format():
    wb = openpyxl.load_workbook(WB_PATH)
    from openpyxl.utils import get_column_letter

    def find_col(ws, header_row, name):
        for col in range(1, ws.max_column + 1):
            if ws.cell(header_row, col).value == name:
                return col
        return None

    def format_pct_col(ws, col, start_row, end_row):
        if not col:
            return 0
        count = 0
        for row in range(start_row, end_row + 1):
            cell = ws.cell(row, col)
            value = cell.value
            if isinstance(value, (int, float)) or (
                isinstance(value, str) and value.startswith("=")
            ):
                cell.number_format = "0%"
                count += 1
        return count

    sheets = [
        ("Summary", 5, 6, 23),
        ("All Modules", 3, 4, None),
        ("By User Role", 3, 4, None),
        ("Critical Path", 4, 5, None),
    ]

    for sheet_name, header_row, start_row, end_row in sheets:
        ws = wb[sheet_name]
        last_row = end_row or ws.max_row
        col = find_col(ws, header_row, COL_NAME)
        count = format_pct_col(ws, col, start_row, last_row)
        col_letter = get_column_letter(col) if col else "?"
        print(f"{sheet_name}: column {col_letter}, formatted {count} cells")

    wb.save(WB_PATH)
    print(f"Applied percentage format to {COL_NAME} columns")


if __name__ == "__main__":
    import sys

    if len(sys.argv) > 1 and sys.argv[1] == "--format-only":
        apply_percentage_format()
    else:
        main()
        apply_percentage_format()
