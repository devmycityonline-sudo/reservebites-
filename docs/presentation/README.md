# ReserveBites Presentation Documents

Generated from `ReserveBites_Progress_Report_Jun29.xlsx` for stakeholder demos.

## Documents (latest with screenshots)

**Folder:** `docs/presentation/word_exports/`

| File | Contents |
|------|----------|
| `00_ReserveBites_Executive_Summary.docx` | Overall %, phase overview, critical path, doc index |
| `01_Customer_App_Flow.docx` | Customer marketplace screen flow (16 screens) |
| `02_Restaurant_Partner_Flow.docx` | Partner onboarding (4 screens) |
| `03_Restaurant_Owner_Panel_Flow.docx` | Owner operations (14 screens) |
| `04_Restaurant_Staff_Panel_Flow.docx` | Staff panel (8 screens) |
| `05_Admin_Panel_Flow.docx` | Platform admin (13 screens) |
| `06_Delivery_Agent_Flow.docx` | Delivery partner (7 screens) |
| `07_POS_and_Kiosk_Flow.docx` | POS & kiosk (2 screens) |

Older exports without screenshots may also exist in `docs/presentation/`.

## Screenshots

Screenshots are saved under `docs/presentation/screenshots/` and embedded in each Word file when present.

### Authenticated dashboards (all portals)

1. Copy `credentials.example.json` → `credentials.json` (same folder).
2. Fill **email** per module (admin, owner, customer, delivery) and **staff username/password**.
3. Start **backend** (`python manage.py runserver`) and **frontend** (`npm run dev`).
4. OTP is auto-read from your local DB when `"use_db_otp": true` (dev only).
5. Install Playwright once (uses D: temp if C: is full):

```powershell
$env:TEMP='D:\ReserveBites\.tmp'
$env:TMP=$env:TEMP
pip install playwright requests
python -m playwright install chromium
```

6. Regenerate with full dashboard capture:

```powershell
$env:TEMP='D:\ReserveBites\.tmp'
python docs\generate_presentation_docs.py --all-screenshots
```

Options:
- `--skip-screenshots` — rebuild Word files only
- `--key-screenshots` — only 2 screens per portal (quick)
- `--all-screenshots` — every screen in each flow doc (~70+)

### Add screenshots manually

Name files to match the slug in each doc section, e.g.:

- `01_home.png` — Customer homepage
- `p02_register.png` — Partner registration
- `o04_live_orders.png` — Owner live orders

Paste PNG/JPG files into `docs/presentation/screenshots/` then re-run the generator.

## Presentation tip

Open `00_ReserveBites_Executive_Summary.docx` first, then walk through portal docs in order (01 → 07) for a full project tour.
