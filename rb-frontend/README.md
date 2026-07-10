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
