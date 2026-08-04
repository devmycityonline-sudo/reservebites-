# Deploy ReserveBites on Hostinger VPS (SSH)

Stack: **Nginx** (static + reverse proxy) → **Daphne** (Django ASGI) → **MySQL** + **Redis**

```
Browser → Nginx :443
            ├─ /           → React build (rb-frontend/dist)
            ├─ /api/*      → Daphne :8000
            ├─ /admin/*    → Daphne :8000
            ├─ /ws/*       → Daphne (WebSocket)
            ├─ /media/*    → files on disk
            └─ /static/*   → collectstatic output
```

---

## 1. SSH into the VPS

From Hostinger panel: **VPS → SSH access** — note IP, username (often `root`), and password/key.

```bash
ssh root@YOUR_VPS_IP
```

---

## 2. One-time server bootstrap

On the VPS (as root):

```bash
apt-get update && apt-get install -y git
git clone https://github.com/YOUR_ORG/ReserveBites.git /var/www/reservebites
# Or upload via scp/rsync if the repo is private.

cd /var/www/reservebites
bash deploy/scripts/bootstrap-vps.sh
```

---

## 3. MySQL database

```bash
mysql -u root -p
```

```sql
CREATE DATABASE reservebites CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'reservebites'@'localhost' IDENTIFIED BY 'STRONG_PASSWORD_HERE';
GRANT ALL PRIVILEGES ON reservebites.* TO 'reservebites'@'localhost';
FLUSH PRIVILEGES;
EXIT;
```

---

## 4. Backend environment

```bash
cp /var/www/reservebites/deploy/env/backend.env.example \
   /var/www/reservebites/rb-backend/.env
nano /var/www/reservebites/rb-backend/.env
```

**Required edits:**

| Variable | Example |
|----------|---------|
| `DJANGO_SECRET_KEY` | `python3 -c "import secrets; print(secrets.token_urlsafe(50))"` |
| `DJANGO_ALLOWED_HOSTS` | `reservebites.com,www.reservebites.com` or VPS IP for testing |
| `DJANGO_CSRF_TRUSTED_ORIGINS` | `https://reservebites.com,https://www.reservebites.com` |
| `CORS_ALLOWED_ORIGINS` | same as CSRF origins |
| `DB_PASSWORD` | MySQL password from step 3 |
| `FRONTEND_URL` | `https://reservebites.com` |
| `REDIS_URL` | `redis://127.0.0.1:6379/0` — **required before go-live** |

### Redis (required for KDS + live orders)

Provision Redis on the VPS and set `REDIS_URL` in `rb-backend/.env` **before go-live**.

Without Redis, Django falls back to `InMemoryChannelLayer`, which only works inside a single process. Multi-device KDS and live-order WebSockets will **silently fail** across workers/devices (staff on one tablet will not see updates from another).

WebSocket auth uses short-lived one-time tickets (`POST /api/ws-ticket/` → `?ticket=`). Tickets are stored in Django’s **cache**. With multiple Daphne/Gunicorn workers, configure a shared Redis cache backend (not per-process local memory/file cache) so a ticket issued by one worker can be resolved by another. See `rb-backend/docs/REDIS.md`.

```bash
# Confirm Redis is up
redis-cli ping   # expect PONG

# Confirm Django sees the URL
grep REDIS_URL /var/www/reservebites/rb-backend/.env
```

See also `rb-backend/docs/REDIS.md`.

```bash
chown reservebites:www-data /var/www/reservebites/rb-backend/.env
chmod 640 /var/www/reservebites/rb-backend/.env
```

---

## 5. Frontend production env + build

```bash
cp /var/www/reservebites/deploy/env/frontend.env.production.example \
   /var/www/reservebites/rb-frontend/.env.production
nano /var/www/reservebites/rb-frontend/.env.production
```

Set `VITE_GOOGLE_CLIENT_ID` and `VITE_GOOGLE_MAPS_API_KEY`.  
Leave `VITE_API_BASE_URL` unset — Nginx serves API on the same domain.

---

## 6. Nginx

Replace `YOUR_DOMAIN` in the config (or use `_` and your VPS IP for HTTP-only testing):

```bash
sed 's/YOUR_DOMAIN/yourdomain.com/g' \
  /var/www/reservebites/deploy/nginx/reservebites.conf \
  > /etc/nginx/sites-available/reservebites

ln -sf /etc/nginx/sites-available/reservebites /etc/nginx/sites-enabled/
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx
```

