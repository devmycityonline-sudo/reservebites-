"""WebSocket one-time ticket auth helpers."""

from django.core.cache import cache
from django.test import SimpleTestCase, override_settings
from rest_framework.test import APIClient, APITestCase

from django.contrib.auth import get_user_model

from rb.ws_auth import generate_ws_ticket, resolve_ws_ticket

User = get_user_model()


class WsTicketHelpersTests(SimpleTestCase):
    def setUp(self):
        cache.clear()

    def test_ticket_is_single_use(self):
        ticket = generate_ws_ticket('jwt-access-token')
        self.assertEqual(resolve_ws_ticket(ticket), 'jwt-access-token')
        self.assertIsNone(resolve_ws_ticket(ticket))

    def test_unknown_ticket_returns_none(self):
        self.assertIsNone(resolve_ws_ticket('missing-ticket'))


@override_settings(DEBUG=True)
class WsTicketEndpointTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()
        self.user = User.objects.create_user(
            username='ws-ticket-user',
            email='ws-ticket@test.com',
            password='pass12345',
            role='customer',
        )

    def test_authenticated_post_returns_ticket(self):
        self.client.force_authenticate(user=self.user)
        # force_authenticate does not set Authorization header; call generate path via view auth
        # Use JWT-less path: view requires Bearer for generate_ws_ticket content.
        from rest_framework_simplejwt.tokens import RefreshToken

        access = str(RefreshToken.for_user(self.user).access_token)
        response = self.client.post(
            '/api/ws-ticket/',
            {},
            format='json',
            HTTP_AUTHORIZATION=f'Bearer {access}',
        )
        self.assertEqual(response.status_code, 200)
        ticket = response.data['ticket']
        self.assertTrue(ticket)
        self.assertEqual(resolve_ws_ticket(ticket), access)
        self.assertIsNone(resolve_ws_ticket(ticket))

    def test_unauthenticated_rejected(self):
        response = self.client.post('/api/ws-ticket/', {}, format='json')
        self.assertEqual(response.status_code, 401)
