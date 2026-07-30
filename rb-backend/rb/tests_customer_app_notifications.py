from django.contrib.auth import get_user_model
from django.test import TestCase

from rb.models import Branch, Notification, Restaurant, RestaurantStaff
from rb.order_models import Order
from rb.takeaway_services import create_customer_app_order_notifications

User = get_user_model()


class CustomerAppOrderNotificationTests(TestCase):
    def setUp(self):
        self.owner = User.objects.create_user(
            username='owner_notify',
            email='owner_notify@test.com',
            password='pass12345',
            role='restaurant_owner',
        )
        self.staff_user = User.objects.create_user(
            username='staff_notify',
            email='staff_notify@test.com',
            password='pass12345',
            role='restaurant_staff',
        )
        self.customer = User.objects.create_user(
            username='customer_notify',
            email='customer_notify@test.com',
            password='pass12345',
            role='customer',
        )
        self.restaurant = Restaurant.objects.create(
            owner=self.owner,
            name='Notify Test Kitchen',
            slug='notify-test-kitchen',
            is_active=True,
            approval_status='approved',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='notify-main',
            is_active=True,
            is_primary=True,
        )
        RestaurantStaff.objects.create(
            restaurant=self.restaurant,
            branch=self.branch,
            user=self.staff_user,
            is_active=True,
        )

    def _create_order(self, service_type):
        return Order.objects.create(
            order_number='RB99999999',
            user=self.customer,
            restaurant=self.restaurant,
            branch=self.branch,
            service_type=service_type,
            subtotal='100.00',
            total_amount='105.00',
            tax_amount='5.00',
        )

    def test_delivery_order_creates_owner_and_staff_notifications(self):
        order = self._create_order(Order.ServiceType.DELIVERY)
        create_customer_app_order_notifications(order)

        owner_note = Notification.objects.filter(user=self.owner, message__icontains=order.order_number).first()
        staff_note = Notification.objects.filter(user=self.staff_user, message__icontains=order.order_number).first()

        self.assertIsNotNone(owner_note)
        self.assertEqual(owner_note.title, 'New Delivery Order')
        self.assertEqual(owner_note.redirect_url, '/restaurant-panel/orders')
        self.assertIsNotNone(staff_note)

    def test_dine_in_order_creates_notifications_with_kds_redirect(self):
        order = self._create_order(Order.ServiceType.DINE_IN)
        create_customer_app_order_notifications(order)

        owner_note = Notification.objects.filter(user=self.owner).latest('id')
        self.assertEqual(owner_note.title, 'New Dine-in Order')
        self.assertEqual(owner_note.redirect_url, '/restaurant-staff/live-orders')

    def test_takeaway_order_is_ignored_by_app_notification_helper(self):
        order = self._create_order(Order.ServiceType.TAKEAWAY)
        before = Notification.objects.count()
        create_customer_app_order_notifications(order)
        self.assertEqual(Notification.objects.count(), before)

    def test_delivery_ready_notification_uses_order_tracking_url(self):
        from rb.takeaway_services import notify_order_ready_to_customer

        order = self._create_order(Order.ServiceType.DELIVERY)
        notify_order_ready_to_customer(order)

        note = Notification.objects.filter(user=self.customer).latest('id')
        self.assertIn('/order-tracking', note.redirect_url)
        self.assertNotIn('/pickup-tracking', note.redirect_url)
        self.assertNotIn('Pickup', note.title)
        self.assertEqual(note.title, 'Order being prepared')
        self.assertEqual(
            note.message,
            'Your order is being prepared and will be dispatched soon.',
        )
        self.assertEqual(note.redirect_url, f'/order-tracking/{order.order_number}')
