from django.test import TestCase

from rb.models import Branch, Restaurant, User
from rb.order_customer_utils import resolve_order_customer_name, resolve_order_customer_phone
from rb.order_models import Order


class OrderCustomerDisplayTests(TestCase):
    def setUp(self):
        self.owner = User.objects.create_user(
            phone='9000000001',
            username='owner1',
            full_name='Owner User',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.staff = User.objects.create_user(
            phone='9000000002',
            username='staff1',
            full_name='khushi',
            role=User.Role.RESTAURANT_STAFF,
        )
        self.customer = User.objects.create_user(
            phone='9000000003',
            username='cust1',
            full_name='Rahul Sharma',
            role=User.Role.CUSTOMER,
        )
        self.restaurant = Restaurant.objects.create(
            owner=self.owner,
            name='Test Cafe',
            slug='test-cafe',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            address_line1='Street 1',
            city='Pune',
            state='MH',
            pincode='411001',
        )

    def _order(self, **kwargs):
        defaults = {
            'order_number': 'TKW-2026-00001',
            'user': self.staff,
            'restaurant': self.restaurant,
            'branch': self.branch,
            'service_type': Order.ServiceType.TAKEAWAY,
            'status': Order.Status.PENDING,
            'subtotal': '100.00',
            'tax_amount': '5.00',
            'total_amount': '105.00',
            'order_source': Order.OrderSource.POS,
        }
        defaults.update(kwargs)
        return Order.objects.create(**defaults)

    def test_pos_takeaway_shows_walk_in_not_staff_name(self):
        order = self._order(service_type=Order.ServiceType.TAKEAWAY, token_number=7)
        self.assertEqual(resolve_order_customer_name(order), 'Token #7')

    def test_pos_delivery_uses_delivery_instructions_customer(self):
        order = self._order(
            service_type=Order.ServiceType.DELIVERY,
            delivery_instructions='Customer: Priya Mehta\nPhone: 9876543210\nAddress: MG Road',
        )
        self.assertEqual(resolve_order_customer_name(order), 'Priya Mehta')
        self.assertEqual(resolve_order_customer_phone(order), '9876543210')

    def test_app_order_uses_customer_user(self):
        order = self._order(
            user=self.customer,
            order_source=Order.OrderSource.APP,
            service_type=Order.ServiceType.DELIVERY,
        )
        self.assertEqual(resolve_order_customer_name(order), 'Rahul Sharma')
        self.assertEqual(resolve_order_customer_phone(order), '9000000003')
