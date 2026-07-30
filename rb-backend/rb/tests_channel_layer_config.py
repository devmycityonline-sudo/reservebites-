import os
from unittest.mock import patch

from django.core.checks import Warning
from django.test import SimpleTestCase, override_settings

from rb.channel_layer_config import (
    check_production_redis_for_channels,
    production_missing_redis_url,
)


class ProductionRedisChannelCheckTests(SimpleTestCase):
    @override_settings(DEBUG=True)
    def test_debug_true_does_not_flag_missing_redis(self):
        with patch.dict(os.environ, {'REDIS_URL': ''}, clear=False):
            os.environ.pop('REDIS_URL', None)
            self.assertFalse(production_missing_redis_url())
            self.assertEqual(check_production_redis_for_channels(None), [])

    @override_settings(DEBUG=False)
    def test_production_with_redis_url_is_ok(self):
        with patch.dict(os.environ, {'REDIS_URL': 'redis://localhost:6379/0'}, clear=False):
            self.assertFalse(production_missing_redis_url())
            self.assertEqual(check_production_redis_for_channels(None), [])

    @override_settings(DEBUG=False)
    def test_production_without_redis_url_warns_exactly_once_as_w002(self):
        with patch.dict(os.environ, {}, clear=False):
            os.environ.pop('REDIS_URL', None)
            self.assertTrue(production_missing_redis_url())
            warnings = check_production_redis_for_channels(None)
            self.assertEqual(len(warnings), 1)
            self.assertIsInstance(warnings[0], Warning)
            self.assertEqual(warnings[0].id, 'rb.W002')
            self.assertIn('REDIS_URL', warnings[0].msg)
