from datetime import timedelta
from decimal import Decimal
from unittest.mock import patch

import datetime as dt
import zoneinfo

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from rb.models import Branch, Restaurant, User
from rb.offer_models import Offer

UserModel = get_user_model()


class OwnerOfferApiTests(APITestCase):
    def setUp(self):
        self.owner = UserModel.objects.create_user(
            username='offer-owner',
            email='offer-owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
            full_name='Offer Owner',
        )
        self.restaurant = Restaurant.objects.create(
            name='Offer Bistro',
            slug='offer-bistro',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
        )
        Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='offer-main',
            name='Main',
            city='Delhi',
            is_active=True,
        )
        token = RefreshToken.for_user(self.owner)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')
        self.now = timezone.now()

    def test_owner_can_create_and_list_offers(self):
        create_response = self.client.post(
            '/api/offers/',
            {
                'restaurantId': self.restaurant.id,
                'title': 'Weekend Deal',
                'code': 'WEEKEND20',
                'type': 'FLAT',
                'discountType': 'PERCENTAGE',
                'discountValue': '20.00',
                'startDate': self.now.isoformat(),
                'endDate': (self.now + timedelta(days=7)).isoformat(),
            },
            format='json',
        )
        self.assertEqual(create_response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(create_response.data['code'], 'WEEKEND20')

        list_response = self.client.get('/api/offers/', {'restaurantId': self.restaurant.id})
        self.assertEqual(list_response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(list_response.data), 1)

    def test_owner_can_toggle_offer(self):
        offer = Offer.objects.create(
            restaurant=self.restaurant,
            title='Lunch',
            code='LUNCH10',
            type='percentage',
            discount_type='percentage',
            discount_value='10.00',
            start_date=self.now,
            end_date=self.now + timedelta(days=3),
            is_active=True,
        )
        response = self.client.post(f'/api/offers/{offer.id}/toggle/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        offer.refresh_from_db()
        self.assertFalse(offer.is_active)


class OwnerOfferDuplicateRouteRemovedTests(APITestCase):
    def setUp(self):
        self.owner = UserModel.objects.create_user(
            username='offer-dup-removed-owner',
            email='offer-dup-removed-owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.restaurant = Restaurant.objects.create(
            name='Duplicate Removed Bistro',
            slug='duplicate-removed-bistro',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
        )
        token = RefreshToken.for_user(self.owner)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')
        self.now = timezone.now()
        self.offer = Offer.objects.create(
            restaurant=self.restaurant,
            title='Lunch',
            code='LUNCH10',
            type=Offer.OfferType.FLAT,
            discount_type=Offer.DiscountType.PERCENTAGE,
            discount_value=Decimal('10'),
            start_date=self.now,
            end_date=self.now + timedelta(days=3),
            is_active=True,
        )

    def test_duplicate_route_is_removed(self):
        response = self.client.post(f'/api/offers/{self.offer.id}/duplicate/')
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)


class OwnerOfferShowingNowTests(APITestCase):
    IST = zoneinfo.ZoneInfo('Asia/Kolkata')

    def setUp(self):
        self.owner = UserModel.objects.create_user(
            username='offer-showing-owner',
            email='offer-showing-owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.restaurant = Restaurant.objects.create(
            name='Showing Kitchen',
            slug='showing-kitchen',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
        )
        Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='showing-main',
            name='Main',
            city='Delhi',
            is_active=True,
        )
        token = RefreshToken.for_user(self.owner)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')
        self.now = timezone.now()
        window_start = self.now - timedelta(days=7)
        window_end = self.now + timedelta(days=30)
        self.thursday_offer = Offer.objects.create(
            restaurant=self.restaurant,
            title='B2G1',
            code='THURSDAY10',
            type=Offer.OfferType.BOGO,
            discount_type=Offer.DiscountType.PERCENTAGE,
            discount_value=Decimal('100'),
            start_date=window_start,
            end_date=window_end,
            is_active=True,
            schedule={
                'mode': 'always_on',
                'timezone': 'Asia/Kolkata',
                'days_of_week': ['thursday'],
                'all_day': True,
                'time_windows': [],
            },
        )
        self.inactive_offer = Offer.objects.create(
            restaurant=self.restaurant,
            title='Paused',
            code='PAUSED10',
            type=Offer.OfferType.FLAT,
            discount_type=Offer.DiscountType.PERCENTAGE,
            discount_value=Decimal('10'),
            start_date=window_start,
            end_date=window_end,
            is_active=False,
            schedule={
                'mode': 'always_on',
                'timezone': 'Asia/Kolkata',
                'days_of_week': ['thursday'],
                'all_day': True,
                'time_windows': [],
            },
        )
        self.expired_offer = Offer.objects.create(
            restaurant=self.restaurant,
            title='Expired',
            code='EXPIRED10',
            type=Offer.OfferType.FLAT,
            discount_type=Offer.DiscountType.PERCENTAGE,
            discount_value=Decimal('10'),
            start_date=self.now - timedelta(days=30),
            end_date=self.now - timedelta(days=1),
            is_active=True,
            schedule={
                'mode': 'always_on',
                'timezone': 'Asia/Kolkata',
                'days_of_week': ['thursday'],
                'all_day': True,
                'time_windows': [],
            },
        )

    def _list_row(self, code: str):
        response = self.client.get('/api/offers/', {'restaurantId': self.restaurant.id})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        return next(row for row in response.data if row['code'] == code)

    def test_owner_list_marks_thursday_offer_not_showing_on_monday(self):
        monday = dt.datetime(2026, 7, 13, 12, 0, tzinfo=self.IST)
        with patch('django.utils.timezone.now', return_value=monday):
            row = self._list_row(self.thursday_offer.code)
        self.assertEqual(row['status'], 'active')
        self.assertFalse(row['isShowingNow'])
        self.assertEqual(row['scheduleRestrictionSummary'], 'Thu only')

    def test_owner_list_marks_thursday_offer_showing_on_thursday(self):
        thursday = dt.datetime(2026, 7, 16, 12, 0, tzinfo=self.IST)
        with patch('django.utils.timezone.now', return_value=thursday):
            row = self._list_row(self.thursday_offer.code)
        self.assertEqual(row['status'], 'active')
        self.assertTrue(row['isShowingNow'])
        self.assertIsNone(row['scheduleRestrictionSummary'])

    def test_inactive_and_expired_offers_keep_status_without_schedule_summary(self):
        monday = dt.datetime(2026, 7, 13, 12, 0, tzinfo=self.IST)
        with patch('django.utils.timezone.now', return_value=monday):
            inactive = self._list_row(self.inactive_offer.code)
            expired = self._list_row(self.expired_offer.code)
        self.assertEqual(inactive['status'], 'inactive')
        self.assertFalse(inactive['isShowingNow'])
        self.assertIsNone(inactive['scheduleRestrictionSummary'])
        self.assertEqual(expired['status'], 'expired')
        self.assertFalse(expired['isShowingNow'])
        self.assertIsNone(expired['scheduleRestrictionSummary'])
