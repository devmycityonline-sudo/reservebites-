import os
from unittest.mock import patch

from django.core.checks import Warning
from django.test import SimpleTestCase, override_settings

from rb.razorpay_webhook_config import (
    MISSING_WEBHOOK_SECRET_IN_PROD_MSG,
    check_production_razorpay_webhook_secret,
    production_missing_webhook_secret,
    warn_if_production_missing_webhook_secret,
)


class RazorpayWebhookSecretCheckTests(SimpleTestCase):
    @override_settings(DEBUG=True)
    def test_debug_true_does_not_flag_missing_secret(self):
        with patch.dict(
            os.environ,
            {
                'RAZORPAY_KEY_ID': 'rzp_test',
                'RAZORPAY_KEY_SECRET': 'secret',
                'RAZORPAY_WEBHOOK_SECRET': '',
            },
            clear=False,
        ):
            self.assertFalse(production_missing_webhook_secret())
            self.assertEqual(check_production_razorpay_webhook_secret(None), [])

    @override_settings(DEBUG=False)
    def test_production_with_keys_and_secret_is_ok(self):
        with patch.dict(
            os.environ,
            {
                'RAZORPAY_KEY_ID': 'rzp_live',
                'RAZORPAY_KEY_SECRET': 'secret',
                'RAZORPAY_WEBHOOK_SECRET': 'whsec_live',
            },
            clear=False,
        ):
            self.assertFalse(production_missing_webhook_secret())
            self.assertEqual(check_production_razorpay_webhook_secret(None), [])

    @override_settings(DEBUG=False)
    def test_production_keys_without_webhook_secret_warns(self):
        with patch.dict(
            os.environ,
            {
                'RAZORPAY_KEY_ID': 'rzp_live',
                'RAZORPAY_KEY_SECRET': 'secret',
                'RAZORPAY_WEBHOOK_SECRET': '',
            },
            clear=False,
        ):
            self.assertTrue(production_missing_webhook_secret())
            warnings = check_production_razorpay_webhook_secret(None)
            self.assertEqual(len(warnings), 1)
            self.assertIsInstance(warnings[0], Warning)
            self.assertEqual(warnings[0].id, 'rb.W003')
            self.assertIn('RAZORPAY_WEBHOOK_SECRET', warnings[0].msg)

    @override_settings(DEBUG=False)
    def test_production_without_razorpay_keys_skips_warning(self):
        with patch.dict(
            os.environ,
            {
                'RAZORPAY_KEY_ID': '',
                'RAZORPAY_KEY_SECRET': '',
                'RAZORPAY_WEBHOOK_SECRET': '',
            },
            clear=False,
        ):
            self.assertFalse(production_missing_webhook_secret())
            self.assertEqual(check_production_razorpay_webhook_secret(None), [])

    @override_settings(DEBUG=False)
    def test_critical_log_when_misconfigured(self):
        with patch.dict(
            os.environ,
            {
                'RAZORPAY_KEY_ID': 'rzp_live',
                'RAZORPAY_KEY_SECRET': 'secret',
                'RAZORPAY_WEBHOOK_SECRET': '',
            },
            clear=False,
        ):
            with self.assertLogs('rb.razorpay_webhook_config', level='CRITICAL') as captured:
                warn_if_production_missing_webhook_secret()
            self.assertTrue(
                any(MISSING_WEBHOOK_SECRET_IN_PROD_MSG in line for line in captured.output)
            )
