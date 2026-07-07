import openpyxl
from pathlib import Path

wb = openpyxl.load_workbook(
    Path(__file__).resolve().parents[1] / "ReserveBites_Progress_Report_Jul06.xlsx",
    read_only=True,
    data_only=True,
)
ws = wb["All Modules"]
headers = [ws.cell(1, c).value for c in range(1, 30)]

def find_col(*names):
    for i, h in enumerate(headers, 1):
        if not h:
            continue
        hs = str(h).lower()
        for n in names:
            if n.lower() in hs:
                return i
    return None

cid = find_col("id") or 1
coverall = find_col("overall")
cpct = find_col("06-jul", "jul")
cpend = find_col("pending", "what's pending")
cbe = find_col("backend")
cfe = find_col("frontend")

partial = []
done_with_pending = []
for r in range(2, ws.max_row + 1):
    mid = ws.cell(r, cid).value
    if not mid or str(mid).startswith("---"):
        continue
    pending = (ws.cell(r, cpend).value if cpend else "") or ""
    overall = (ws.cell(r, coverall).value if coverall else "") or ""
    pct = ws.cell(r, cpct).value if cpct else ""
    be = ws.cell(r, cbe).value if cbe else ""
    fe = ws.cell(r, cfe).value if cfe else ""
    entry = {
        "id": str(mid).strip(),
        "overall": str(overall).strip(),
        "pct": pct,
        "be": str(be).strip(),
        "fe": str(fe).strip(),
        "pending": str(pending).strip(),
    }
    if entry["overall"].lower() in {"partial", "not started", "blocked"}:
        partial.append(entry)
    elif entry["pending"]:
        done_with_pending.append(entry)

print("=== PARTIAL / NOT STARTED ===")
for e in sorted(partial, key=lambda x: x["id"]):
    print(f"{e['id']}\t{e['overall']}\t{e['pct']}\t{e['pending'][:100]}")

print("\n=== DONE BUT HAS PENDING NOTE ===")
for e in sorted(done_with_pending, key=lambda x: x["id"]):
    print(f"{e['id']}\t{e['pct']}\t{e['pending'][:100]}")

if "Sprint Backlog" in wb.sheetnames:
    sb = wb["Sprint Backlog"]
    print("\n=== SPRINT BACKLOG ===")
    for r in range(2, sb.max_row + 1):
        vals = [sb.cell(r, c).value for c in range(1, 5)]
        if not any(vals):
            continue
        print(" | ".join(str(v or "") for v in vals))

wb.close()