`client_max_body_size` is **50M** (owner registration docs + gallery). After pulling config changes, reload nginx so production matches the repo.

**413 on draft save?** Repo config alone does nothing until nginx is reloaded on the VPS. Verify the *active* running value (not just the file on disk):

```bash
# What nginx is actually using right now:
sudo nginx -T 2>/dev/null | grep -i client_max_body_size

# Expect: client_max_body_size 50M;
# If you still see 25M (or anything smaller), copy the repo config then:
sudo nginx -t && sudo systemctl reload nginx
```

Local Vite (`npm run dev`) proxies straight to Django — there is **no** nginx in that path, so a local 413 is a payload/Django limit issue, not this site config.
---

## 7. Deploy

```bash
cd /var/www/reservebites
bash deploy/scripts/deploy.sh
```

Creates superuser (first time only):

```bash
sudo -u reservebites /var/www/reservebites/venv/bin/python \
  /var/www/reservebites/rb-backend/manage.py createsuperuser
```

---

## 8. SSL (after DNS points to VPS)

```bash
certbot --nginx -d yourdomain.com -d www.yourdomain.com
```

Ensure `DJANGO_CSRF_TRUSTED_ORIGINS` and `CORS_ALLOWED_ORIGINS` use `https://`.

---

## 9. Verify

```bash
systemctl status reservebites-daphne
curl -I http://127.0.0.1/api/public/   # or any public endpoint
```

Open `https://yourdomain.com` in a browser.

---

## 10. Cron jobs (version-controlled)

ReserveBites uses **system cron** (not Celery). The canonical schedule lives in
[`deploy/crontab`](../deploy/crontab) — do **not** hand-edit a one-off crontab that
will drift from the repo.

### Install / refresh crontab

After code is on the VPS (and log dir exists):

```bash
# Once:
mkdir -p /var/log/reservebites
chown reservebites:reservebites /var/log/reservebites

# Install the checked-in crontab (replaces the reservebites user crontab):
bash /var/www/reservebites/deploy/scripts/install-crontab.sh
# Or:
sudo -u reservebites crontab /var/www/reservebites/deploy/crontab
```

Verify:

```bash
sudo -u reservebites crontab -l
```

Included jobs (see `deploy/crontab` for exact lines):

| Schedule | Command | Purpose |
|---|---|---|
| `0 2 * * *` | `run_daily_billing` | SaaS renewal invoicing + reconcile |
| `0 9 * * *` | `send_trial_reminders` | Trial ending emails |
| `0 0 * * *` | `sync_todays_reservation_tables` | Mark today’s tables RESERVED |
| `*/5 * * * *` | `expire_stale_walkin_entries` | Walk-in queue expiry |
| `*/15 * * * *` | `reconcile_checkout_payments` | Missed/delayed Razorpay checkout webhooks |
| `0 3 * * 1` | `generate_weekly_settlements --previous-week` | Completed Mon–Sun restaurant settlements |

Example lines (also in `deploy/crontab`):

```cron
# Payment reconciliation — every 15 minutes
*/15 * * * * cd /var/www/reservebites/rb-backend && /var/www/reservebites/venv/bin/python manage.py reconcile_checkout_payments >> /var/log/reservebites/checkout_reconcile.log 2>&1

# Weekly settlements — every Monday 03:00 (previous completed Mon–Sun week)
0 3 * * 1 cd /var/www/reservebites/rb-backend && /var/www/reservebites/venv/bin/python manage.py generate_weekly_settlements --previous-week >> /var/log/reservebites/weekly_settlements.log 2>&1
```

**Checkout reconcile:** `manage.py reconcile_checkout_payments` lives at
`rb/management/commands/reconcile_checkout_payments.py`. It sweeps stuck
`CustomerCheckoutPaymentSession` rows (PENDING, or PAID without an order), syncs
status from Razorpay, fulfills orders, and logs each reconciled session. Requires
`RAZORPAY_KEY_ID` + `RAZORPAY_KEY_SECRET`; if keys are missing the command logs a
warning and skips (does not fail silently). Default min-age is 120s so the browser
verify path usually wins first.

**Weekly settlements:** Monday 03:00 generates the **previous** completed week
(Monday–Sunday) via `manage.py generate_weekly_settlements --previous-week`
(`rb/management/commands/generate_weekly_settlements.py` →
`generate_weekly_settlements_for_all`). The command is idempotent
(`get_or_create` per restaurant/branch/week). It builds the settlement **ledger**
only — automated Razorpay X payouts are not implemented; super-admin still marks
paid with a UTR. Owner settlement pages also lazy-sync recent weeks on view, so
opening the owner UI can backfill if cron was missed.

