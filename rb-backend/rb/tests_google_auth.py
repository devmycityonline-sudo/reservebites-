"""Google OAuth authorization-code authentication checks."""

from unittest.mock import MagicMock, patch

from django.test import override_settings
from rest_framework import status
from rest_framework.test import APIClient, APITestCase


@override_settings(
    GOOGLE_CLIENT_ID='test-google-client-id',
    GOOGLE_CLIENT_SECRET='test-google-client-secret',
    GOOGLE_REDIRECT_URI='http://localhost:8080/auth/google/callback',
)
class GoogleAuthEmailVerifiedTests(APITestCase):
    def setUp(self):
        self.client = APIClient()
        self.url = '/api/auth/customer/google/'

    @patch('google.oauth2.id_token.verify_oauth2_token')
    @patch('requests.post')
    def test_google_auth_rejects_unverified_email(self, mock_post, mock_verify):
        token_response = MagicMock()
        token_response.status_code = 200
        token_response.json.return_value = {'id_token': 'fake-id-token'}
        mock_post.return_value = token_response
        mock_verify.return_value = {
            'email': 'unverified@example.com',
            'email_verified': False,
            'name': 'Unverified User',
            'sub': 'google-sub-unverified',
        }

        response = self.client.post(
            self.url,
            {
                'code': 'auth-code',
                'code_verifier': 'pkce-verifier',
                'redirect_uri': 'http://localhost:8080/auth/google/callback',
            },
            format='json',
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('not verified', str(response.data).lower())
        mock_verify.assert_called_once()
