from decimal import Decimal
from io import StringIO

from django.core.management import call_command
from django.test import TestCase

from rb.models import Branch, CustomerAddress, Notification, Restaurant, User
from rb.order_models import Order
from rb.platform_models import SupportTicket


class CleanupTestArtifactsCommandTests(TestCase):
    def test_cleanup_deletes_prefixed_users_and_owned_records(self):
        owner = User.objects.create_user(
            username='flowcheck_owner_seed',
            email='flowcheck_owner_seed@test.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        restaurant = Restaurant.objects.create(
            name='Cleanup Command Restaurant',
            slug='cleanup-command-restaurant',
            city='Ahmedabad',
            owner=owner,
            approval_status=Restaurant.ApprovalStatus.APPROVED,
            is_active=True,
        )
        branch = Branch.objects.create(
            restaurant=restaurant,
            name='Main',
            branch_code='cleanup-command-main',
            city='Ahmedabad',
            is_active=True,
        )

        user = User.objects.create_user(
            username='flowcheck_test_customer_1',
            email='flowcheck_test_customer_1@test.com',
            password='pass12345',
            role=User.Role.CUSTOMER,
            full_name='Flowcheck Test Customer',
        )
        SupportTicket.objects.create(user=user, subject='Flowcheck Test Ticket')
        Order.objects.create(
            order_number='RB-CLEANUP-TEST-1',
            user=user,
            restaurant=restaurant,
            branch=branch,
            service_type=Order.ServiceType.DELIVERY,
            status=Order.Status.DELIVERED,
            subtotal=Decimal('100.00'),
            total_amount=Decimal('100.00'),
        )
        CustomerAddress.objects.create(
            user=user,
            house_no='1',
            area='Area',
            city='Ahmedabad',
            state='Gujarat',
            pincode='380001',
        )
        Notification.objects.create(
            user=user,
            type=Notification.NotificationType.NEW_ORDER,
            title='Test',
            message='Test notification',
        )

        out = StringIO()
        call_command('cleanup_test_artifacts', stdout=out)
        output = out.getvalue()

        self.assertIn("Deleted test artifacts for prefix 'flowcheck_test_'", output)
        self.assertIn('Users deleted: 1', output)
        self.assertFalse(User.objects.filter(pk=user.pk).exists())
        self.assertEqual(SupportTicket.objects.filter(user_id=user.pk).count(), 0)
        self.assertEqual(Order.objects.filter(user_id=user.pk).count(), 0)
        self.assertEqual(CustomerAddress.objects.filter(user_id=user.pk).count(), 0)
        self.assertEqual(Notification.objects.filter(user_id=user.pk).count(), 0)

    def test_cleanup_is_idempotent_when_nothing_matches(self):
        out = StringIO()
        call_command('cleanup_test_artifacts', stdout=out)
        self.assertIn("Nothing to clean up for prefix 'flowcheck_test_'", out.getvalue())
