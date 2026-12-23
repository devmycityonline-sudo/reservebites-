import hashlib
import hmac
import json
from urllib.parse import urlsplit

from django.conf import settings
from django.core import signing
from django.core.cache import cache
from django.http import JsonResponse
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_GET, require_POST

ACCESS_COOKIE_NAME = 'rb_site_access'
ACCESS_COOKIE_MAX_AGE = 7 * 24 * 60 * 60
PIN_ATTEMPT_WINDOW = 15 * 60
MAX_PIN_ATTEMPTS = 5
SIGNING_SALT = 'rb.site_access'


def has_site_access(request) -> bool:
    if not settings.SITE_LOCK_ENABLED:
        return True

    token = request.COOKIES.get(ACCESS_COOKIE_NAME)
    if not token:
        return False

    try:
        return signing.loads(
            token,
            salt=SIGNING_SALT,
            max_age=ACCESS_COOKIE_MAX_AGE,
        ) == {'access': True}
    except signing.BadSignature:
        return False


def _safe_return_path(value: object) -> str:
    if not isinstance(value, str) or not value.startswith('/') or value.startswith('//') or '\\' in value:
        return '/'

    try:
        parsed = urlsplit(value)
    except ValueError:
        return '/'

    if parsed.scheme or parsed.netloc:
        return '/'
    return value


def _client_key(request, kind: str) -> str:
    client_ip = request.META.get('HTTP_X_REAL_IP') or request.META.get('REMOTE_ADDR', '')
    digest = hashlib.sha256(client_ip.encode('utf-8')).hexdigest()
    return f'site-pin:{kind}:{digest}'


def _record_failed_attempt(request) -> int:
    key = _client_key(request, 'failures')
    cache.add(key, 0, timeout=PIN_ATTEMPT_WINDOW)
    attempts = cache.incr(key)
    if attempts >= MAX_PIN_ATTEMPTS:
        cache.set(_client_key(request, 'blocked'), True, timeout=PIN_ATTEMPT_WINDOW)
    return attempts


def _is_blocked(request) -> bool:
    return cache.get(_client_key(request, 'blocked'), False)


def _pin_response_error(message: str, status: int, *, retry_after: int | None = None) -> JsonResponse:
    response = JsonResponse({'success': False, 'error': message}, status=status)
    if retry_after is not None:
        response['Retry-After'] = str(retry_after)
    return response


@require_GET
@ensure_csrf_cookie
def site_access_status(request):
    enabled = settings.SITE_LOCK_ENABLED
    return JsonResponse({
        'enabled': enabled,
        'granted': not enabled or has_site_access(request),
    })


@require_POST
def site_access_verify(request):
    if not settings.SITE_LOCK_ENABLED:
        return JsonResponse({'success': True, 'redirect': '/'})

    if has_site_access(request):
        return JsonResponse({'success': True, 'redirect': '/'})

    if _is_blocked(request):
        return _pin_response_error(
            'Too many incorrect PIN attempts. Try again in 15 minutes.',
            429,
            retry_after=PIN_ATTEMPT_WINDOW,
        )

    try:
        payload = json.loads(request.body)
    except (json.JSONDecodeError, UnicodeDecodeError):
        return _pin_response_error('Enter your PIN and try again.', 400)

    pin = payload.get('pin') if isinstance(payload, dict) else None
    if not isinstance(pin, str):
        return _pin_response_error('Enter your PIN and try again.', 400)

    if not hmac.compare_digest(pin, settings.SITE_PIN):
        attempts = _record_failed_attempt(request)
        if attempts >= MAX_PIN_ATTEMPTS:
            return _pin_response_error(
                'Too many incorrect PIN attempts. Try again in 15 minutes.',
                429,
                retry_after=PIN_ATTEMPT_WINDOW,
            )
        return _pin_response_error('Incorrect PIN. Please try again.', 401)

    cache.delete(_client_key(request, 'failures'))
    cache.delete(_client_key(request, 'blocked'))
    response = JsonResponse({
        'success': True,
        'redirect': _safe_return_path(payload.get('next', '/')),
    })
    response.set_cookie(
        ACCESS_COOKIE_NAME,
        signing.dumps({'access': True}, salt=SIGNING_SALT),
        max_age=ACCESS_COOKIE_MAX_AGE,
        httponly=True,
        secure=True,
        samesite='Lax',
        path='/',
    )
    return response


class SiteAccessMiddleware:
    public_paths = {
        '/api/site-access/status/',
        '/api/site-access/verify/',
        '/api/saas/payments/razorpay/webhook/',
        '/api/kiosk/payments/razorpay/webhook/',
    }

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        path = request.path_info
        if not settings.SITE_LOCK_ENABLED or not path.startswith('/api/'):
            return self.get_response(request)

        if path in self.public_paths or has_site_access(request):
            return self.get_response(request)

        return JsonResponse(
            {'success': False, 'error': 'Site access PIN required.'},
            status=401,
        )
