"""JWT authentication middleware for Django Channels WebSockets.

Production connects with a short-lived one-time ``?ticket=`` (issued via POST /api/ws-ticket/).
``?token=<jwt>`` remains allowed only when DEBUG=True for local tooling.
"""

from __future__ import annotations

import secrets
from urllib.parse import parse_qs

from asgiref.sync import sync_to_async
from channels.db import database_sync_to_async
from channels.middleware import BaseMiddleware
from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.models import AnonymousUser
from django.core.cache import cache
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import AccessToken

User = get_user_model()

WS_TICKET_TTL_SECONDS = 30
WS_TICKET_CACHE_PREFIX = 'ws_ticket:'


def generate_ws_ticket(jwt_token: str) -> str:
    ticket = secrets.token_urlsafe(32)
    cache.set(f'{WS_TICKET_CACHE_PREFIX}{ticket}', jwt_token, timeout=WS_TICKET_TTL_SECONDS)
    return ticket


def resolve_ws_ticket(ticket: str) -> str | None:
    if not ticket:
        return None
    key = f'{WS_TICKET_CACHE_PREFIX}{ticket}'
    token = cache.get(key)
    if token:
        cache.delete(key)  # one-time use
    return token


def get_jwt_from_request(request) -> str:
    auth = (request.META.get('HTTP_AUTHORIZATION') or '').strip()
    if auth.lower().startswith('bearer '):
        return auth[7:].strip()
    return ''


@database_sync_to_async
def _get_active_user(user_id):
    try:
        return User.objects.get(pk=user_id, is_active=True)
    except User.DoesNotExist:
        return AnonymousUser()


async def _jwt_from_scope_query(query: dict) -> str | None:
    ticket_values = query.get('ticket') or []
    if ticket_values:
        return await sync_to_async(resolve_ws_ticket)(ticket_values[0])

    # Local-dev fallback only — never accept raw JWT in the URL outside DEBUG.
    if getattr(settings, 'DEBUG', False):
        token_values = query.get('token') or []
        if token_values:
            return token_values[0]
    return None


class JwtAuthMiddleware(BaseMiddleware):
    """Authenticate WebSocket connections via ``?ticket=`` (or ``?token=`` when DEBUG)."""

    async def __call__(self, scope, receive, send):
        scope = dict(scope)
        query = parse_qs(scope.get('query_string', b'').decode())
        user = AnonymousUser()

        raw_jwt = await _jwt_from_scope_query(query)
        if raw_jwt:
            try:
                validated = AccessToken(raw_jwt)
                user = await _get_active_user(validated['user_id'])
            except (TokenError, KeyError, TypeError, ValueError):
                user = AnonymousUser()

        scope['user'] = user
        return await super().__call__(scope, receive, send)


def JwtAuthMiddlewareStack(inner):
    return JwtAuthMiddleware(inner)


class WsTicketView(APIView):
    """POST /api/ws-ticket/ — exchange Bearer JWT for a one-time WebSocket ticket."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        jwt_token = get_jwt_from_request(request)
        if not jwt_token:
            return Response(
                {'detail': 'Authorization Bearer token is required.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        ticket = generate_ws_ticket(jwt_token)
        return Response({'ticket': ticket})
