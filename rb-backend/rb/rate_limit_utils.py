from django_ratelimit.core import is_ratelimited

GENERIC_THROTTLE_MESSAGE = 'Too many requests. Please try again later.'
OTP_SEND_THROTTLE_MESSAGE = 'Too many OTP requests. Please wait before trying again.'
OTP_VERIFY_THROTTLE_MESSAGE = 'Too many verification attempts. Please wait before trying again.'


def client_ip(request) -> str:
    forwarded = request.META.get('HTTP_X_FORWARDED_FOR')
    if forwarded:
        return forwarded.split(',')[0].strip()
    return request.META.get('REMOTE_ADDR', '') or 'unknown'


def email_from_request(request) -> str:
    return (request.data.get('email') or '').strip().lower() or 'unknown'


def view_token_from_request(request) -> str:
    token = request.resolver_match.kwargs.get('token') if request.resolver_match else None
    return str(token) if token else 'unknown'


def ratelimit_by_ip(request, *, group: str, rate: str, method: str = 'POST') -> bool:
    return is_ratelimited(
        request,
        group=f'{group}_ip',
        key='ip',
        rate=rate,
        method=method,
        increment=True,
    )


def ratelimit_by_email(request, *, group: str, rate: str, method: str = 'POST') -> bool:
    def _email_key(_group, req):
        return email_from_request(req)

    return is_ratelimited(
        request,
        group=f'{group}_email',
        key=_email_key,
        rate=rate,
        method=method,
        increment=True,
    )


def ratelimit_by_view_token(request, *, group: str, rate: str, method: str = 'GET') -> bool:
    def _token_key(_group, req):
        return view_token_from_request(req)

    return is_ratelimited(
        request,
        group=f'{group}_token',
        key=_token_key,
        rate=rate,
        method=method,
        increment=True,
    )