**Logging / alerting:** each job appends to `/var/log/reservebites/*.log`. There is
**no** pager/Slack alert for failed cron runs yet — treat log review (or a future
monitoring hook) as a follow-up. Cron stderr is not swallowed; it goes into those files.

### Reservation table status cron (required)

Confirming a future reservation no longer locks floor tables immediately. Production **must** run `sync_todays_reservation_tables` daily at midnight (server local / IST) so tables for today’s confirmed reservations become `RESERVED` before service:

```bash
/var/www/reservebites/rb-backend/manage.py sync_todays_reservation_tables --dry-run
```

Without this cron, same-day confirmed bookings may leave tables as `AVAILABLE` until someone reseats/confirms again that day.

### Razorpay SaaS webhook (required for renewals)

Register this URL in the Razorpay Dashboard → Webhooks (same secret as `RAZORPAY_WEBHOOK_SECRET`):

```
https://YOUR_DOMAIN/api/saas/payments/razorpay/webhook/
```

Enable at minimum: `subscription.charged`, `invoice.paid`, `payment.captured` (mandate activation), and `payment_link.paid` (add-on invoices).

Renewal base-plan charges are confirmed **primarily** via `subscription.charged`; `run_daily_billing` only reconciles missed events.

**Verify reachability from the VPS:**

```bash
curl -sS -o /dev/null -w "%{http_code}\n" -X POST https://YOUR_DOMAIN/api/saas/payments/razorpay/webhook/ \
  -H "Content-Type: application/json" \
  -d '{}'
# Expect 400 (invalid signature) — proves the route is live, not 404.
```

**Verify billing dry-run on the VPS:**

```bash
sudo -u reservebites crontab -l
sudo -u reservebites /var/www/reservebites/venv/bin/python \
  /var/www/reservebites/rb-backend/manage.py run_daily_billing --dry-run
sudo -u reservebites /var/www/reservebites/venv/bin/python \
  /var/www/reservebites/rb-backend/manage.py generate_weekly_settlements --previous-week
```

---

## Updates (re-deploy)

```bash
ssh root@YOUR_VPS_IP
cd /var/www/reservebites
git pull
bash deploy/scripts/deploy.sh
```

---

## Deploy from Windows (push code to VPS)

```powershell
# One-time: copy project (exclude node_modules, .git optional)
scp -r D:\ReserveBites\rb-backend root@YOUR_VPS_IP:/var/www/reservebites/
scp -r D:\ReserveBites\rb-frontend root@YOUR_VPS_IP:/var/www/reservebites/
scp -r D:\ReserveBites\deploy root@YOUR_VPS_IP:/var/www/reservebites/
```

Then SSH in and run `deploy.sh`.

Better long-term: push to GitHub and `git pull` on the VPS.

---

## Troubleshooting

| Issue | Fix |
|-------|-----|
| 502 Bad Gateway | `journalctl -u reservebites-daphne -n 50` |
| WebSockets fail | Check Redis: `redis-cli ping` → `PONG` |
| CORS errors | Add frontend URL to `CORS_ALLOWED_ORIGINS` |
| Media 404 | Ensure files exist under `rb-backend/media/` and Nginx `alias` path is correct |
| Admin no CSS | Run `collectstatic` again; check `/static/` Nginx alias |

---

## Google OAuth / Maps

In [Google Cloud Console](https://console.cloud.google.com/):

- **Maps API key:** restrict HTTP referrers to `https://yourdomain.com/*`

```
Google OAuth — required Console configuration
---------------------------------------------
Every origin + redirect URI you run the app on must be registered in Google Cloud Console.

Authorized JavaScript origins (no trailing slash, no path):
  http://localhost:8080
  https://yourdomain.com

Authorized redirect URIs (exact match):
  http://localhost:8080/auth/google/callback
  https://yourdomain.com/auth/google/callback

Set VITE_GOOGLE_REDIRECT_URI in each environment's .env file to match
the exact URI registered above for that environment.

Backend (authorization code + PKCE): set GOOGLE_CLIENT_ID,
GOOGLE_CLIENT_SECRET, and optionally GOOGLE_REDIRECT_URI in
rb-backend/.env (same redirect URI as the frontend callback).

Common cause of Error 400 redirect_uri_mismatch:
  - Opening the app on 127.0.0.1 instead of localhost (different string to Google)
  - Deploying to a new domain without adding it to Console
  - Changing the Vite port without updating Console
```
