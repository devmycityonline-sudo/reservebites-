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

## 10. SaaS billing cron jobs

ReserveBites uses **system cron** (not Celery) for subscription billing tasks. Install as the `reservebites` user:

```bash
sudo -u reservebites crontab -e
```

Add:

```cron
# Daily renewal invoicing + reconciliation (02:00 IST server time — adjust TZ as needed)
0 2 * * * cd /var/www/reservebites/rb-backend && /var/www/reservebites/venv/bin/python manage.py run_daily_billing >> /var/log/reservebites/daily_billing.log 2>&1

# Trial ending reminders (09:00 daily)
0 9 * * * cd /var/www/reservebites/rb-backend && /var/www/reservebites/venv/bin/python manage.py send_trial_reminders >> /var/log/reservebites/trial_reminders.log 2>&1
```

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

Create log directory once:

```bash
mkdir -p /var/log/reservebites
chown reservebites:reservebites /var/log/reservebites
```

**Verify on the VPS:**

```bash
sudo -u reservebites crontab -l
# Manual dry run:
sudo -u reservebites /var/www/reservebites/venv/bin/python \
  /var/www/reservebites/rb-backend/manage.py run_daily_billing --dry-run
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

Common cause of Error 400 redirect_uri_mismatch:
  - Opening the app on 127.0.0.1 instead of localhost (different string to Google)
  - Deploying to a new domain without adding it to Console
  - Changing the Vite port without updating Console
```
