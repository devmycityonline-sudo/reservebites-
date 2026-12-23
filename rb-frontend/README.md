# ReserveBites frontend

## Local + LAN testing (team Wi‑Fi)

Vite is bound to `0.0.0.0:8080` so phones/laptops can open `http://<your-LAN-IP>:8080`.

When the page is opened via a LAN IP, the browser API base URL is the **same origin** (e.g. `http://192.168.1.35:8080`). Vite proxies `/api`, `/media`, and `/ws` to Django on `127.0.0.1:8000`.

That means the **web app** works over LAN even if Django only listens on localhost.

### Flutter / native API clients

Hit Django **directly**:

```text
http://<your-LAN-IP>:8000
```

Start the backend on all interfaces (not just localhost):

```bash
# from rb-backend (ASGI — needed for WebSockets)
daphne -b 0.0.0.0 -p 8000 rb_backend.asgi:application

# or (HTTP only / simpler phone API smoke tests)
python manage.py runserver 0.0.0.0:8000
```

Allow Windows Firewall inbound TCP 8000/8080 if other devices cannot connect.

Optional: set extra CORS origins via env `CORS_ALLOWED_ORIGINS` (comma-separated). When `DJANGO_DEBUG=True`, CORS also allows all origins for LAN testing.

Local backend: copy `rb-backend/.env.example` to `rb-backend/.env` and set `DJANGO_DEBUG=True` (plus your DB credentials).

## Website PIN gate

The app route guard checks Django before rendering a protected route and sends visitors without access to `/pin`. Django middleware rejects API requests without the signed access cookie. Configure these in `rb-backend/.env`:

```env
SITE_LOCK_ENABLED=True
SITE_PIN=your-private-pin
```

Keep `SITE_PIN` out of all frontend environment files. The access cookie is Secure, so test the production flow over HTTPS. Set `SITE_LOCK_ENABLED=False` to disable the gate at launch.

This is an application-level gate only. Without a serving-layer rule, a direct page request first downloads the SPA HTML and frontend bundle; the route guard redirects after the app starts. Static assets, media, Django admin pages, and WebSockets are not protected by this middleware. Use a proxy or hosting-layer gate if those must be blocked before the application loads.

The middleware also exempts `/api/saas/payments/razorpay/webhook/` and `/api/kiosk/payments/razorpay/webhook/` so Razorpay can deliver events. Both endpoints still require a valid `X-Razorpay-Signature` checked against `RAZORPAY_WEBHOOK_SECRET`; unsigned and invalidly signed requests are rejected. All other API routes remain gated.
