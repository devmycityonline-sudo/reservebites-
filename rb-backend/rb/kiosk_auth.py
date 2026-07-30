import secrets

from django.contrib.auth.models import AnonymousUser
from rest_framework import authentication
from rest_framework.exceptions import AuthenticationFailed
from rest_framework.permissions import BasePermission
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import AccessToken, UntypedToken

from rb.models import Kiosk


def generate_kiosk_pin(branch):
    for _ in range(100):
        pin = f'{secrets.randbelow(1_000_000):06d}'
        if not Kiosk.objects.filter(branch=branch, pin=pin).exists():
            return pin
    raise ValueError('Could not generate a unique kiosk PIN for this branch.')


def generate_qr_secret():
    return secrets.token_urlsafe(32)


def issue_kiosk_token(kiosk):
    token = AccessToken()
    token['token_type'] = 'kiosk'
    token['kiosk_id'] = str(kiosk.id)
    token['branch_id'] = kiosk.branch_id
    token['restaurant_id'] = kiosk.branch.restaurant_id
    return str(token)


def get_kiosk_from_token_payload(payload):
    if payload.get('token_type') != 'kiosk':
        return None
    kiosk_id = payload.get('kiosk_id')
    if not kiosk_id:
        return None
    return (
        Kiosk.objects.select_related('branch', 'branch__restaurant')
        .filter(id=kiosk_id, status=Kiosk.Status.ACTIVE)
        .first()
    )


def resolve_active_kiosk_by_credentials(*, pin='', qr_secret='', branch_id=None):
    """
    Same credential lookup used by kiosk activate (and logout PIN confirm).
    Returns an active Kiosk or None. Does not issue tokens.
    """
    pin = (pin or '').strip()
    qr_secret = (qr_secret or '').strip()
    qs = Kiosk.objects.select_related('branch', 'branch__restaurant').filter(
        status=Kiosk.Status.ACTIVE,
    )
    if qr_secret:
        return qs.filter(qr_secret=qr_secret).first()
    if not pin:
        return None
    qs = qs.filter(pin=pin)
    if branch_id is not None:
        qs = qs.filter(branch_id=branch_id)
    return qs.first()


class KioskJWTAuthentication(authentication.BaseAuthentication):
    keyword = 'Bearer'

    def authenticate(self, request):
        auth_header = request.META.get('HTTP_AUTHORIZATION', '')
        if not auth_header.startswith(f'{self.keyword} '):
            return None
        raw_token = auth_header[len(self.keyword) + 1 :].strip()
        if not raw_token:
            return None
        try:
            validated = UntypedToken(raw_token)
        except TokenError as exc:
            raise AuthenticationFailed('Invalid or expired kiosk token.') from exc
        kiosk = get_kiosk_from_token_payload(validated)
        if kiosk is None:
            raise AuthenticationFailed('Kiosk is inactive or not found.')
        return (AnonymousUser(), kiosk)


class IsKioskDevice(BasePermission):
    message = 'Valid kiosk device token required.'

    def has_permission(self, request, view):
        return isinstance(getattr(request, 'auth', None), Kiosk)
