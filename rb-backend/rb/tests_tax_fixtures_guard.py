"""Safeguard: tax_fixtures refuse to write into non-test databases."""

from unittest.mock import patch

from django.test import SimpleTestCase

from rb.test_utils.tax_fixtures import (
    _require_test_database,
    create_menu_item_with_tax,
    ensure_test_food_tax_category,
)


class TaxFixturesDatabaseGuardTests(SimpleTestCase):
    def test_require_test_database_accepts_test_prefix(self):
        with patch('rb.test_utils.tax_fixtures.connection') as mock_conn:
            mock_conn.settings_dict = {'NAME': 'test_reservebites'}
            _require_test_database()

    def test_require_test_database_rejects_dev_database(self):
        with patch('rb.test_utils.tax_fixtures.connection') as mock_conn:
            mock_conn.settings_dict = {'NAME': 'reservebites'}
            with self.assertRaises(RuntimeError) as ctx:
                _require_test_database()
            self.assertIn('test_', str(ctx.exception))
            self.assertIn('reservebites', str(ctx.exception))

    def test_create_menu_item_with_tax_rejects_dev_database(self):
        with patch('rb.test_utils.tax_fixtures.connection') as mock_conn:
            mock_conn.settings_dict = {'NAME': 'reservebites'}
            with self.assertRaises(RuntimeError):
                create_menu_item_with_tax(name='Should not persist')

    def test_ensure_test_food_tax_category_rejects_dev_database(self):
        with patch('rb.test_utils.tax_fixtures.connection') as mock_conn:
            mock_conn.settings_dict = {'NAME': 'reservebites'}
            with self.assertRaises(RuntimeError):
                ensure_test_food_tax_category()
