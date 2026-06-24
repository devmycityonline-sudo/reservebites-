import datetime

from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from rb.models import Branch, Reservation, Restaurant, TimeSlot, User


class ReservationApiTests(TestCase):
    def setUp(self):
        self.owner = User.objects.create_user(
            username='owner1',
            email='owner@test.com',
            password='pass12345',
            full_name='Owner One',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.customer = User.objects.create_user(
            username='cust1',
            email='cust@test.com',
            password='pass12345',
            full_name='Customer One',
            role=User.Role.CUSTOMER,
        )
        self.restaurant = Restaurant.objects.create(
            owner=self.owner,
            name='Test Bistro',
            slug='test-bistro',
            approval_status='approved',
            is_active=True,
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            city='Mumbai',
            is_active=True,
            is_primary=True,
        )
        TimeSlot.objects.create(
            branch=self.branch,
            day_of_week=0,
            start_time=datetime.time(19, 0),
            end_time=datetime.time(22, 0),
        )
        self.client = APIClient()

    def test_public_time_slots(self):
        tomorrow = timezone.now().date() + datetime.timedelta(days=1)
        while tomorrow.weekday() != 0:
            tomorrow += datetime.timedelta(days=1)

        response = self.client.get(
            f'/api/reservations/branches/{self.branch.id}/time-slots/',
            {'date': tomorrow.isoformat()},
        )
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data['success'])
        self.assertGreaterEqual(len(response.data['data']), 1)

    def test_customer_create_reservation(self):
        self.client.force_authenticate(user=self.customer)
        tomorrow = timezone.now().date() + datetime.timedelta(days=1)
        response = self.client.post(
            '/api/reservations/create/',
            {
                'branch': self.branch.id,
                'guest_name': 'Customer One',
                'guest_phone': '9999999999',
                'party_size': 2,
                'reservation_date': tomorrow.isoformat(),
                'reservation_time': '19:00:00',
            },
            format='json',
        )
        self.assertEqual(response.status_code, 201)
        self.assertTrue(response.data['success'])
        self.assertTrue(
            Reservation.objects.filter(customer=self.customer, branch=self.branch).exists()
        )

    def test_owner_list_reservations(self):
        Reservation.objects.create(
            branch=self.branch,
            guest_name='Walk-in',
            guest_phone='8888888888',
            party_size=2,
            reservation_date=timezone.now().date() + datetime.timedelta(days=2),
            reservation_time=datetime.time(20, 0),
            reservation_number='RB-TEST-00001',
            confirmation_code='ABC123',
        )
        self.client.force_authenticate(user=self.owner)
        response = self.client.get(
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/reservations/',
        )
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data['success'])
        self.assertEqual(response.data['data']['total'], 1)
