"""Customer notification when an order is cancelled (all service types)."""

from django.contrib.auth import get_user_model
from django.test import TestCase

from rb.models import Branch, Notification, Restaurant
from rb.order_models import Order
from rb.takeaway_services import (
    customer_order_tracking_path,
    log_order_status_change,
    notify_order_cancelled_to_customer,
)

User = get_user_model()


class OrderCancelledCustomerNotificationTests(TestCase):
    def setUp(self):
        self.customer = User.objects.create_user(
            username='cancel_notif_customer',
            email='cancel_notif@test.com',
            password='pass12345',
            role='customer',
        )
        owner = User.objects.create_user(
            username='cancel_notif_owner',
            email='cancel_notif_owner@test.com',
            password='pass12345',
            role='restaurant_owner',
        )
        self.restaurant = Restaurant.objects.create(
            owner=owner,
            name='Cancel Notif Cafe',
            slug='cancel-notif-cafe',
            approval_status='approved',
            is_active=True,
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='CN1',
            is_active=True,
        )

    def _make_order(self, service_type: str) -> Order:
        return Order.objects.create(
            user=self.customer,
            restaurant=self.restaurant,
            branch=self.branch,
            service_type=service_type,
            status=Order.Status.PENDING,
            order_number=f'CN-{service_type[:3].upper()}-1',
            subtotal=100,
            total_amount=100,
            cancelled_reason='Kitchen closed early',
        )

    def test_tracking_path_per_service_type(self):
        delivery = self._make_order(Order.ServiceType.DELIVERY)
        takeaway = self._make_order(Order.ServiceType.TAKEAWAY)
        dine_in = self._make_order(Order.ServiceType.DINE_IN)
        drive = self._make_order(Order.ServiceType.DRIVE_THROUGH)
        self.assertEqual(
            customer_order_tracking_path(delivery),
            f'/order-tracking/{delivery.order_number}',
        )
        self.assertEqual(
            customer_order_tracking_path(takeaway),
            f'/pickup-tracking/{takeaway.order_number}',
        )
        self.assertEqual(
            customer_order_tracking_path(dine_in),
            f'/pickup-tracking/{dine_in.order_number}',
        )
        self.assertEqual(
            customer_order_tracking_path(drive),
            f'/pickup-tracking/{drive.order_number}',
        )

    def test_notify_creates_clear_message_with_reason(self):
        order = self._make_order(Order.ServiceType.DELIVERY)
        notify_order_cancelled_to_customer(order)
        notice = Notification.objects.get(
            user=self.customer,
            type=Notification.NotificationType.ORDER_CANCELLED,
        )
        self.assertEqual(notice.title, 'Order Cancelled')
        self.assertIn('has been cancelled', notice.message)
        self.assertIn('Kitchen closed early', notice.message)
        self.assertEqual(notice.redirect_url, f'/order-tracking/{order.order_number}')

    def test_log_status_change_to_cancelled_notifies_each_mode(self):
        for service_type in (
            Order.ServiceType.DELIVERY,
            Order.ServiceType.TAKEAWAY,
            Order.ServiceType.DINE_IN,
            Order.ServiceType.DRIVE_THROUGH,
        ):
            with self.subTest(service_type=service_type):
                order = self._make_order(service_type)
                Notification.objects.filter(user=self.customer).delete()
                log_order_status_change(
                    order,
                    Order.Status.PENDING,
                    Order.Status.CANCELLED,
                )
                self.assertEqual(
                    Notification.objects.filter(
                        user=self.customer,
                        type=Notification.NotificationType.ORDER_CANCELLED,
                    ).count(),
                    1,
                )

    def test_already_cancelled_does_not_duplicate_notification(self):
        order = self._make_order(Order.ServiceType.TAKEAWAY)
        log_order_status_change(order, Order.Status.CANCELLED, Order.Status.CANCELLED)
        self.assertEqual(
            Notification.objects.filter(
                type=Notification.NotificationType.ORDER_CANCELLED
            ).count(),
            0,
        )

    def test_log_status_change_to_rejected_notifies_with_decline_copy(self):
        order = self._make_order(Order.ServiceType.DELIVERY)
        order.rejection_reason = 'Out of ingredients'
        order.save(update_fields=['rejection_reason'])
        Notification.objects.filter(user=self.customer).delete()
        log_order_status_change(
            order,
            Order.Status.PENDING,
            Order.Status.REJECTED,
        )
        notice = Notification.objects.get(
            user=self.customer,
            type=Notification.NotificationType.ORDER_REJECTED,
        )
        self.assertEqual(notice.title, 'Order Declined')
        self.assertIn('declined by the restaurant', notice.message)
        self.assertIn('Out of ingredients', notice.message)

    def test_rejected_notifies_each_mode(self):
        for service_type in (
            Order.ServiceType.DELIVERY,
            Order.ServiceType.TAKEAWAY,
            Order.ServiceType.DINE_IN,
            Order.ServiceType.DRIVE_THROUGH,
        ):
            with self.subTest(service_type=service_type):
                order = self._make_order(service_type)
                order.rejection_reason = 'Busy'
                order.save(update_fields=['rejection_reason'])
                Notification.objects.filter(user=self.customer).delete()
                log_order_status_change(
                    order,
                    Order.Status.PENDING,
                    Order.Status.REJECTED,
                )
                self.assertEqual(
                    Notification.objects.filter(
                        user=self.customer,
                        type=Notification.NotificationType.ORDER_REJECTED,
                    ).count(),
                    1,
                )
