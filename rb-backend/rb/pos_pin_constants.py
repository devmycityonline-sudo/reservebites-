"""POS staff PIN constants — single source of truth for length and lockout."""

# Product default: 4–6 digit numeric PIN (kiosk uses 6; staff unlock favors short PINs).
POS_PIN_MIN_LENGTH = 4
POS_PIN_MAX_LENGTH = 6

POS_PIN_MAX_FAILED_ATTEMPTS = 5
POS_PIN_LOCKOUT_MINUTES = 15

# Unlock flag TTL mirrors device session TTL (90 minutes).
POS_PIN_UNLOCK_TTL_SECONDS = 90 * 60

# Client should re-prompt after this much idle time (server unlock is also cleared).
POS_PIN_IDLE_RELOCK_SECONDS = 15 * 60

# API rate limit for verify attempts (in addition to per-staff lockout).
POS_PIN_VERIFY_RATE = '30/10m'
