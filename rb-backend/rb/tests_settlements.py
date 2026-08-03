from datetime import date, datetime
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from rb.models import Branch, Restaurant, User
from rb.order_models import Order
from rb.settlement_models import RestaurantSettlement
from rb.services.settlement_service import (
    generate_settlement_for_branch,
    sync_branch_settlements,
)

UserModel = get_user_model()


class RestaurantSettlementTests(APITestCase):
    def setUp(self):
        self.owner = UserModel.objects.create_user(
            username='settlement-owner',
            email='settlement-owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.admin = UserModel.objects.create_user(
            username='settlement-admin',
            email='settlement-admin@example.com',
            password='pass12345',
            role=User.Role.SUPER_ADMIN,
        )
        self.customer = UserModel.objects.create_user(
            username='settlement-customer',
            email='settlement-customer@example.com',
            password='pass12345',
            role=User.Role.CUSTOMER,
        )
        self.restaurant = Restaurant.objects.create(
            name='Settlement Bistro',
            slug='settlement-bistro',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
            commission_rate=Decimal('10.00'),
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='settlement-main',
            address_line1='Road 1',
            city='Ahmedabad',
            state='Gujarat',
            pincode='380001',
            is_primary=True,
            is_active=True,
        )
        Order.objects.create(
            order_number='RBSET10001',
            user=self.customer,
            restaurant=self.restaurant,
            branch=self.branch,
            service_type=Order.ServiceType.TAKEAWAY,
            status=Order.Status.PICKED_UP,
            subtotal=Decimal('500.00'),
            total_amount=Decimal('500.00'),
            platform_fee=Decimal('0.00'),
            created_at=timezone.now(),
        )

        owner_token = RefreshToken.for_user(self.owner)
        self.owner_client = APIClient()
        self.owner_client.credentials(HTTP_AUTHORIZATION=f'Bearer {owner_token.access_token}')
        self.owner_url = f'/api/restaurants/my/{self.restaurant.id}/settlements/'

        admin_token = RefreshToken.for_user(self.admin)
        self.admin_client = APIClient()
        self.admin_client.credentials(HTTP_AUTHORIZATION=f'Bearer {admin_token.access_token}')

        self.area_admin = UserModel.objects.create_user(
            username='settlement-area-admin',
            email='settlement-area-admin@example.com',
            password='pass12345',
            role=User.Role.AREA_ADMIN,
        )
        area_token = RefreshToken.for_user(self.area_admin)
        self.area_admin_client = APIClient()
        self.area_admin_client.credentials(HTTP_AUTHORIZATION=f'Bearer {area_token.access_token}')

    def test_owner_can_list_settlements(self):
        response = self.owner_client.get(
            self.owner_url,
            {'branch_id': self.branch.id},
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['success'])
        self.assertGreaterEqual(len(response.data['data']['results']), 1)
        current = response.data['data']['current_week']
        self.assertIsNotNone(current)
        self.assertEqual(current['total_orders'], 1)

    def test_owner_api_settlements_list(self):
        response = self.owner_client.get(
            '/api/owner/settlements/',
            {'restaurant_id': self.restaurant.id, 'branch_id': self.branch.id},
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['success'])

    def test_branch_settlements_are_isolated(self):
        other_branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Second',
            branch_code='settlement-second',
            address_line1='Road 2',
            city='Ahmedabad',
            state='Gujarat',
            pincode='380002',
            is_active=True,
        )
        sync_branch_settlements(self.restaurant, self.branch, weeks_back=1)
        sync_branch_settlements(self.restaurant, other_branch, weeks_back=1)

        main_response = self.owner_client.get(
            '/api/owner/settlements/',
            {'restaurant_id': self.restaurant.id, 'branch_id': self.branch.id},
        )
        other_response = self.owner_client.get(
            '/api/owner/settlements/',
            {'restaurant_id': self.restaurant.id, 'branch_id': other_branch.id},
        )
        self.assertEqual(main_response.status_code, status.HTTP_200_OK)
        self.assertEqual(other_response.status_code, status.HTTP_200_OK)
        self.assertEqual(main_response.data['data']['current_week']['total_orders'], 1)
        # Zero-order weeks are not created / are filtered from the owner list.
        self.assertIsNone(other_response.data['data']['current_week'])
        self.assertEqual(other_response.data['data']['results'], [])

    def test_settlement_skips_pre_approval_weeks(self):
        self.restaurant.approved_at = timezone.make_aware(datetime(2026, 7, 30, 12, 0, 0))
        self.restaurant.save(update_fields=['approved_at'])
        RestaurantSettlement.objects.filter(restaurant=self.restaurant).delete()

        pre_start = date(2026, 7, 20)  # week before approval (Mon)
        pre_end = date(2026, 7, 26)
        result = generate_settlement_for_branch(
            self.restaurant, self.branch, pre_start, pre_end,
        )
        self.assertIsNone(result)
        self.assertFalse(
            RestaurantSettlement.objects.filter(
                restaurant=self.restaurant,
                branch=self.branch,
                week_start=pre_start,
            ).exists()
        )

        sync_branch_settlements(self.restaurant, self.branch, weeks_back=8)
        self.assertFalse(
            RestaurantSettlement.objects.filter(
                restaurant=self.restaurant,
                week_start__lt=self.restaurant.approved_at.date(),
            ).exists()
        )

    def test_settlement_uses_restaurant_commission_rate(self):
        """Option A: flat Restaurant.commission_rate, not hardcoded 15%."""
        sync_branch_settlements(self.restaurant, self.branch, weeks_back=1)
        settlement = RestaurantSettlement.objects.filter(
            restaurant=self.restaurant,
            branch=self.branch,
        ).first()
        self.assertIsNotNone(settlement)
        self.assertEqual(settlement.commission_rate, Decimal('10.00'))
        self.assertEqual(settlement.gross_revenue, Decimal('500.00'))
        self.assertEqual(settlement.commission_amount, Decimal('50.00'))
        self.assertEqual(settlement.net_payout, Decimal('450.00'))

    def test_admin_mark_settlement_paid_via_new_api(self):
        from rb.settlement_models import PayoutBankDetail

        sync_branch_settlements(self.restaurant, self.branch, weeks_back=1)
        settlement = RestaurantSettlement.objects.filter(restaurant=self.restaurant).first()
        PayoutBankDetail.objects.update_or_create(
            restaurant=self.restaurant,
            defaults={
                'account_holder_name': 'Settlement Owner',
                'account_number': '1234567890',
                'ifsc_code': 'HDFC0001234',
                'bank_name': 'HDFC',
                'is_verified': True,
            },
        )
        response = self.admin_client.post(
            f'/api/admin/settlements/{settlement.id}/mark-paid/',
            {'transaction_id': 'UTR123456'},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        settlement.refresh_from_db()
        self.assertEqual(settlement.status, RestaurantSettlement.Status.PAID)
        self.assertEqual(settlement.payment_reference, 'UTR123456')

    def test_admin_mark_settlement_paid_rejects_already_paid(self):
        sync_branch_settlements(self.restaurant, self.branch, weeks_back=1)
        settlement = RestaurantSettlement.objects.filter(restaurant=self.restaurant).first()
        settlement.status = RestaurantSettlement.Status.PAID
        settlement.payment_reference = 'UTR-EXISTING'
        settlement.save(update_fields=['status', 'payment_reference', 'updated_at'])
        response = self.admin_client.post(
            f'/api/admin/settlements/{settlement.id}/mark-paid/',
            {'transaction_id': 'UTR-NEW'},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        settlement.refresh_from_db()
        self.assertEqual(settlement.payment_reference, 'UTR-EXISTING')

    def test_admin_mark_settlement_paid_rejects_on_hold(self):
        sync_branch_settlements(self.restaurant, self.branch, weeks_back=1)
        settlement = RestaurantSettlement.objects.filter(restaurant=self.restaurant).first()
        settlement.status = RestaurantSettlement.Status.ON_HOLD
        settlement.hold_reason = 'Bank pending'
        settlement.save(update_fields=['status', 'hold_reason', 'updated_at'])
        response = self.admin_client.post(
            f'/api/admin/settlements/{settlement.id}/mark-paid/',
            {'transaction_id': 'UTR-HELD'},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        settlement.refresh_from_db()
        self.assertEqual(settlement.status, RestaurantSettlement.Status.ON_HOLD)

    def test_area_admin_cannot_list_admin_settlements(self):
        sync_branch_settlements(self.restaurant, self.branch, weeks_back=1)
        response = self.area_admin_client.get('/api/admin/settlements/')
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_super_admin_can_list_admin_settlements(self):
        sync_branch_settlements(self.restaurant, self.branch, weeks_back=1)
        response = self.admin_client.get('/api/admin/settlements/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['success'])
        self.assertGreaterEqual(len(response.data['data']), 1)
