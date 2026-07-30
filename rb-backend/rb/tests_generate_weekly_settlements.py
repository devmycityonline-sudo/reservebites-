"""Idempotency + schedule coverage for weekly settlement generation."""

from datetime import datetime, time, timedelta
from decimal import Decimal
from io import StringIO

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import TestCase
from django.utils import timezone

from rb.models import Branch, Restaurant, User
from rb.order_models import Order
from rb.settlement_models import RestaurantSettlement, week_bounds_for

UserModel = get_user_model()


class GenerateWeeklySettlementsCommandTests(TestCase):
    def setUp(self):
        self.owner = UserModel.objects.create_user(
            username='weekly-settle-owner',
            email='weekly-settle-owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.customer = UserModel.objects.create_user(
            username='weekly-settle-cust',
            email='weekly-settle-cust@example.com',
            password='pass12345',
            role=User.Role.CUSTOMER,
        )
        self.restaurant = Restaurant.objects.create(
            name='Weekly Settle Bistro',
            slug='weekly-settle-bistro',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
            commission_rate=Decimal('10.00'),
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='weekly-settle-main',
            is_primary=True,
            is_active=True,
        )
        current_start, _ = week_bounds_for(timezone.localdate())
        self.prev_start = current_start - timedelta(days=7)
        self.prev_end = self.prev_start + timedelta(days=6)
        completed_local = datetime.combine(self.prev_start + timedelta(days=2), time(14, 0))
        completed_at = timezone.make_aware(completed_local)
        self.order = Order.objects.create(
            order_number='RBWEEKSETTLE1',
            user=self.customer,
            restaurant=self.restaurant,
            branch=self.branch,
            service_type=Order.ServiceType.TAKEAWAY,
            status=Order.Status.PICKED_UP,
            subtotal=Decimal('500.00'),
            total_amount=Decimal('500.00'),
            platform_fee=Decimal('0.00'),
            picked_up_at=completed_at,
        )

    def test_command_twice_same_week_does_not_duplicate(self):
        out1 = StringIO()
        call_command(
            'generate_weekly_settlements',
            '--week-start',
            self.prev_start.isoformat(),
            stdout=out1,
        )
        first_count = RestaurantSettlement.objects.filter(
            restaurant=self.restaurant,
            branch=self.branch,
            week_start=self.prev_start,
            week_end=self.prev_end,
        ).count()
        self.assertEqual(first_count, 1)
        settlement = RestaurantSettlement.objects.get(
            restaurant=self.restaurant,
            branch=self.branch,
            week_start=self.prev_start,
        )
        self.assertEqual(settlement.order_count, 1)
        self.assertEqual(settlement.gross_revenue, Decimal('500.00'))

        out2 = StringIO()
        call_command(
            'generate_weekly_settlements',
            '--week-start',
            self.prev_start.isoformat(),
            stdout=out2,
        )
        second_count = RestaurantSettlement.objects.filter(
            restaurant=self.restaurant,
            branch=self.branch,
            week_start=self.prev_start,
            week_end=self.prev_end,
        ).count()
        self.assertEqual(second_count, 1)
        settlement.refresh_from_db()
        self.assertEqual(settlement.order_count, 1)

    def test_previous_week_flag_targets_completed_week(self):
        call_command('generate_weekly_settlements', '--previous-week')
        self.assertTrue(
            RestaurantSettlement.objects.filter(
                restaurant=self.restaurant,
                branch=self.branch,
                week_start=self.prev_start,
                week_end=self.prev_end,
            ).exists()
        )
