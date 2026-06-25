from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from rb.models import Branch, Restaurant, User
from rb.order_models import Order, OrderItem, RestaurantReview

UserModel = get_user_model()


class Phase2SettingsTests(APITestCase):
    def setUp(self):
        self.owner = UserModel.objects.create_user(
            username='phase2-owner',
            email='phase2-owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
            full_name='Phase2 Owner',
        )
        self.restaurant = Restaurant.objects.create(
            name='Phase2 Bistro',
            slug='phase2-bistro',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
            bank_account_number='1234567890',
            ifsc_code='HDFC0000108',
            pan_number='AAAPL1234C',
            account_holder_name='Phase2 Owner',
        )
        token = RefreshToken.for_user(self.owner)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')
        self.url = f'/api/restaurants/my/{self.restaurant.id}/settings/'

    def test_settings_include_payout_and_notifications(self):
        response = self.client.get(self.url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        payout = response.data['data']['payout_details']
        self.assertTrue(payout['bank_account_number_masked'].endswith('7890'))
        self.assertTrue(response.data['data']['notification_preferences']['new_order_push'])

    def test_patch_minimum_order_and_notifications(self):
        response = self.client.patch(
            self.url,
            {
                'minimum_order_amount': '199.50',
                'notification_preferences': {'daily_summary_email': True},
                'payout_details': {'bank_name': 'HDFC Bank'},
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(str(response.data['data']['minimum_order_amount']), '199.50')
        self.assertTrue(response.data['data']['notification_preferences']['daily_summary_email'])
        self.restaurant.refresh_from_db()
        self.assertEqual(self.restaurant.minimum_order_amount, Decimal('199.50'))
        self.assertEqual(self.restaurant.bank_name, 'HDFC Bank')


class Phase2AnalyticsTests(APITestCase):
    def setUp(self):
        self.owner = UserModel.objects.create_user(
            username='analytics-owner',
            email='analytics-owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.customer = UserModel.objects.create_user(
            username='analytics-customer',
            email='analytics-customer@example.com',
            password='pass12345',
            role=User.Role.CUSTOMER,
        )
        self.restaurant = Restaurant.objects.create(
            name='Analytics Kitchen',
            slug='analytics-kitchen',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='analytics-main',
            address_line1='Road 1',
            city='Ahmedabad',
            state='Gujarat',
            pincode='380001',
            is_primary=True,
            is_active=True,
        )
        token = RefreshToken.for_user(self.owner)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')
        self.url = f'/api/restaurants/my/{self.restaurant.id}/analytics/'

        order = Order.objects.create(
            order_number='RBAN10001',
            user=self.customer,
            restaurant=self.restaurant,
            branch=self.branch,
            service_type=Order.ServiceType.DELIVERY,
            status=Order.Status.DELIVERED,
            subtotal=Decimal('200.00'),
            total_amount=Decimal('220.00'),
            created_at=timezone.now(),
        )
        OrderItem.objects.create(
            order=order,
            menu_item_name='Paneer Tikka',
            quantity=2,
            unit_price=Decimal('100.00'),
            item_total=Decimal('200.00'),
        )

    def test_owner_can_fetch_analytics(self):
        response = self.client.get(self.url, {'period': 'week'})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.data['data']
        self.assertEqual(data['summary']['total_orders'], 1)
        self.assertEqual(len(data['best_selling_items']), 1)
        self.assertEqual(data['best_selling_items'][0]['name'], 'Paneer Tikka')


class Phase2ReviewTests(APITestCase):
    def setUp(self):
        self.owner = UserModel.objects.create_user(
            username='review-owner',
            email='review-owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.customer = UserModel.objects.create_user(
            username='review-customer',
            email='review-customer@example.com',
            password='pass12345',
            role=User.Role.CUSTOMER,
            full_name='Happy Guest',
        )
        self.restaurant = Restaurant.objects.create(
            name='Review House',
            slug='review-house',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='review-main',
            address_line1='Road 1',
            city='Ahmedabad',
            state='Gujarat',
            pincode='380001',
            is_primary=True,
            is_active=True,
        )
        self.review = RestaurantReview.objects.create(
            restaurant=self.restaurant,
            branch=self.branch,
            customer=self.customer,
            customer_name='Happy Guest',
            rating=5,
            comment='Excellent food!',
        )
        token = RefreshToken.for_user(self.owner)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')
        self.list_url = f'/api/restaurants/my/{self.restaurant.id}/reviews/'
        self.reply_url = f'{self.list_url}{self.review.id}/reply/'

    def test_owner_can_list_reviews(self):
        response = self.client.get(self.list_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data['data']['results']), 1)
        self.assertEqual(response.data['data']['meta']['average_rating'], 5.0)

    def test_owner_can_reply_to_review(self):
        response = self.client.post(self.reply_url, {'reply': 'Thank you!'}, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.review.refresh_from_db()
        self.assertEqual(self.review.owner_reply, 'Thank you!')
        self.assertIsNotNone(self.review.owner_replied_at)
