import datetime

from django.test import TestCase
from django.utils import timezone
from rest_framework import status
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
        self.super_admin = User.objects.create_user(
            username='super@example.com',
            email='super@example.com',
            password='pass12345',
            role=User.Role.SUPER_ADMIN,
        )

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

    def test_customer_create_appears_in_my_reservations(self):
        """Create via /api/reservations/create/ must appear on /api/reservations/my/."""
        self.client.force_authenticate(user=self.customer)
        tomorrow = timezone.now().date() + datetime.timedelta(days=1)
        create = self.client.post(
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
        self.assertEqual(create.status_code, 201)
        reservation_id = create.data['data']['id']

        listing = self.client.get('/api/reservations/my/')
        self.assertEqual(listing.status_code, 200)
        self.assertTrue(listing.data['success'])
        ids = [row['id'] for row in listing.data['data']['results']]
        self.assertIn(reservation_id, ids)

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

    def test_owner_can_create_time_slot(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/time-slots/',
            {
                'day_of_week': 2,
                'start_time': '18:00:00',
                'end_time': '22:00:00',
                'slot_duration_minutes': 60,
                'max_capacity': 15,
                'is_active': True,
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(response.data['success'])
        self.assertEqual(response.data['data']['day_of_week'], 2)

    def test_owner_can_update_and_delete_time_slot(self):
        self.client.force_authenticate(user=self.owner)
        create = self.client.post(
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/time-slots/',
            {
                'day_of_week': 3,
                'start_time': '12:00:00',
                'end_time': '15:00:00',
                'slot_duration_minutes': 45,
                'max_capacity': 10,
            },
            format='json',
        )
        slot_id = create.data['data']['id']
        patch = self.client.patch(
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/time-slots/{slot_id}/',
            {'is_active': False},
            format='json',
        )
        self.assertEqual(patch.status_code, 200)
        self.assertFalse(patch.data['data']['is_active'])

        delete = self.client.delete(
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/time-slots/{slot_id}/',
        )
        self.assertEqual(delete.status_code, 200)

    def test_admin_reservations_csv_export(self):
        Reservation.objects.create(
            branch=self.branch,
            guest_name='Walk-in',
            guest_phone='8888888888',
            guest_email='walkin@example.com',
            party_size=2,
            reservation_date=timezone.now().date() + datetime.timedelta(days=2),
            reservation_time=datetime.time(20, 0),
            reservation_number='RB-TEST-00001',
            confirmation_code='ABC123',
            status=Reservation.Status.CONFIRMED,
        )
        self.client.force_authenticate(user=self.super_admin)
        response = self.client.get('/api/admin/reservations/', {'export': 'csv'})
        self.assertEqual(response.status_code, 200)
        self.assertIn('text/csv', response['Content-Type'])
        body = response.content.decode('utf-8')
        self.assertIn('RB-TEST-00001', body)
        self.assertIn('Walk-in', body)
        self.assertIn('ABC123', body)

    def test_admin_reservations_csv_export_forbidden_for_non_admin(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.get('/api/admin/reservations/', {'export': 'csv'})
        self.assertEqual(response.status_code, 403)

    def test_admin_reservations_csv_export_respects_status_filter(self):
        Reservation.objects.create(
            branch=self.branch,
            guest_name='Confirmed Guest',
            guest_phone='7777777777',
            party_size=2,
            reservation_date=timezone.now().date() + datetime.timedelta(days=3),
            reservation_time=datetime.time(19, 0),
            reservation_number='RB-TEST-CONF',
            confirmation_code='CONF01',
            status=Reservation.Status.CONFIRMED,
        )
        Reservation.objects.create(
            branch=self.branch,
            guest_name='Cancelled Guest',
            guest_phone='6666666666',
            party_size=2,
            reservation_date=timezone.now().date() + datetime.timedelta(days=3),
            reservation_time=datetime.time(20, 0),
            reservation_number='RB-TEST-CANC',
            confirmation_code='CANC01',
            status=Reservation.Status.CANCELLED,
        )
        self.client.force_authenticate(user=self.super_admin)
        response = self.client.get(
            '/api/admin/reservations/',
            {'export': 'csv', 'status': Reservation.Status.CONFIRMED},
        )
        self.assertEqual(response.status_code, 200)
        body = response.content.decode('utf-8')
        self.assertIn('Confirmed Guest', body)
        self.assertNotIn('Cancelled Guest', body)

    def _booking_date(self):
        tomorrow = timezone.now().date() + datetime.timedelta(days=1)
        while tomorrow.weekday() != 0:
            tomorrow += datetime.timedelta(days=1)
        return tomorrow

    def _create_customer_booking(self, time='19:00:00'):
        self.client.force_authenticate(user=self.customer)
        return self.client.post(
            '/api/reservations/create/',
            {
                'branch': self.branch.id,
                'guest_name': 'Customer One',
                'guest_phone': '9999999999',
                'party_size': 2,
                'reservation_date': self._booking_date().isoformat(),
                'reservation_time': time,
            },
            format='json',
        )

    def test_capacity_enforcement_rejects_when_slot_full(self):
        slot = TimeSlot.objects.filter(branch=self.branch, day_of_week=0).first()
        slot.max_capacity = 1
        slot.save(update_fields=['max_capacity'])

        first = self._create_customer_booking()
        self.assertEqual(first.status_code, 201)

        second = self._create_customer_booking()
        self.assertEqual(second.status_code, 400)
        self.assertIn('full', str(second.data).lower())

    def test_closure_blocks_booking(self):
        self.restaurant.is_temporarily_closed = True
        self.restaurant.save(update_fields=['is_temporarily_closed'])
        response = self._create_customer_booking()
        self.assertEqual(response.status_code, 400)
        self.assertIn('closed', str(response.data).lower())

    def test_dine_in_disabled_blocks_booking(self):
        self.restaurant.service_types = ['delivery', 'takeaway']
        self.restaurant.save(update_fields=['service_types'])
        response = self._create_customer_booking()
        self.assertEqual(response.status_code, 400)
        self.assertIn('dine-in', str(response.data).lower())

    def test_owner_can_edit_reservation_details(self):
        reservation = Reservation.objects.create(
            branch=self.branch,
            guest_name='Guest',
            guest_phone='9999999999',
            party_size=2,
            reservation_date=self._booking_date(),
            reservation_time=datetime.time(19, 0),
            reservation_number='RB-TEST-EDIT',
            confirmation_code='EDIT01',
            status=Reservation.Status.PENDING,
        )
        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/reservations/{reservation.id}/',
            {
                'guest_name': 'Updated Guest',
                'party_size': 4,
                'reservation_time': '20:00:00',
            },
            format='json',
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['data']['guest_name'], 'Updated Guest')
        self.assertEqual(response.data['data']['party_size'], 4)
        self.assertEqual(response.data['data']['reservation_time'], '20:00:00')

    def test_owner_cannot_edit_seated_reservation_schedule(self):
        reservation = Reservation.objects.create(
            branch=self.branch,
            guest_name='Seated Guest',
            guest_phone='9999999998',
            party_size=2,
            reservation_date=self._booking_date(),
            reservation_time=datetime.time(19, 0),
            reservation_number='RB-TEST-SEATED',
            confirmation_code='SEAT01',
            status=Reservation.Status.SEATED,
        )
        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/reservations/{reservation.id}/',
            {'reservation_time': '20:00:00'},
            format='json',
        )
        self.assertEqual(response.status_code, 400)

    def test_invalid_status_transition_rejected(self):
        reservation = Reservation.objects.create(
            branch=self.branch,
            guest_name='Guest',
            guest_phone='9999999999',
            party_size=2,
            reservation_date=self._booking_date(),
            reservation_time=datetime.time(19, 0),
            reservation_number='RB-TEST-TRANS',
            confirmation_code='TRNS01',
            status=Reservation.Status.PENDING,
        )
        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/reservations/{reservation.id}/',
            {'status': Reservation.Status.COMPLETED},
            format='json',
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn('transition', str(response.data).lower())

    def test_owner_manual_booking(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/reservations/',
            {
                'branch': self.branch.id,
                'guest_name': 'Phone Guest',
                'guest_phone': '8888888888',
                'party_size': 3,
                'reservation_date': self._booking_date().isoformat(),
                'reservation_time': '19:30:00',
                'source': 'phone',
            },
            format='json',
        )
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data['data']['source'], 'phone')

    def test_invalid_phone_rejected(self):
        self.client.force_authenticate(user=self.customer)
        response = self.client.post(
            '/api/reservations/create/',
            {
                'branch': self.branch.id,
                'guest_name': 'Customer One',
                'guest_phone': '123',
                'party_size': 2,
                'reservation_date': self._booking_date().isoformat(),
                'reservation_time': '19:00:00',
            },
            format='json',
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn('phone', str(response.data).lower())

    def test_time_slots_include_remaining_capacity(self):
        slot = TimeSlot.objects.filter(branch=self.branch, day_of_week=0).first()
        slot.max_capacity = 2
        slot.save(update_fields=['max_capacity'])
        date = self._booking_date()
        response = self.client.get(
            f'/api/reservations/branches/{self.branch.id}/time-slots/',
            {'date': date.isoformat()},
        )
        self.assertEqual(response.status_code, 200)
        first_slot = response.data['data'][0]
        self.assertIn('remaining_capacity', first_slot)
        self.assertIn('is_full', first_slot)
