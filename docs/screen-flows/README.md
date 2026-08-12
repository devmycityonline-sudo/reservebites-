# Screen flow screenshots

Flow-wise screenshots of ReserveBites modules (public, customer, restaurant owner, super admin, delivery agent, staff/POS/KDS).

## Open the guide

Open [`SCREEN_FLOW_GUIDE.md`](./SCREEN_FLOW_GUIDE.md) — it lists every screen with name, route, functionality, and embedded screenshot.

## Credentials (OTP = `123456`)

| Role | Account |
|------|---------|
| Super Admin | vanjaragargi@gmail.com |
| Restaurant Owner | mairusharma05@gmail.com |
| Customer | vanjaragargi3@gmail.com |
| Delivery Agent | presharma293@gmail.com |
| Staff / POS / KDS | `ss_pos` / `Staff@123456` at `/restaurant-staff/bitess-1/paldi-branch-14/login` |

Also created: `ss_manager`, `ss_kitchen` (same password).

## Re-capture

1. Frontend on `:8080`, backend on `:8000`
2. `cd docs/screen-flows && npm install && node capture.mjs`

Uses system Chrome (`channel: "chrome"`) so Chromium is not downloaded to a full C: drive.
