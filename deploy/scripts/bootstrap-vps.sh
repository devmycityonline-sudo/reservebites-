#!/usr/bin/env bash
# One-time VPS bootstrap for Hostinger (Ubuntu 22.04/24.04).
# Run as root on a fresh VPS: bash bootstrap-vps.sh
set -euo pipefail

APP_USER="${APP_USER:-reservebites}"
APP_ROOT="${APP_ROOT:-/var/www/reservebites}"
DOMAIN="${DOMAIN:-}"

echo "==> Installing system packages..."
export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get install -y \
  nginx \
  redis-server \
  mysql-server \
  python3 \
  python3-venv \
  python3-dev \
  build-essential \
  pkg-config \
  default-libmysqlclient-dev \
  git \
  curl \
  certbot \
  python3-certbot-nginx

echo "==> Enabling Redis + MySQL..."
systemctl enable --now redis-server
systemctl enable --now mysql

echo "==> Creating app user and directories..."
if ! id "$APP_USER" &>/dev/null; then
  useradd --system --create-home --shell /bin/bash "$APP_USER"
fi
mkdir -p "$APP_ROOT"/{frontend,rb-backend}
chown -R "$APP_USER:www-data" "$APP_ROOT"
chmod -R g+w "$APP_ROOT"

echo "==> Creating Python virtualenv..."
sudo -u "$APP_USER" python3 -m venv "$APP_ROOT/venv"

echo "==> Installing Node.js 20 (for frontend builds)..."
if ! command -v node &>/dev/null; then
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
  apt-get install -y nodejs
fi

echo ""
echo "Bootstrap complete."
echo ""
echo "Next steps:"
echo "  1. Create MySQL database + user (see docs/DEPLOY_HOSTINGER.md)"
echo "  2. Copy backend .env to $APP_ROOT/rb-backend/.env"
echo "  3. Clone/upload project to $APP_ROOT and run deploy/deploy.sh"
if [[ -n "$DOMAIN" ]]; then
  echo "  4. SSL: certbot --nginx -d $DOMAIN -d www.$DOMAIN"
fi
