#!/usr/bin/env bash
# Deploy / update ReserveBites on the VPS (run as root or with sudo).
# Expects repo at /var/www/reservebites (git clone or rsync).
set -euo pipefail

APP_USER="${APP_USER:-reservebites}"
APP_ROOT="${APP_ROOT:-/var/www/reservebites}"
REPO_ROOT="${REPO_ROOT:-$APP_ROOT}"
VENV="$APP_ROOT/venv"

echo "==> Backend: install Python deps..."
sudo -u "$APP_USER" "$VENV/bin/pip" install --upgrade pip
sudo -u "$APP_USER" "$VENV/bin/pip" install -r "$REPO_ROOT/rb-backend/requirements.txt"

echo "==> Backend: migrate + collectstatic..."
cd "$REPO_ROOT/rb-backend"
sudo -u "$APP_USER" "$VENV/bin/python" manage.py migrate --noinput
sudo -u "$APP_USER" "$VENV/bin/python" manage.py collectstatic --noinput

echo "==> Frontend: build..."
cd "$REPO_ROOT/rb-frontend"
if [[ -f .env.production ]]; then
  sudo -u "$APP_USER" npm ci
  sudo -u "$APP_USER" npm run build
else
  echo "WARNING: rb-frontend/.env.production missing — skipping frontend build."
  echo "         Create it from deploy/env/frontend.env.production.example"
fi

if [[ -d dist ]]; then
  rsync -a --delete dist/ "$APP_ROOT/frontend/"
  chown -R "$APP_USER:www-data" "$APP_ROOT/frontend"
fi

echo "==> Sync backend to app root (if deploying from separate clone)..."
if [[ "$REPO_ROOT" != "$APP_ROOT" ]]; then
  rsync -a --exclude venv --exclude .env --exclude django_cache \
    "$REPO_ROOT/rb-backend/" "$APP_ROOT/rb-backend/"
  chown -R "$APP_USER:www-data" "$APP_ROOT/rb-backend"
fi

echo "==> Install systemd + nginx configs..."
cp "$REPO_ROOT/deploy/systemd/reservebites-daphne.service" /etc/systemd/system/
systemctl daemon-reload
systemctl enable reservebites-daphne
systemctl restart reservebites-daphne

if [[ -f /etc/nginx/sites-available/reservebites ]]; then
  nginx -t && systemctl reload nginx
else
  echo "Copy and edit deploy/nginx/reservebites.conf → /etc/nginx/sites-available/reservebites"
  echo "Then: ln -s /etc/nginx/sites-available/reservebites /etc/nginx/sites-enabled/"
  echo "      nginx -t && systemctl reload nginx"
fi

echo ""
echo "Deploy finished."
systemctl --no-pager status reservebites-daphne || true
echo ""
echo "Cron: install/refresh the version-controlled schedule with:"
echo "  bash $REPO_ROOT/deploy/scripts/install-crontab.sh"
echo "  (source: $REPO_ROOT/deploy/crontab — includes checkout reconcile + weekly settlements)"
