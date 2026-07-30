import uuid
from decimal import Decimal

from django.contrib.auth import get_user_model

from rest_framework.test import APITestCase

from menu.models import MenuCategory, MenuItem
from rb.models import Branch, Restaurant
from rb.order_models import Bill, DriveThroughQueue, DriveThroughSettings, Order
from rb.pos_services import (
    build_pos_line_items,
    cancel_pos_order,
    create_pos_order,
    update_pos_drive_through_status,
)
from rb.test_utils.tax_fixtures import create_menu_item_with_tax

User = get_user_model()


class PosDriveThroughStatusTests(APITestCase):
    def setUp(self):
        self.owner = User.objects.create_user(
            username='dt_owner',
            email='dt_owner@test.com',
            password='pass12345',
            role='restaurant_owner',
        )
        self.restaurant = Restaurant.objects.create(
            owner=self.owner,
            name='DT Kitchen',
            slug='dt-kitchen',
            is_active=True,
            approval_status='approved',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Lane',
            branch_code='dt-lane',
            is_active=True,
            is_primary=True,
        )
        DriveThroughSettings.objects.create(branch=self.branch, is_enabled=True)
        category = MenuCategory.objects.create(branch=self.branch, name='Mains')
        self.menu_item = create_menu_item_with_tax(
            category=category,
            branch=self.branch,
            name='DT Burger',
            base_price=Decimal('150.00'),
            is_available=True,
            is_active=True,
        )

    def _create_drive_through_order(self):
        line_items = build_pos_line_items(
            self.branch.id,
            [{'menu_item_id': self.menu_item.id, 'quantity': 1, 'addon_ids': []}],
        )
        return create_pos_order(
            user=self.owner,
            branch=self.branch,
            service_type=Order.ServiceType.DRIVE_THROUGH,
            line_items=line_items,
            idempotency_key=str(uuid.uuid4()),
            vehicle_number='KA01AB1234',
        )

    def test_cancel_drive_through_marks_queue_cancelled_not_collected(self):
        order = self._create_drive_through_order()
        cancel_pos_order(order=order, user=self.owner, reason='Customer left')

        order.refresh_from_db()
        queue_entry = DriveThroughQueue.objects.get(order_id=order.pk)
        self.assertEqual(order.status, Order.Status.CANCELLED)
        self.assertEqual(queue_entry.status, DriveThroughQueue.Status.CANCELLED)

    def test_collect_unpaid_drive_through_order_is_blocked(self):
        order = self._create_drive_through_order()
        order.status = Order.Status.READY
        order.save(update_fields=['status', 'updated_at'])

        with self.assertRaisesMessage(
            ValueError,
            'Bill must be paid before marking as collected.',
        ):
            update_pos_drive_through_status(order=order, user=self.owner, status='collected')

        order.refresh_from_db()
        self.assertEqual(order.payment_status, Order.PaymentStatus.PENDING)
        self.assertNotEqual(order.status, Order.Status.PICKED_UP)
        self.assertFalse(Bill.objects.filter(order_id=order.pk, status=Bill.Status.PAID).exists())

    def test_collect_paid_drive_through_order_succeeds(self):
        order = self._create_drive_through_order()
        order.status = Order.Status.READY
        order.payment_status = Order.PaymentStatus.PAID
        order.save(update_fields=['status', 'payment_status', 'updated_at'])

        updated = update_pos_drive_through_status(order=order, user=self.owner, status='collected')

        self.assertEqual(updated.status, Order.Status.PICKED_UP)
        queue_entry = DriveThroughQueue.objects.get(order_id=order.pk)
        self.assertEqual(queue_entry.status, DriveThroughQueue.Status.COLLECTED)
