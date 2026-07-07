from decimal import Decimal

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from rb.models import Restaurant, User
from rb.platform_models import PlatformCoupon

UserModel = get_user_model()


class PlatformCouponApiTests(APITestCase):
    def setUp(self):
        self.super_admin = UserModel.objects.create_user(
            username='coupon_super',
            email='coupon_super@test.com',
            password='pass12345',
            role=User.Role.SUPER_ADMIN,
        )
        self.owner = UserModel.objects.create_user(
            username='coupon_owner',
            email='coupon_owner@test.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.restaurant = Restaurant.objects.create(
            name='Coupon Test Kitchen',
            city='Mumbai',
            owner=self.owner,
            approval_status='approved',
            is_active=True,
        )
        self.client = APIClient()

    def _admin_client(self):
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f'Bearer {RefreshToken.for_user(self.super_admin).access_token}')
        return client

    def test_create_list_update_delete_coupon(self):
        now = timezone.now()
        create = self._admin_client().post(
            '/api/admin/marketing/coupons/',
            {
                'code': 'save15',
                'discount_type': 'percent',
                'discount_value': '15.00',
                'max_discount': '150.00',
                'min_order_amount': '0.00',
                'valid_from': now.isoformat(),
                'valid_until': (now + timezone.timedelta(days=30)).isoformat(),
                'usage_limit': 5000,
                'is_active': True,
            },
            format='json',
        )
        self.assertEqual(create.status_code, status.HTTP_201_CREATED)
        self.assertEqual(create.data['code'], 'SAVE15')
        self.assertEqual(create.data['display_status'], 'active')
        coupon_id = create.data['id']

        listing = self._admin_client().get('/api/admin/marketing/coupons/')
        self.assertEqual(listing.status_code, status.HTTP_200_OK)
        self.assertEqual(len(listing.data['results']), 1)

        update = self._admin_client().patch(
            f'/api/admin/marketing/coupons/{coupon_id}/',
            {'is_active': False},
            format='json',
        )
        self.assertEqual(update.status_code, status.HTTP_200_OK)
        self.assertFalse(update.data['is_active'])
        self.assertEqual(update.data['display_status'], 'inactive')

        delete = self._admin_client().delete(f'/api/admin/marketing/coupons/{coupon_id}/')
        self.assertEqual(delete.status_code, status.HTTP_204_NO_CONTENT)
        self.assertEqual(PlatformCoupon.objects.count(), 0)

    def test_restaurant_scoped_coupon(self):
        now = timezone.now()
        response = self._admin_client().post(
            '/api/admin/marketing/coupons/',
            {
                'code': 'LOCAL50',
                'discount_type': 'flat',
                'discount_value': '50.00',
                'min_order_amount': '200.00',
                'valid_from': now.isoformat(),
                'restaurant': self.restaurant.id,
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['restaurant'], self.restaurant.id)
        self.assertEqual(response.data['restaurant_name'], self.restaurant.name)

    def test_duplicate_code_rejected(self):
        now = timezone.now()
        PlatformCoupon.objects.create(
            code='DUPCODE',
            discount_type=PlatformCoupon.DiscountType.FLAT,
            discount_value=Decimal('100.00'),
            valid_from=now,
        )
        response = self._admin_client().post(
            '/api/admin/marketing/coupons/',
            {
                'code': 'dupcode',
                'discount_type': 'flat',
                'discount_value': '50.00',
                'valid_from': now.isoformat(),
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)