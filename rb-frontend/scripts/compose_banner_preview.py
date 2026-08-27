"""Compose a faithful banner preview: left art + dynamic cover on right curve only."""
from pathlib import Path
from PIL import Image, ImageDraw

root = Path(r"d:\reservebites\rb-frontend\src\assets")
banner = Image.open(root / "restaurant-detail-banner.jpg").convert("RGBA")
bw, bh = banner.size

# Prefer a real restaurant media image if present
cover_candidates = list(Path(r"d:\reservebites\rb-backend\media").rglob("*.jpg"))[:30]
cover_path = None
for p in cover_candidates:
    if "banner" in p.as_posix().lower() or "cover" in p.as_posix().lower() or "branches" in p.as_posix().lower():
        cover_path = p
        break
if cover_path is None and cover_candidates:
    cover_path = cover_candidates[0]

if cover_path is None:
    # fallback: crop right of banner art itself (shows clip shape)
    cover = banner.crop((int(bw * 0.52), 0, bw, bh)).resize((int(bw * 0.47), bh))
else:
    cover = Image.open(cover_path).convert("RGBA")
    cover = cover.resize((int(bw * 0.47), bh), Image.Resampling.LANCZOS)

# Right panel geometry matching CSS: absolute right-0 w-[47%]
panel_w = int(bw * 0.47)
panel = Image.new("RGBA", (panel_w, bh), (0, 0, 0, 0))
panel.paste(cover, (0, 0))

# polygon(28% 0%, 100% 0%, 100% 100%, 28% 100%, 8% 78%, 4% 50%, 8% 22%)
pts = [
    (int(panel_w * 0.28), 0),
    (panel_w, 0),
    (panel_w, bh),
    (int(panel_w * 0.28), bh),
    (int(panel_w * 0.08), int(bh * 0.78)),
    (int(panel_w * 0.04), int(bh * 0.50)),
    (int(panel_w * 0.08), int(bh * 0.22)),
]
mask = Image.new("L", (panel_w, bh), 0)
ImageDraw.Draw(mask).polygon(pts, fill=255)
panel.putalpha(mask)

out = banner.copy()
out.paste(panel, (bw - panel_w, 0), panel)
out_path = root / "banner-preview-ss.png"
out.convert("RGB").save(out_path, quality=92)
print("saved", out_path, "cover=", cover_path)
print("size", out.size)
