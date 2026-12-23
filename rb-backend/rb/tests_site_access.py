import json
from unittest.mock import patch

from django.core.cache import cache
from django.test import Client, SimpleTestCase, override_settings

from rb.site_access import ACCESS_COOKIE_MAX_AGE, ACCESS_COOKIE_NAME


@override_settings(
    SITE_LOCK_ENABLED=True,
    SITE_PIN='2468',
    CACHES={
        'default': {
            'BACKEND': 'django.core.cache.backends.locmem.LocMemCache',
            'LOCATION': 'site-access-tests',
        },
    },
)
class SiteAccessTests(SimpleTestCase):
    def setUp(self):
        cache.clear()
        self.client = Client()

    def tearDown(self):
        cache.clear()

    def test_api_routes_require_a_pin_but_pin_endpoints_are_public(self):
        protected = self.client.get('/api/not-a-route/')
        self.assertEqual(protected.status_code, 401)

        status = self.client.get('/api/site-access/status/')
        self.assertEqual(status.status_code, 200)
        self.assertEqual(status.json(), {'enabled': True, 'granted': False})

    def test_razorpay_webhooks_skip_site_pin_but_reject_unsigned_and_invalid_signatures(self):
        body = b'{"event":"payment.captured","payload":{}}'
        endpoints = (
            '/api/saas/payments/razorpay/webhook/',
            '/api/kiosk/payments/razorpay/webhook/',
        )

        with patch.dict('os.environ', {'RAZORPAY_WEBHOOK_SECRET': 'test-webhook-secret'}):
            for endpoint in endpoints:
                for headers in ({}, {'HTTP_X_RAZORPAY_SIGNATURE': 'invalid-signature'}):
                    response = self.client.post(
                        endpoint,
                        data=body,
                        content_type='application/json',
                        **headers,
                    )

                    self.assertEqual(response.status_code, 400, response.content)
                    self.assertIn('Invalid webhook signature', response.json()['error'])

    def test_non_api_routes_are_left_to_the_application_router(self):
        response = self.client.get('/not-a-route/')

        self.assertEqual(response.status_code, 404)

    def test_correct_pin_sets_a_secure_signed_cookie_and_safe_redirect(self):
        response = self.client.post(
            '/api/site-access/verify/',
            data=json.dumps({'pin': '2468', 'next': '/restaurants?city=blr'}),
            content_type='application/json',
            secure=True,
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['redirect'], '/restaurants?city=blr')
        cookie = response.cookies[ACCESS_COOKIE_NAME]
        self.assertTrue(cookie['httponly'])
        self.assertTrue(cookie['secure'])
        self.assertEqual(cookie['samesite'], 'Lax')
        self.assertEqual(int(cookie['max-age']), ACCESS_COOKIE_MAX_AGE)

        protected = self.client.get('/api/not-a-route/', secure=True)
        self.assertEqual(protected.status_code, 404)

    def test_external_redirect_is_rejected(self):
        response = self.client.post(
            '/api/site-access/verify/',
            data=json.dumps({'pin': '2468', 'next': 'https://example.com'}),
            content_type='application/json',
            secure=True,
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['redirect'], '/')

    def test_fifth_wrong_pin_locks_out_further_attempts_for_fifteen_minutes(self):
        for _ in range(4):
            response = self.client.post(
                '/api/site-access/verify/',
                data=json.dumps({'pin': 'wrong'}),
                content_type='application/json',
            )
            self.assertEqual(response.status_code, 401)
            self.assertIn('Incorrect PIN', response.json()['error'])

        locked = self.client.post(
            '/api/site-access/verify/',
            data=json.dumps({'pin': 'wrong'}),
            content_type='application/json',
        )
        self.assertEqual(locked.status_code, 429)
        self.assertEqual(locked['Retry-After'], '900')

        correct_while_locked = self.client.post(
            '/api/site-access/verify/',
            data=json.dumps({'pin': '2468'}),
            content_type='application/json',
        )
        self.assertEqual(correct_while_locked.status_code, 429)

class DisabledSiteAccessTests(SimpleTestCase):
    @override_settings(
        SITE_LOCK_ENABLED=False,
        CACHES={
            'default': {
                'BACKEND': 'django.core.cache.backends.locmem.LocMemCache',
                'LOCATION': 'site-access-disabled-tests',
            },
        },
    )
    def test_lock_can_be_disabled_without_a_pin(self):
        response = self.client.get('/api/site-access/status/')

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {'enabled': False, 'granted': True})
