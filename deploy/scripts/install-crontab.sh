#!/usr/bin/env bash
# Install the version-controlled production crontab for the app user.
# Run as root on the VPS (after code is at APP_ROOT):
#   bash deploy/scripts/install-crontab.sh
set -euo pipefail

APP_USER="${APP_USER:-reservebites}"
APP_ROOT="${APP_ROOT:-/var/www/reservebites}"
REPO_ROOT="${REPO_ROOT:-$APP_ROOT}"
CRONTAB_SRC="${CRONTAB_SRC:-$REPO_ROOT/deploy/crontab}"

if [[ ! -f "$CRONTAB_SRC" ]]; then
  echo "ERROR: crontab source not found: $CRONTAB_SRC" >&2
  exit 1
fi

if ! id "$APP_USER" &>/dev/null; then
  echo "ERROR: user '$APP_USER' does not exist" >&2
  exit 1
fi

mkdir -p /var/log/reservebites
chown "$APP_USER:$APP_USER" /var/log/reservebites

# Basic sanity: required jobs must be present before replacing the live crontab.
for required in reconcile_checkout_payments generate_weekly_settlements; do
  if ! grep -q "$required" "$CRONTAB_SRC"; then
    echo "ERROR: $CRONTAB_SRC is missing required job: $required" >&2
    exit 1
  fi
done

echo "==> Installing crontab for $APP_USER from $CRONTAB_SRC"
crontab -u "$APP_USER" "$CRONTAB_SRC"

echo "==> Installed crontab:"
crontab -u "$APP_USER" -l
echo ""
echo "Done. Failures append to /var/log/reservebites/*.log — there is no pager/Slack alert yet."
