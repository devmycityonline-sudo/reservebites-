"""Build a Word-compatible .docx from captured screen-flow screenshots."""
from __future__ import annotations

import io
import re
from datetime import date
from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor
from PIL import Image

ROOT = Path(__file__).resolve().parent
CAPTURE = ROOT / "capture.mjs"
SHOTS = ROOT / "screenshots"
OUT = ROOT / "ReserveBites_Screen_Flow_Guide.docx"
OUT_ALT = ROOT / "ReserveBites_Complete_Screen_Flows.docx"

MAX_WIDTH_IN = 6.0
MAX_HEIGHT_IN = 8.5
JPEG_QUALITY = 72


def parse_screens() -> list[dict]:
    text = CAPTURE.read_text(encoding="utf-8")
    pattern = re.compile(
        r'add\(\s*"([^"]+)"\s*,\s*"([^"]+)"\s*,\s*"([^"]+)"\s*,\s*"([^"]+)"\s*,\s*"([^"]+)"\s*,\s*"([^"]+)"\s*\)'
    )
    return [
        {
            "module": m[0],
            "flow": m[1],
            "name": m[2],
            "path": m[3],
            "role": m[4],
            "functionality": m[5],
        }
        for m in pattern.findall(text)
    ]


def prepared_image_bytes(png_path: Path) -> tuple[bytes, float, float]:
    """Resize and compress to JPEG for smaller, Word-friendly embeds."""
    with Image.open(png_path) as im:
        im = im.convert("RGB")
        w, h = im.size
        max_w_px = int(MAX_WIDTH_IN * 96)
        max_h_px = int(MAX_HEIGHT_IN * 96)
        scale = min(max_w_px / w, max_h_px / h, 1.0)
        nw, nh = max(1, int(w * scale)), max(1, int(h * scale))
        if (nw, nh) != (w, h):
            im = im.resize((nw, nh), Image.Resampling.LANCZOS)
        buf = io.BytesIO()
        im.save(buf, format="JPEG", quality=JPEG_QUALITY, optimize=True)
        width_in = nw / 96
        height_in = nh / 96
        return buf.getvalue(), width_in, height_in


def set_run_font(run, size=11, bold=False, color=None):
    run.font.name = "Calibri"
    run._element.rPr.rFonts.set(qn("w:eastAsia"), "Calibri")
    run.font.size = Pt(size)
    run.bold = bold
    if color:
        run.font.color.rgb = RGBColor(*color)


def add_para(doc, text, *, size=11, bold=False, color=None, space_after=6):
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(space_after)
    run = p.add_run(text)
    set_run_font(run, size=size, bold=bold, color=color)
    return p


def main() -> None:
    screens = parse_screens()
    doc = Document()

    section = doc.sections[0]
    section.top_margin = Inches(0.7)
    section.bottom_margin = Inches(0.7)
    section.left_margin = Inches(0.75)
    section.right_margin = Inches(0.75)

    title = doc.add_paragraph()
    title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    tr = title.add_run("ReserveBites — Complete Screen Flow Guide")
    set_run_font(tr, size=20, bold=True, color=(232, 68, 26))

    add_para(doc, f"Generated: {date.today().isoformat()}", size=10)
    add_para(doc, "Base URL: http://localhost:8080", size=10)
    add_para(doc, f"Total screens: {len(screens)}", size=10)

    doc.add_heading("Credentials used", level=1)
    table = doc.add_table(rows=1, cols=2)
    table.style = "Table Grid"
    hdr = table.rows[0].cells
    hdr[0].text = "Role"
    hdr[1].text = "Login"
    creds = [
        ("Super Admin", "vanjaragargi@gmail.com (OTP 123456)"),
        ("Restaurant Admin / Owner", "mairusharma05@gmail.com (OTP 123456)"),
        ("Customer", "vanjaragargi3@gmail.com (OTP 123456)"),
        ("Delivery Agent", "presharma293@gmail.com (OTP 123456)"),
        (
            "Staff / POS / KDS",
            "ss_pos / Staff@123456 @ bitess-1/paldi-branch-14 (also ss_manager, ss_kitchen)",
        ),
    ]
    for role, login in creds:
        row = table.add_row().cells
        row[0].text = role
        row[1].text = login

    add_para(
        doc,
        "Screens are ordered module → flow. Each entry includes route, role, functionality, and screenshot.",
        size=10,
        space_after=12,
    )

    by_module: dict[str, list[dict]] = {}
    for s in screens:
        by_module.setdefault(s["module"], []).append(s)

    first = True
    for module, items in by_module.items():
        if not first:
            doc.add_page_break()
        first = False

        module_title = re.sub(r"^\d+-", "", module).replace("-", " ")
        doc.add_heading(module_title, level=1)

        flow = None
        for s in items:
            if s["flow"] != flow:
                flow = s["flow"]
                doc.add_heading(f"Flow: {flow}", level=2)

            doc.add_heading(f"{s['name']} — {s['functionality']}", level=3)
            add_para(doc, f"Route: {s['path']}", size=10)
            add_para(doc, f"Role: {s['role']}", size=10)
            add_para(doc, f"Screenshot: {s['module']}/{s['name']}.png", size=9, color=(102, 102, 102))

            img_path = SHOTS / s["module"] / f"{s['name']}.png"
            if not img_path.exists():
                add_para(doc, "[Screenshot missing]", size=10, color=(170, 0, 0))
                continue

            try:
                data, width_in, height_in = prepared_image_bytes(img_path)
                stream = io.BytesIO(data)
                doc.add_picture(stream, width=Inches(width_in), height=Inches(height_in))
                last = doc.paragraphs[-1]
                last.alignment = WD_ALIGN_PARAGRAPH.CENTER
            except Exception as exc:  # noqa: BLE001
                add_para(doc, f"[Could not embed image: {exc}]", size=10, color=(170, 0, 0))

    # Prefer overwrite; if locked by Word, write alternate name
    try:
        doc.save(OUT)
        print(f"Wrote {OUT} ({OUT.stat().st_size / 1024 / 1024:.1f} MB)")
    except PermissionError:
        doc.save(OUT_ALT)
        print(f"Original locked; wrote {OUT_ALT} ({OUT_ALT.stat().st_size / 1024 / 1024:.1f} MB)")


if __name__ == "__main__":
    main()
