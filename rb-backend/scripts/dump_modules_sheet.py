import openpyxl

wb = openpyxl.load_workbook(
    r'C:\Users\HP\reservebites\ReserveBites_Progress_Report_Jun29.xlsx',
    read_only=True,
    data_only=True,
)
ws = wb['All Modules']
rows = list(ws.iter_rows(values_only=True))
hdr_idx = next(i for i, row in enumerate(rows) if row and row[1] == 'Module ID')
hdr = rows[hdr_idx]
idx = {h: i for i, h in enumerate(hdr) if h}
for row in rows[hdr_idx + 1 :]:
    if not row or not row[idx['Module ID']]:
        continue
    mid = row[idx['Module ID']]
    if not isinstance(mid, str) or len(mid) < 3:
        continue
    print(
        f"{mid}\t{row[idx.get('Sub-Feature', 3)]}\t"
        f"{row[idx.get('Overall Status', 9)]}\t{row[idx.get('29-Jun', 12)]}\t"
        f"BE={row[idx.get('Backend', 7)]}\tFE={row[idx.get('Frontend', 8)]}\t"
        f"Desc={str(row[idx.get('Description', 6)])[:80]}"
    )
