# Redis for Django Channels (staging / production)

Phase 2a uses Redis as the channel layer backend so WebSocket broadcasts work across multiple app processes.

## What to provision

- A **Redis 6+** instance reachable from the Django ASGI workers.
- **Do not deploy to staging/prod until** `REDIS_URL` is set and connectivity is verified — confirm hosting choice with the team before provisioning.

## Environment variables

| Variable | Required | Description |
|----------|----------|-------------|
| `CHANNEL_LAYER_BACKEND` | No | `memory` (default in `DEBUG`) or `redis` (default when `DEBUG=False`). Staging/prod should use `redis`. |
| `REDIS_URL` | Yes when `CHANNEL_LAYER_BACKEND=redis` | Connection string, e.g. `redis://:password@redis-host:6379/0` or `rediss://...` for TLS. |

Local development defaults to `InMemoryChannelLayer` — no Redis required.

## ASGI server

WebSockets require an ASGI server, not plain WSGI:

```bash
daphne -b 0.0.0.0 -p 8000 rb_backend.asgi:application
```

## Suggested hosting options

- **Managed Redis** from your cloud provider (AWS ElastiCache, GCP Memorystore, Azure Cache for Redis, DigitalOcean Managed Redis, etc.)
- **Redis on the same VPC** as the API with password auth and private networking
- **Upstash / Redis Cloud** for smaller staging environments

Use a dedicated database index (e.g. `/0`) for Channels; do not share the same logical DB with unrelated caches unless you namespace keys (Channels uses its own key prefix).

## Health check

After provisioning, set env vars and confirm the app starts with `CHANNEL_LAYER_BACKEND=redis`. WebSocket tests in `rb/tests_order_status_websocket.py` use in-memory layer and do not require Redis.
