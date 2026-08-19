"""Shared API error formatting helpers."""

from django.test import SimpleTestCase

from rb.utils import _flatten_error_message


class ErrorFormattingTests(SimpleTestCase):
    def test_flatten_includes_field_name(self):
        message = _flatten_error_message({'base_price': ['This field is required.']})
        self.assertEqual(message, 'base_price: This field is required.')

    def test_flatten_multiple_fields(self):
        message = _flatten_error_message(
            {
                'name': ['This field may not be blank.'],
                'category': ['This field is required.'],
            }
        )
        self.assertIn('name:', message)
        self.assertIn('category:', message)

    def test_flatten_nested_errors(self):
        message = _flatten_error_message(
            {'components': [{'component_item': ['This field is required.']}]}
        )
        self.assertIn('components', message)
        self.assertIn('component_item', message)
