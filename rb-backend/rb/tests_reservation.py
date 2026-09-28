import datetime
import uuid

from django.test import TestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from rb.models import Branch, Reservation, Restaurant, Table, TimeSlot, User
from rb.reservation_utils import annotate_slots_with_capacity, generate_virtual_time_slots


def _public_time_slots(response):
    """Normalize public time-slots API payload (object with slots[])."""
    data = response.data['data']
    if isinstance(data, dict):
        return data.get('slots') or [], data
    return data or [], {'slots': data or [], 'online_reservations_configured': True}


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
        # Real floor inventory so create-path capacity checks have bookable units.
        Table.objects.create(branch=self.branch, table_number='T1', capacity=4)
        Table.objects.create(branch=self.branch, table_number='T2', capacity=4)
        self.client = APIClient()
        self.super_admin = User.objects.create_user(
            username='super@example.com',
            email='super@example.com',
            password='pass12345',
            role=User.Role.SUPER_ADMIN,
        )

    def test_today_past_slots_hidden_and_create_rejected(self):
        """Slots and creates use Asia/Kolkata — past IST times must not be bookable."""
        from zoneinfo import ZoneInfo
        from unittest.mock import patch

        ist = ZoneInfo('Asia/Kolkata')
        # Monday 27 Jul 2026 14:45 IST
        frozen = datetime.datetime(2026, 7, 27, 14, 45, tzinfo=ist)
        self.assertEqual(frozen.weekday(), 0)

        TimeSlot.objects.filter(branch=self.branch).delete()
        TimeSlot.objects.create(
            branch=self.branch,
            day_of_week=0,
            start_time=datetime.time(12, 0),
            end_time=datetime.time(22, 0),
            slot_duration_minutes=60,
            max_capacity=10,
        )

        with patch('rb.reservation_services.reservation_local_now', return_value=frozen):
            slots_resp = self.client.get(
                f'/api/reservations/branches/{self.branch.id}/time-slots/',
                {'date': '2026-07-27'},
            )
            self.assertEqual(slots_resp.status_code, 200)
            slot_rows, meta = _public_time_slots(slots_resp)
            starts = [row['start_time'][:5] for row in slot_rows]
            self.assertNotIn('12:00', starts)
            self.assertNotIn('14:00', starts)
            # 15:00 is only 15 min away (< 30 min lead) — also hidden
            self.assertNotIn('15:00', starts)
            self.assertIn('16:00', starts)
            self.assertIsNone(meta.get('message'))

            self.client.force_authenticate(user=self.customer)
            past_create = self.client.post(
                '/api/reservations/create/',
                {
                    'branch': self.branch.id,
                    'guest_name': 'Customer One',
                    'guest_phone': '9999999999',
                    'party_size': 2,
                    'reservation_date': '2026-07-27',
                    'reservation_time': '12:00:00',
                },
                format='json',
            )
            self.assertEqual(past_create.status_code, 400)

            ok_create = self.client.post(
                '/api/reservations/create/',
                {
                    'branch': self.branch.id,
                    'guest_name': 'Customer One',
                    'guest_phone': '9999999999',
                    'party_size': 2,
                    'reservation_date': '2026-07-27',
                    'reservation_time': '16:00:00',
                },
                format='json',
            )
            self.assertEqual(ok_create.status_code, 201)

        # Tomorrow: morning slots remain available regardless of current IST clock.
        tomorrow = frozen.date() + datetime.timedelta(days=1)
        while tomorrow.weekday() != 0:
            tomorrow += datetime.timedelta(days=1)
        TimeSlot.objects.create(
            branch=self.branch,
            day_of_week=tomorrow.weekday(),
            start_time=datetime.time(12, 0),
            end_time=datetime.time(14, 0),
            slot_duration_minutes=60,
            max_capacity=10,
        )
        with patch('rb.reservation_services.reservation_local_now', return_value=frozen):
            future_slots = self.client.get(
                f'/api/reservations/branches/{self.branch.id}/time-slots/',
                {'date': tomorrow.isoformat()},
            )
            self.assertEqual(future_slots.status_code, 200)
            future_rows, future_meta = _public_time_slots(future_slots)
            future_starts = [row['start_time'][:5] for row in future_rows]
            self.assertIn('12:00', future_starts)
            self.assertIsNone(future_meta.get('message'))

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

    def test_seed_timeslots_from_operating_hours(self):
        TimeSlot.objects.filter(branch=self.branch).delete()
        self.branch.operating_hours = {
            'monday': {'is_open': True, 'open': '10:00', 'close': '22:00'},
            'tuesday': {'is_open': False, 'open': '10:00', 'close': '22:00'},
        }
        self.branch.save(update_fields=['operating_hours'])

        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/'
            f'time-slots/seed-from-hours/',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(response.data['success'])
        self.assertEqual(response.data['data']['created'], 1)

        slot = TimeSlot.objects.get(branch=self.branch)
        self.assertEqual(slot.day_of_week, 0)
        self.assertEqual(slot.start_time, datetime.time(10, 0))
        self.assertEqual(slot.end_time, datetime.time(22, 0))
        self.assertFalse(slot.closes_next_day)
        self.assertEqual(slot.slot_duration_minutes, 60)
        self.assertEqual(slot.max_capacity, 20)

        blocked = self.client.post(
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/'
            f'time-slots/seed-from-hours/',
        )
        self.assertEqual(blocked.status_code, 400)

    def test_seed_timeslots_preserves_overnight_and_multi_windows(self):
        TimeSlot.objects.filter(branch=self.branch).delete()
        self.branch.operating_hours = {
            'monday': {
                'is_open': True,
                'slots': [
                    {'open': '10:00', 'close': '00:00', 'closes_next_day': True},
                ],
            },
            'tuesday': {
                'is_open': True,
                'slots': [
                    {'open': '10:00', 'close': '14:00'},
                    {'open': '18:00', 'close': '23:00'},
                ],
            },
        }
        self.branch.save(update_fields=['operating_hours'])

        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/'
            f'time-slots/seed-from-hours/',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['data']['created'], 3)

        monday = TimeSlot.objects.get(branch=self.branch, day_of_week=0)
        self.assertEqual(monday.start_time, datetime.time(10, 0))
        self.assertEqual(monday.end_time, datetime.time(0, 0))
        self.assertTrue(monday.closes_next_day)

        tuesday = list(
            TimeSlot.objects.filter(branch=self.branch, day_of_week=1).order_by('start_time')
        )
        self.assertEqual(len(tuesday), 2)
        self.assertEqual(tuesday[0].start_time, datetime.time(10, 0))
        self.assertEqual(tuesday[0].end_time, datetime.time(14, 0))
        self.assertFalse(tuesday[0].closes_next_day)
        self.assertEqual(tuesday[1].start_time, datetime.time(18, 0))
        self.assertEqual(tuesday[1].end_time, datetime.time(23, 0))
        self.assertFalse(tuesday[1].closes_next_day)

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

    def test_customer_booking_within_advance_window_succeeds(self):
        from unittest.mock import patch
        from zoneinfo import ZoneInfo

        self.restaurant.advance_booking_days = 14
        self.restaurant.save(update_fields=['advance_booking_days'])
        frozen = datetime.datetime(2026, 7, 27, 12, 0, tzinfo=ZoneInfo('Asia/Kolkata'))
        # Exactly 14 days ahead (inclusive boundary).
        target = frozen.date() + datetime.timedelta(days=14)
        TimeSlot.objects.get_or_create(
            branch=self.branch,
            day_of_week=target.weekday(),
            defaults={
                'start_time': datetime.time(19, 0),
                'end_time': datetime.time(22, 0),
                'slot_duration_minutes': 60,
                'max_capacity': 20,
            },
        )
        self.client.force_authenticate(user=self.customer)
        with patch('rb.reservation_services.reservation_local_now', return_value=frozen):
            response = self.client.post(
                '/api/reservations/create/',
                {
                    'branch': self.branch.id,
                    'guest_name': 'Customer One',
                    'guest_phone': '9999999999',
                    'party_size': 2,
                    'reservation_date': target.isoformat(),
                    'reservation_time': '19:00:00',
                },
                format='json',
            )
        self.assertEqual(response.status_code, 201)

    def test_customer_booking_beyond_advance_window_rejected(self):
        from unittest.mock import patch
        from zoneinfo import ZoneInfo

        self.restaurant.advance_booking_days = 14
        self.restaurant.save(update_fields=['advance_booking_days'])
        frozen = datetime.datetime(2026, 7, 27, 12, 0, tzinfo=ZoneInfo('Asia/Kolkata'))
        target = frozen.date() + datetime.timedelta(days=15)
        TimeSlot.objects.get_or_create(
            branch=self.branch,
            day_of_week=target.weekday(),
            defaults={
                'start_time': datetime.time(19, 0),
                'end_time': datetime.time(22, 0),
                'slot_duration_minutes': 60,
                'max_capacity': 20,
            },
        )
        self.client.force_authenticate(user=self.customer)
        with patch('rb.reservation_services.reservation_local_now', return_value=frozen):
            response = self.client.post(
                '/api/reservations/create/',
                {
                    'branch': self.branch.id,
                    'guest_name': 'Customer One',
                    'guest_phone': '9999999999',
                    'party_size': 2,
                    'reservation_date': target.isoformat(),
                    'reservation_time': '19:00:00',
                },
                format='json',
            )
        self.assertEqual(response.status_code, 400)
        self.assertIn('14 days', str(response.data).lower())

    def test_advance_booking_days_zero_allows_far_future(self):
        """0 = unlimited (owner cleared the window in settings)."""
        from unittest.mock import patch
        from zoneinfo import ZoneInfo

        self.restaurant.advance_booking_days = 0
        self.restaurant.save(update_fields=['advance_booking_days'])
        frozen = datetime.datetime(2026, 7, 27, 12, 0, tzinfo=ZoneInfo('Asia/Kolkata'))
        target = frozen.date() + datetime.timedelta(days=120)
        TimeSlot.objects.get_or_create(
            branch=self.branch,
            day_of_week=target.weekday(),
            defaults={
                'start_time': datetime.time(19, 0),
                'end_time': datetime.time(22, 0),
                'slot_duration_minutes': 60,
                'max_capacity': 20,
            },
        )
        self.client.force_authenticate(user=self.customer)
        with patch('rb.reservation_services.reservation_local_now', return_value=frozen):
            response = self.client.post(
                '/api/reservations/create/',
                {
                    'branch': self.branch.id,
                    'guest_name': 'Customer One',
                    'guest_phone': '9999999999',
                    'party_size': 2,
                    'reservation_date': target.isoformat(),
                    'reservation_time': '19:00:00',
                },
                format='json',
            )
        self.assertEqual(response.status_code, 201)

    def test_staff_create_bypasses_advance_booking_window(self):
        from unittest.mock import patch
        from zoneinfo import ZoneInfo

        self.restaurant.advance_booking_days = 7
        self.restaurant.save(update_fields=['advance_booking_days'])
        frozen = datetime.datetime(2026, 7, 27, 12, 0, tzinfo=ZoneInfo('Asia/Kolkata'))
        target = frozen.date() + datetime.timedelta(days=60)
        TimeSlot.objects.get_or_create(
            branch=self.branch,
            day_of_week=target.weekday(),
            defaults={
                'start_time': datetime.time(19, 0),
                'end_time': datetime.time(22, 0),
                'slot_duration_minutes': 60,
                'max_capacity': 20,
            },
        )
        self.client.force_authenticate(user=self.owner)
        with patch('rb.reservation_services.reservation_local_now', return_value=frozen):
            response = self.client.post(
                f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/reservations/',
                {
                    'branch': self.branch.id,
                    'guest_name': 'VIP Guest',
                    'guest_phone': '9876543210',
                    'party_size': 2,
                    'reservation_date': target.isoformat(),
                    'reservation_time': '19:00:00',
                    'source': 'phone',
                },
                format='json',
            )
        self.assertEqual(response.status_code, 201)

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

    def test_staff_reschedule_allows_within_30_min(self):
        """Staff/owner may move a booking into the customer 30-minute lead window."""
        from unittest.mock import patch
        from zoneinfo import ZoneInfo

        ist = ZoneInfo('Asia/Kolkata')
        booking_date = self._booking_date()
        frozen = datetime.datetime(
            booking_date.year,
            booking_date.month,
            booking_date.day,
            18,
            50,
            tzinfo=ist,
        )
        reservation = Reservation.objects.create(
            branch=self.branch,
            guest_name='Guest',
            guest_phone='9999999999',
            party_size=2,
            reservation_date=booking_date,
            reservation_time=datetime.time(21, 0),
            reservation_number='RB-TEST-LEAD',
            confirmation_code='LEAD01',
            status=Reservation.Status.PENDING,
        )
        self.client.force_authenticate(user=self.owner)
        with patch('rb.reservation_services.reservation_local_now', return_value=frozen):
            response = self.client.patch(
                f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/reservations/{reservation.id}/',
                {'reservation_time': '19:00:00'},
                format='json',
            )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['data']['reservation_time'], '19:00:00')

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

    def test_owner_cannot_assign_table_below_party_capacity(self):
        small = Table.objects.get(branch=self.branch, table_number='T1')
        reservation = Reservation.objects.create(
            branch=self.branch,
            guest_name='Large Party',
            guest_phone='9999999997',
            party_size=16,
            reservation_date=self._booking_date(),
            reservation_time=datetime.time(19, 0),
            reservation_number='RB-TEST-CAP',
            confirmation_code='CAP001',
            status=Reservation.Status.CONFIRMED,
        )
        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/reservations/{reservation.id}/',
            {'table': small.id},
            format='json',
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn('accommodate', str(response.data).lower())

    def test_reservation_serializer_shows_merge_table_label(self):
        from rb.reservation_serializers import ReservationSerializer

        group_id = uuid.uuid4()
        t8 = Table.objects.create(
            branch=self.branch,
            table_number='T8',
            capacity=10,
            min_capacity=5,
            merge_group_id=group_id,
            is_merge_primary=True,
        )
        Table.objects.create(
            branch=self.branch,
            table_number='t9',
            capacity=10,
            min_capacity=5,
            merge_group_id=group_id,
        )
        reservation = Reservation.objects.create(
            branch=self.branch,
            table=t8,
            guest_name='Merged Guest',
            guest_phone='9999999996',
            party_size=16,
            reservation_date=self._booking_date(),
            reservation_time=datetime.time(19, 0),
            reservation_number='RB-TEST-MERGE',
            confirmation_code='MRG001',
            status=Reservation.Status.CONFIRMED,
        )
        payload = ReservationSerializer(reservation).data
        self.assertIn('T8', payload['table_number'])
        self.assertIn('t9', payload['table_number'])
        self.assertIn('(merged)', payload['table_number'])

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

    def test_branch_reservations_from_to_date_filter(self):
        self.client.force_authenticate(user=self.owner)
        early = self._booking_date()
        late = early + datetime.timedelta(days=3)
        Reservation.objects.create(
            branch=self.branch,
            guest_name='Early Guest',
            guest_phone='9111111111',
            party_size=2,
            reservation_date=early,
            reservation_time=datetime.time(19, 0),
            reservation_number='RB-RANGE-EARLY',
            confirmation_code='RGEAR1',
            status=Reservation.Status.CONFIRMED,
        )
        Reservation.objects.create(
            branch=self.branch,
            guest_name='Late Guest',
            guest_phone='9222222222',
            party_size=2,
            reservation_date=late,
            reservation_time=datetime.time(19, 0),
            reservation_number='RB-RANGE-LATE',
            confirmation_code='RGLAT1',
            status=Reservation.Status.CONFIRMED,
        )
        response = self.client.get(
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/reservations/',
            {'from_date': early.isoformat(), 'to_date': early.isoformat()},
        )
        self.assertEqual(response.status_code, 200)
        numbers = {row['reservation_number'] for row in response.data['data']['results']}
        self.assertIn('RB-RANGE-EARLY', numbers)
        self.assertNotIn('RB-RANGE-LATE', numbers)

    def test_owner_booking_load_uses_capacity_for_date(self):
        self.client.force_authenticate(user=self.owner)
        booking_date = self._booking_date()
        t1 = Table.objects.filter(branch=self.branch, table_number='T1').first()
        Reservation.objects.create(
            branch=self.branch,
            table=t1,
            guest_name='Load Guest',
            guest_phone='9444444444',
            party_size=2,
            reservation_date=booking_date,
            reservation_time=datetime.time(19, 0),
            reservation_number='RB-LOAD-1',
            confirmation_code='LOAD01',
            status=Reservation.Status.CONFIRMED,
        )
        response = self.client.get(
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/reservations/booking-load/',
            {'date': booking_date.isoformat()},
        )
        self.assertEqual(response.status_code, 200)
        payload = response.data['data']
        self.assertEqual(payload['date'], booking_date.isoformat())
        self.assertIn('day_rollup', payload)
        self.assertIn('capacity_note', payload)
        slot_1900 = next(
            (s for s in payload['slots'] if str(s['start_time']).startswith('19:00')),
            None,
        )
        self.assertIsNotNone(slot_1900)
        self.assertGreaterEqual(slot_1900['booked_count'], 1)
        self.assertEqual(
            slot_1900['booked_count'] + slot_1900['remaining_capacity'],
            slot_1900['max_capacity'],
        )

    def test_staff_time_slots_use_zero_lead(self):
        """Staff picker must surface same-day slots inside the customer 30-min buffer."""
        from unittest.mock import patch
        from zoneinfo import ZoneInfo

        ist = ZoneInfo('Asia/Kolkata')
        # Monday with slots 19:00–22:00; freeze at 18:50 IST (within 30-min of 19:00).
        booking_date = self._booking_date()
        frozen = datetime.datetime(
            booking_date.year,
            booking_date.month,
            booking_date.day,
            18,
            50,
            tzinfo=ist,
        )
        self.client.force_authenticate(user=self.owner)
        with patch('rb.reservation_services.reservation_local_now', return_value=frozen):
            public = self.client.get(
                f'/api/reservations/branches/{self.branch.id}/time-slots/',
                {'date': booking_date.isoformat(), 'party_size': 2},
            )
            staff = self.client.get(
                f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/reservations/time-slots/',
                {'date': booking_date.isoformat(), 'party_size': 2},
            )
        self.assertEqual(public.status_code, 200)
        self.assertEqual(staff.status_code, 200)
        public_starts = [row['start_time'][:5] for row in public.data['data']['slots']]
        staff_starts = [row['start_time'][:5] for row in staff.data['data']['slots']]
        self.assertNotIn('19:00', public_starts)
        self.assertIn('19:00', staff_starts)

    def test_owner_booking_load_range_returns_seven_days(self):
        self.client.force_authenticate(user=self.owner)
        start = self._booking_date()
        end = start + datetime.timedelta(days=6)
        response = self.client.get(
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/reservations/booking-load/',
            {'from_date': start.isoformat(), 'to_date': end.isoformat()},
        )
        self.assertEqual(response.status_code, 200)
        payload = response.data['data']
        self.assertEqual(payload['from_date'], start.isoformat())
        self.assertEqual(payload['to_date'], end.isoformat())
        self.assertEqual(len(payload['days']), 7)
        self.assertEqual(payload['days'][0]['date'], start.isoformat())
        self.assertIn('day_rollup', payload['days'][0])
        self.assertIn('slots', payload['days'][0])

    def test_available_tables_exclude_id_and_include_unavailable(self):
        booking_date = self._booking_date()
        t1 = Table.objects.filter(branch=self.branch, table_number='T1').first()
        t2 = Table.objects.filter(branch=self.branch, table_number='T2').first()
        self.assertIsNotNone(t1)
        self.assertIsNotNone(t2)

        existing = Reservation.objects.create(
            branch=self.branch,
            table=t1,
            guest_name='Booked Guest',
            guest_phone='9333333333',
            party_size=2,
            reservation_date=booking_date,
            reservation_time=datetime.time(19, 0),
            reservation_number='RB-TBL-CONFLICT',
            confirmation_code='TBLCF1',
            status=Reservation.Status.CONFIRMED,
        )

        blocked = self.client.get(
            f'/api/reservations/branches/{self.branch.id}/available-tables/',
            {
                'date': booking_date.isoformat(),
                'party_size': 2,
                'time': '19:00',
                'include_unavailable': 1,
            },
        )
        self.assertEqual(blocked.status_code, 200)
        by_id = {row['id']: row for row in blocked.data['data']['tables']}
        self.assertFalse(by_id[t1.id]['is_available'])
        self.assertIn('booked', (by_id[t1.id]['unavailable_reason'] or '').lower())
        self.assertTrue(by_id[t2.id]['is_available'])

        reassign = self.client.get(
            f'/api/reservations/branches/{self.branch.id}/available-tables/',
            {
                'date': booking_date.isoformat(),
                'party_size': 2,
                'time': '19:00',
                'exclude_id': existing.id,
                'include_unavailable': 1,
            },
        )
        self.assertEqual(reassign.status_code, 200)
        by_id = {row['id']: row for row in reassign.data['data']['tables']}
        self.assertTrue(by_id[t1.id]['is_available'])
        self.assertIsNone(by_id[t1.id]['unavailable_reason'])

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
        slot_rows, _meta = _public_time_slots(response)
        first_slot = slot_rows[0]
        self.assertIn('remaining_capacity', first_slot)
        self.assertIn('is_full', first_slot)

    def test_customer_cancel_sends_email(self):
        from unittest.mock import patch

        from rb.models import Notification

        booking_date = timezone.now().date() + datetime.timedelta(days=7)
        reservation = Reservation.objects.create(
            branch=self.branch,
            customer=self.customer,
            guest_name='Customer One',
            guest_phone='9876543210',
            guest_email='guest-cancel@test.com',
            party_size=2,
            reservation_date=booking_date,
            reservation_time=datetime.time(19, 0),
            reservation_number='RB-CANCEL-CUST',
            confirmation_code='CCAN01',
            status=Reservation.Status.CONFIRMED,
        )
        self.client.force_authenticate(user=self.customer)
        with patch('rb.email_service.send_branded_email') as mock_send:
            response = self.client.post(f'/api/reservations/{reservation.id}/cancel/')
        self.assertEqual(response.status_code, 200)
        reservation.refresh_from_db()
        self.assertEqual(reservation.status, Reservation.Status.CANCELLED)
        mock_send.assert_called_once()
        kwargs = mock_send.call_args.kwargs
        self.assertEqual(kwargs['template_name'], 'reservation_cancellation')
        self.assertEqual(kwargs['recipient_list'], ['guest-cancel@test.com'])
        self.assertEqual(kwargs['context']['cancelled_by'], 'customer')
        guest_notices = Notification.objects.filter(
            user=self.customer,
            type=Notification.NotificationType.RESERVATION_UPDATE,
        )
        self.assertTrue(guest_notices.exists())
        owner_notices = Notification.objects.filter(
            user=self.owner,
            type=Notification.NotificationType.RESERVATION_UPDATE,
            message__icontains='cancelled by guest',
        )
        self.assertTrue(owner_notices.exists())

    def test_owner_cancel_sends_email_to_guest(self):
        from unittest.mock import patch

        from rb.models import Notification

        booking_date = timezone.now().date() + datetime.timedelta(days=7)
        reservation = Reservation.objects.create(
            branch=self.branch,
            customer=self.customer,
            guest_name='Customer One',
            guest_phone='9876543210',
            guest_email='guest-owner-cancel@test.com',
            party_size=2,
            reservation_date=booking_date,
            reservation_time=datetime.time(19, 0),
            reservation_number='RB-CANCEL-OWN',
            confirmation_code='OCAN01',
            status=Reservation.Status.CONFIRMED,
        )
        self.client.force_authenticate(user=self.owner)
        with patch('rb.email_service.send_branded_email') as mock_send:
            response = self.client.patch(
                f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/reservations/{reservation.id}/',
                {'status': 'cancelled'},
                format='json',
            )
        self.assertEqual(response.status_code, 200)
        reservation.refresh_from_db()
        self.assertEqual(reservation.status, Reservation.Status.CANCELLED)
        mock_send.assert_called_once()
        kwargs = mock_send.call_args.kwargs
        self.assertEqual(kwargs['template_name'], 'reservation_cancellation')
        self.assertEqual(kwargs['recipient_list'], ['guest-owner-cancel@test.com'])
        self.assertEqual(kwargs['context']['cancelled_by'], 'restaurant')
        guest_notices = Notification.objects.filter(
            user=self.customer,
            type=Notification.NotificationType.RESERVATION_UPDATE,
            message__icontains='was cancelled',
        )
        self.assertTrue(guest_notices.exists())


class TableBasedSlotCapacityStage1Tests(TestCase):
    """Stage 1: remaining_capacity must reflect real table units — never fake 50."""

    def setUp(self):
        self.owner = User.objects.create_user(
            username='cap_owner',
            email='cap_owner@test.com',
            password='pass12345',
            full_name='Capacity Owner',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.restaurant = Restaurant.objects.create(
            owner=self.owner,
            name='Capacity Bistro',
            slug='capacity-bistro',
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
        self.client = APIClient()

    def _monday(self):
        day = timezone.now().date() + datetime.timedelta(days=1)
        while day.weekday() != 0:
            day += datetime.timedelta(days=1)
        return day

    def _slot(self, start='19:00:00', end='19:30:00', max_capacity=None):
        return {
            'id': -1,
            'day_of_week': 0,
            'day_name': 'Monday',
            'start_time': start,
            'end_time': end,
            'slot_duration_minutes': 30,
            'max_capacity': max_capacity,
            'is_active': True,
        }

    def _annotate(self, slots, party_size=2):
        return annotate_slots_with_capacity(
            self.branch,
            self._monday(),
            slots,
            party_size=party_size,
        )

    def _remaining_at(self, slots, start_time, party_size=2):
        annotated = self._annotate(slots, party_size=party_size)
        match = next(s for s in annotated if s['start_time'] == start_time)
        return match['remaining_capacity'], match

    def test_two_tables_empty_day_shows_two_left(self):
        Table.objects.create(branch=self.branch, table_number='A', capacity=4)
        Table.objects.create(branch=self.branch, table_number='B', capacity=4)
        remaining, slot = self._remaining_at([self._slot()], '19:00:00', party_size=2)
        self.assertEqual(remaining, 2)
        self.assertEqual(slot['max_capacity'], 2)
        self.assertNotEqual(remaining, 50)
        self.assertFalse(slot['is_full'])

    def test_assigned_table_booking_reduces_overlapping_slot_only(self):
        table_a = Table.objects.create(branch=self.branch, table_number='A', capacity=4)
        Table.objects.create(branch=self.branch, table_number='B', capacity=4)
        date = self._monday()
        Reservation.objects.create(
            branch=self.branch,
            table=table_a,
            guest_name='Assigned Guest',
            guest_phone='9000000001',
            party_size=2,
            reservation_date=date,
            reservation_time=datetime.time(19, 0),
            duration_minutes=60,
            status=Reservation.Status.CONFIRMED,
        )
        slots = [
            self._slot('19:00:00', '19:30:00'),
            self._slot('20:00:00', '20:30:00'),
        ]
        annotated = self._annotate(slots, party_size=2)
        by_time = {s['start_time']: s['remaining_capacity'] for s in annotated}
        self.assertEqual(by_time['19:00:00'], 1)
        self.assertEqual(by_time['20:00:00'], 2)

    def test_unassigned_booking_consumes_one_unit(self):
        Table.objects.create(branch=self.branch, table_number='A', capacity=4)
        Table.objects.create(branch=self.branch, table_number='B', capacity=4)
        date = self._monday()
        Reservation.objects.create(
            branch=self.branch,
            guest_name='Unassigned Guest',
            guest_phone='9000000002',
            party_size=2,
            reservation_date=date,
            reservation_time=datetime.time(19, 0),
            status=Reservation.Status.CONFIRMED,
        )
        remaining, _ = self._remaining_at([self._slot()], '19:00:00', party_size=2)
        self.assertEqual(remaining, 1)

    def test_merge_group_counts_as_one_unit(self):
        merge_id = uuid.uuid4()
        Table.objects.create(
            branch=self.branch,
            table_number='T1',
            capacity=3,
            merge_group_id=merge_id,
            is_merge_primary=True,
        )
        Table.objects.create(
            branch=self.branch,
            table_number='T2',
            capacity=3,
            merge_group_id=merge_id,
            is_merge_primary=False,
        )
        Table.objects.create(branch=self.branch, table_number='Solo4', capacity=4)
        remaining, slot = self._remaining_at(
            [self._slot()],
            '19:00:00',
            party_size=5,
        )
        # Merge seats 6 (one unit); solo 4 does not fit party of 5.
        self.assertEqual(remaining, 1)
        self.assertEqual(slot['max_capacity'], 1)

    def test_owner_timeslot_ceiling_caps_table_capacity(self):
        for i in range(3):
            Table.objects.create(branch=self.branch, table_number=f'T{i}', capacity=4)
        remaining, slot = self._remaining_at(
            [self._slot(max_capacity=1)],
            '19:00:00',
            party_size=2,
        )
        self.assertEqual(remaining, 1)
        self.assertEqual(slot['max_capacity'], 1)

    def test_public_slots_use_opening_hours_when_no_custom_timeslots(self):
        """Without custom TimeSlot rows, public API generates slots from operating hours."""
        TimeSlot.objects.filter(branch=self.branch).delete()
        Table.objects.create(branch=self.branch, table_number='A', capacity=4)
        Table.objects.create(branch=self.branch, table_number='B', capacity=4)
        self.branch.operating_hours = {
            day: {'open': '18:00', 'close': '22:00', 'is_open': True}
            for day in (
                'monday',
                'tuesday',
                'wednesday',
                'thursday',
                'friday',
                'saturday',
                'sunday',
            )
        }
        self.branch.save(update_fields=['operating_hours'])

        date = self._monday()
        response = self.client.get(
            f'/api/reservations/branches/{self.branch.id}/time-slots/',
            {'date': date.isoformat(), 'party_size': 2},
        )
        self.assertEqual(response.status_code, 200)
        slot_rows, meta = _public_time_slots(response)
        self.assertTrue(slot_rows)
        self.assertTrue(meta.get('online_reservations_configured'))
        self.assertTrue(any(s['start_time'].startswith('18:00') for s in slot_rows))
        self.assertIsNone(meta.get('message'))

    def test_public_slots_keep_evening_times_for_today(self):
        from zoneinfo import ZoneInfo
        from unittest.mock import patch

        TimeSlot.objects.filter(branch=self.branch).delete()
        Table.objects.create(branch=self.branch, table_number='A', capacity=4)
        self.branch.operating_hours = {
            day: {'open': '10:00', 'close': '23:00', 'is_open': True}
            for day in (
                'monday',
                'tuesday',
                'wednesday',
                'thursday',
                'friday',
                'saturday',
                'sunday',
            )
        }
        self.branch.save(update_fields=['operating_hours'])
        frozen = datetime.datetime(2026, 9, 14, 17, 6, tzinfo=ZoneInfo('Asia/Kolkata'))
        self.assertEqual(frozen.weekday(), 0)
        with patch('rb.reservation_services.reservation_local_now', return_value=frozen):
            response = self.client.get(
                f'/api/reservations/branches/{self.branch.id}/time-slots/',
                {'date': '2026-09-14', 'party_size': 2},
            )
        self.assertEqual(response.status_code, 200)
        slot_rows, meta = _public_time_slots(response)
        starts = [row['start_time'][:5] for row in slot_rows]
        self.assertNotIn('16:00', starts)
        self.assertIn('18:00', starts)
        self.assertIn('22:30', starts)
        self.assertIsNone(meta.get('message'))

    def test_custom_timeslots_override_opening_hours_for_that_weekday(self):
        TimeSlot.objects.filter(branch=self.branch).delete()
        Table.objects.create(branch=self.branch, table_number='A', capacity=4)
        self.branch.operating_hours = {
            day: {'open': '10:00', 'close': '22:00', 'is_open': True}
            for day in (
                'monday',
                'tuesday',
                'wednesday',
                'thursday',
                'friday',
                'saturday',
                'sunday',
            )
        }
        self.branch.save(update_fields=['operating_hours'])
        TimeSlot.objects.create(
            branch=self.branch,
            day_of_week=0,
            start_time=datetime.time(19, 0),
            end_time=datetime.time(21, 0),
            slot_duration_minutes=60,
            max_capacity=10,
        )

        date = self._monday()
        response = self.client.get(
            f'/api/reservations/branches/{self.branch.id}/time-slots/',
            {'date': date.isoformat(), 'party_size': 2},
        )
        self.assertEqual(response.status_code, 200)
        slot_rows, _meta = _public_time_slots(response)
        starts = [row['start_time'][:5] for row in slot_rows]
        self.assertIn('19:00', starts)
        self.assertIn('10:00', starts)
        self.assertNotIn('19:30', starts)
        dinner = next(row for row in slot_rows if row['start_time'].startswith('19:00'))
        self.assertEqual(dinner['slot_duration_minutes'], 60)

    def test_lunch_custom_slot_still_shows_evening_opening_hours(self):
        from zoneinfo import ZoneInfo
        from unittest.mock import patch

        TimeSlot.objects.filter(branch=self.branch).delete()
        Table.objects.create(branch=self.branch, table_number='A', capacity=4)
        self.branch.operating_hours = {
            day: {'open': '10:00', 'close': '20:00', 'is_open': True}
            for day in (
                'monday',
                'tuesday',
                'wednesday',
                'thursday',
                'friday',
                'saturday',
                'sunday',
            )
        }
        self.branch.save(update_fields=['operating_hours'])
        TimeSlot.objects.create(
            branch=self.branch,
            day_of_week=0,
            start_time=datetime.time(12, 0),
            end_time=datetime.time(15, 0),
            slot_duration_minutes=60,
            max_capacity=10,
        )
        frozen = datetime.datetime(2026, 9, 14, 17, 28, tzinfo=ZoneInfo('Asia/Kolkata'))
        with patch('rb.reservation_services.reservation_local_now', return_value=frozen):
            response = self.client.get(
                f'/api/reservations/branches/{self.branch.id}/time-slots/',
                {'date': '2026-09-14', 'party_size': 2},
            )
        self.assertEqual(response.status_code, 200)
        slot_rows, meta = _public_time_slots(response)
        starts = [row['start_time'][:5] for row in slot_rows]
        self.assertNotIn('12:00', starts)
        self.assertIn('18:00', starts)
        self.assertIn('19:30', starts)
        self.assertIsNone(meta.get('message'))

    def test_closed_operating_day_returns_no_virtual_slots(self):
        TimeSlot.objects.filter(branch=self.branch).delete()
        self.branch.operating_hours = {
            'monday': {'open': '10:00', 'close': '22:00', 'is_open': False},
            'tuesday': {'open': '10:00', 'close': '22:00', 'is_open': True},
        }
        self.branch.save(update_fields=['operating_hours'])

        date = self._monday()
        response = self.client.get(
            f'/api/reservations/branches/{self.branch.id}/time-slots/',
            {'date': date.isoformat(), 'party_size': 2},
        )
        self.assertEqual(response.status_code, 200)
        slot_rows, meta = _public_time_slots(response)
        self.assertEqual(slot_rows, [])
        self.assertTrue(meta.get('online_reservations_configured'))
        self.assertEqual(
            meta.get('message'),
            'No reservation times available on this date — try another day.',
        )


class TableBasedCreateCapacityStage2Tests(TestCase):
    """Stage 2: create must reject when table-based remaining capacity is 0."""

    def setUp(self):
        self.owner = User.objects.create_user(
            username='s2_owner',
            email='s2_owner@test.com',
            password='pass12345',
            full_name='Stage2 Owner',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.customer = User.objects.create_user(
            username='s2_cust',
            email='s2_cust@test.com',
            password='pass12345',
            full_name='Stage2 Customer',
            role=User.Role.CUSTOMER,
        )
        self.restaurant = Restaurant.objects.create(
            owner=self.owner,
            name='Stage2 Bistro',
            slug='stage2-bistro',
            approval_status='approved',
            is_active=True,
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            city='Mumbai',
            is_active=True,
            is_primary=True,
            operating_hours={
                day: {'open': '18:00', 'close': '22:00', 'is_open': True}
                for day in (
                    'monday',
                    'tuesday',
                    'wednesday',
                    'thursday',
                    'friday',
                    'saturday',
                    'sunday',
                )
            },
        )
        # Custom TimeSlots required for public slot list (no operating-hours fallback).
        TimeSlot.objects.create(
            branch=self.branch,
            day_of_week=0,
            start_time=datetime.time(18, 0),
            end_time=datetime.time(22, 0),
            slot_duration_minutes=30,
            max_capacity=20,
        )
        Table.objects.create(branch=self.branch, table_number='A', capacity=4)
        Table.objects.create(branch=self.branch, table_number='B', capacity=4)
        self.client = APIClient()

    def _monday(self):
        day = timezone.now().date() + datetime.timedelta(days=1)
        while day.weekday() != 0:
            day += datetime.timedelta(days=1)
        return day

    def _create(self, *, guest_name, phone, party_size=2, time='19:00:00', table=None):
        self.client.force_authenticate(user=self.customer)
        payload = {
            'branch': self.branch.id,
            'guest_name': guest_name,
            'guest_phone': phone,
            'party_size': party_size,
            'reservation_date': self._monday().isoformat(),
            'reservation_time': time,
        }
        if table is not None:
            payload['table'] = table.id
        return self.client.post('/api/reservations/create/', payload, format='json')

    def test_two_bookings_succeed_third_rejected(self):
        first = self._create(guest_name='Guest One', phone='9111111111')
        second = self._create(guest_name='Guest Two', phone='9222222222')
        third = self._create(guest_name='Guest Three', phone='9333333333')

        self.assertEqual(first.status_code, 201, first.data)
        self.assertEqual(second.status_code, 201, second.data)
        self.assertEqual(third.status_code, 400, third.data)
        self.assertIn('full', str(third.data).lower())

        # Display agrees with enforcement: 0 left after two unassigned bookings.
        slots = self.client.get(
            f'/api/reservations/branches/{self.branch.id}/time-slots/',
            {
                'date': self._monday().isoformat(),
                'party_size': 2,
            },
        )
        self.assertEqual(slots.status_code, 200)
        slot_rows, _meta = _public_time_slots(slots)
        slot_1900 = next(s for s in slot_rows if s['start_time'].startswith('19:00'))
        self.assertEqual(slot_1900['remaining_capacity'], 0)
        self.assertTrue(slot_1900['is_full'])

    def test_owner_ceiling_rejects_even_when_tables_remain(self):
        TimeSlot.objects.filter(branch=self.branch).update(max_capacity=1)
        first = self._create(guest_name='Ceiling One', phone='9444444444')
        second = self._create(guest_name='Ceiling Two', phone='9555555555')
        self.assertEqual(first.status_code, 201, first.data)
        self.assertEqual(second.status_code, 400, second.data)
        self.assertIn('full', str(second.data).lower())

    def test_selected_table_conflict_still_enforced(self):
        table_a = Table.objects.get(branch=self.branch, table_number='A')
        first = self._create(
            guest_name='Table Guest',
            phone='9666666666',
            table=table_a,
        )
        conflict = self._create(
            guest_name='Conflict Guest',
            phone='9777777777',
            table=table_a,
        )
        self.assertEqual(first.status_code, 201, first.data)
        self.assertEqual(conflict.status_code, 400, conflict.data)
        self.assertIn('already booked', str(conflict.data).lower())

        # Other free table can still be booked (table path skips unit-capacity assert).
        table_b = Table.objects.get(branch=self.branch, table_number='B')
        other = self._create(
            guest_name='Other Table',
            phone='9888888888',
            table=table_b,
        )
        self.assertEqual(other.status_code, 201, other.data)


class ZeroTablesBlockStage3Tests(TestCase):
    """Stage 3: zero configured tables blocks online create; staff/phone still allowed."""

    def setUp(self):
        self.owner = User.objects.create_user(
            username='s3_owner',
            email='s3_owner@test.com',
            password='pass12345',
            full_name='Stage3 Owner',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.customer = User.objects.create_user(
            username='s3_cust',
            email='s3_cust@test.com',
            password='pass12345',
            full_name='Stage3 Customer',
            role=User.Role.CUSTOMER,
        )
        self.restaurant = Restaurant.objects.create(
            owner=self.owner,
            name='Stage3 Bistro',
            slug='stage3-bistro',
            approval_status='approved',
            is_active=True,
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            city='Mumbai',
            is_active=True,
            is_primary=True,
            operating_hours={
                day: {'open': '18:00', 'close': '22:00', 'is_open': True}
                for day in (
                    'monday',
                    'tuesday',
                    'wednesday',
                    'thursday',
                    'friday',
                    'saturday',
                    'sunday',
                )
            },
        )
        TimeSlot.objects.create(
            branch=self.branch,
            day_of_week=0,
            start_time=datetime.time(19, 0),
            end_time=datetime.time(22, 0),
        )
        self.client = APIClient()

    def _monday(self):
        day = timezone.now().date() + datetime.timedelta(days=1)
        while day.weekday() != 0:
            day += datetime.timedelta(days=1)
        return day

    def test_customer_can_book_without_tables(self):
        self.assertFalse(Table.objects.filter(branch=self.branch).exists())
        self.client.force_authenticate(user=self.customer)
        response = self.client.post(
            '/api/reservations/create/',
            {
                'branch': self.branch.id,
                'guest_name': 'Customer One',
                'guest_phone': '9000000001',
                'party_size': 2,
                'reservation_date': self._monday().isoformat(),
                'reservation_time': '19:00:00',
            },
            format='json',
        )
        self.assertEqual(response.status_code, 201, response.data)
        self.assertTrue(
            Reservation.objects.filter(branch=self.branch, guest_phone='9000000001').exists()
        )

    def test_staff_phone_create_allowed_with_zero_tables(self):
        self.assertFalse(Table.objects.filter(branch=self.branch).exists())
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/reservations/',
            {
                'branch': self.branch.id,
                'guest_name': 'Phone Guest',
                'guest_phone': '9000000002',
                'party_size': 2,
                'reservation_date': self._monday().isoformat(),
                'reservation_time': '19:00:00',
                'source': 'phone',
            },
            format='json',
        )
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data['data']['source'], 'phone')
        self.assertTrue(
            Reservation.objects.filter(branch=self.branch, guest_phone='9000000002').exists()
        )

    def test_customer_create_still_works_when_tables_exist(self):
        Table.objects.create(branch=self.branch, table_number='A', capacity=4)
        Table.objects.create(branch=self.branch, table_number='B', capacity=4)
        self.client.force_authenticate(user=self.customer)
        response = self.client.post(
            '/api/reservations/create/',
            {
                'branch': self.branch.id,
                'guest_name': 'Customer Two',
                'guest_phone': '9000000003',
                'party_size': 2,
                'reservation_date': self._monday().isoformat(),
                'reservation_time': '19:00:00',
            },
            format='json',
        )
        self.assertEqual(response.status_code, 201, response.data)
        self.assertTrue(
            Reservation.objects.filter(branch=self.branch, guest_phone='9000000003').exists()
        )


class OperatingHoursKeyAndNoSeatingCopyTests(TestCase):
    """Follow-ups: abbrev hours keys + no_seating vs full distinction."""

    def setUp(self):
        self.owner = User.objects.create_user(
            username='hours_owner',
            email='hours_owner@test.com',
            password='pass12345',
            full_name='Hours Owner',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.restaurant = Restaurant.objects.create(
            owner=self.owner,
            name='Hours Bistro',
            slug='hours-bistro',
            approval_status='approved',
            is_active=True,
            operating_hours={
                day: {'open': '10:00', 'close': '23:00', 'is_open': True}
                for day in (
                    'monday',
                    'tuesday',
                    'wednesday',
                    'thursday',
                    'friday',
                    'saturday',
                    'sunday',
                )
            },
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Abbrev Hours',
            city='Mumbai',
            is_active=True,
            is_primary=True,
            operating_hours={
                day: {'open': '10:00', 'close': '22:00', 'is_open': True}
                for day in ('mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun')
            },
        )

    def _monday(self):
        day = timezone.now().date() + datetime.timedelta(days=1)
        while day.weekday() != 0:
            day += datetime.timedelta(days=1)
        return day

    def test_abbrev_operating_hours_keys_generate_monday_slots(self):
        from rb.operating_hours_utils import resolve_day_hours
        from rb.reservation_utils import generate_virtual_time_slots

        date = self._monday()
        resolved = resolve_day_hours(self.branch.operating_hours, date.weekday())
        self.assertIsNotNone(resolved)
        self.assertTrue(resolved.get('is_open'))

        slots = generate_virtual_time_slots(self.branch, date)
        self.assertGreater(len(slots), 0)
        self.assertTrue(any(s['start_time'].startswith('10:00') for s in slots))

    def test_zero_tables_still_bookable_with_fallback_capacity(self):
        date = self._monday()
        slots = generate_virtual_time_slots(self.branch, date)
        annotated = annotate_slots_with_capacity(self.branch, date, slots, party_size=2)
        self.assertTrue(annotated)
        for slot in annotated:
            self.assertGreater(slot['remaining_capacity'], 0)
            self.assertFalse(slot['is_full'])
            self.assertIsNone(slot['unavailable_reason'])
            self.assertFalse(slot['seating_configured'])

    def test_booked_out_branch_marks_unavailable_reason_full(self):
        Table.objects.create(branch=self.branch, table_number='Only', capacity=4)
        date = self._monday()
        Reservation.objects.create(
            branch=self.branch,
            guest_name='Taken',
            guest_phone='9000000099',
            party_size=2,
            reservation_date=date,
            reservation_time=datetime.time(19, 0),
            status=Reservation.Status.CONFIRMED,
        )
        slot = {
            'id': -1,
            'day_of_week': 0,
            'day_name': 'Monday',
            'start_time': '19:00:00',
            'end_time': '19:30:00',
            'slot_duration_minutes': 30,
            'max_capacity': None,
            'is_active': True,
        }
        annotated = annotate_slots_with_capacity(self.branch, date, [slot], party_size=2)
        self.assertEqual(annotated[0]['unavailable_reason'], 'full')
        self.assertTrue(annotated[0]['seating_configured'])

    def test_custom_timeslots_still_returned_by_public_api(self):
        Table.objects.create(branch=self.branch, table_number='A', capacity=4)
        TimeSlot.objects.create(
            branch=self.branch,
            day_of_week=0,
            start_time=datetime.time(19, 0),
            end_time=datetime.time(22, 0),
            slot_duration_minutes=30,
            max_capacity=10,
        )
        date = self._monday()
        response = self.client.get(
            f'/api/reservations/branches/{self.branch.id}/time-slots/',
            {'date': date.isoformat(), 'party_size': 2},
        )
        self.assertEqual(response.status_code, 200)
        slot_rows, meta = _public_time_slots(response)
        self.assertTrue(meta.get('online_reservations_configured'))
        self.assertTrue(slot_rows)
        self.assertTrue(any(s['start_time'].startswith('19:00') for s in slot_rows))


class PublicBranchReservationSetupTests(TestCase):
    def setUp(self):
        self.owner = User.objects.create_user(
            username='setup_owner',
            email='setup_owner@test.com',
            password='pass12345',
            full_name='Setup Owner',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.restaurant = Restaurant.objects.create(
            owner=self.owner,
            name='Setup Bistro',
            slug='setup-bistro',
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
        self.client = APIClient()

    def test_setup_false_when_no_timeslots(self):
        response = self.client.get(
            f'/api/reservations/branches/{self.branch.id}/reservation-setup/',
        )
        self.assertEqual(response.status_code, 200)
        data = response.data['data']
        self.assertFalse(data['online_reservations_configured'])
        self.assertIn('opening hours', (data.get('message') or '').lower())

    def test_setup_true_when_operating_hours_exist_without_timeslots(self):
        self.branch.operating_hours = {
            'monday': {'open': '10:00', 'close': '22:00', 'is_open': True},
        }
        self.branch.save(update_fields=['operating_hours'])
        response = self.client.get(
            f'/api/reservations/branches/{self.branch.id}/reservation-setup/',
        )
        self.assertEqual(response.status_code, 200)
        data = response.data['data']
        self.assertTrue(data['online_reservations_configured'])
        self.assertIsNone(data.get('message'))

    def test_setup_true_when_branch_has_timeslots(self):
        TimeSlot.objects.create(
            branch=self.branch,
            day_of_week=0,
            start_time=datetime.time(19, 0),
            end_time=datetime.time(22, 0),
        )
        response = self.client.get(
            f'/api/reservations/branches/{self.branch.id}/reservation-setup/',
        )
        self.assertEqual(response.status_code, 200)
        data = response.data['data']
        self.assertTrue(data['online_reservations_configured'])
        self.assertIsNone(data.get('message'))


class PublicBranchTimeSlotMessageTests(TestCase):
    def setUp(self):
        self.owner = User.objects.create_user(
            username='msg_owner',
            email='msg_owner@test.com',
            password='pass12345',
            full_name='Message Owner',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.restaurant = Restaurant.objects.create(
            owner=self.owner,
            name='Message Bistro',
            slug='message-bistro',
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
        self.client = APIClient()

    def test_message_for_day_without_timeslot_rows(self):
        TimeSlot.objects.create(
            branch=self.branch,
            day_of_week=1,
            start_time=datetime.time(19, 0),
            end_time=datetime.time(21, 0),
            slot_duration_minutes=60,
            max_capacity=10,
        )
        response = self.client.get(
            f'/api/reservations/branches/{self.branch.id}/time-slots/',
            {'date': '2026-07-27'},
        )
        self.assertEqual(response.status_code, 200)
        slot_rows, meta = _public_time_slots(response)
        self.assertEqual(slot_rows, [])
        self.assertTrue(meta.get('online_reservations_configured'))
        self.assertEqual(meta.get('message'), 'No reservation times available on this date — try another day.')

    def test_message_for_today_when_all_slots_filtered_by_lead_buffer(self):
        from zoneinfo import ZoneInfo
        from unittest.mock import patch

        ist = ZoneInfo('Asia/Kolkata')
        frozen = datetime.datetime(2026, 7, 27, 12, 35, tzinfo=ist)
        TimeSlot.objects.create(
            branch=self.branch,
            day_of_week=0,
            start_time=datetime.time(12, 0),
            end_time=datetime.time(13, 0),
            slot_duration_minutes=60,
            max_capacity=20,
        )
        TimeSlot.objects.create(
            branch=self.branch,
            day_of_week=0,
            start_time=datetime.time(13, 0),
            end_time=datetime.time(14, 0),
            slot_duration_minutes=60,
            max_capacity=20,
        )
        with patch('rb.reservation_services.reservation_local_now', return_value=frozen):
            response = self.client.get(
                f'/api/reservations/branches/{self.branch.id}/time-slots/',
                {'date': '2026-07-27'},
            )
        self.assertEqual(response.status_code, 200)
        slot_rows, meta = _public_time_slots(response)
        self.assertEqual(slot_rows, [])
        self.assertTrue(meta.get('online_reservations_configured'))
        self.assertEqual(meta.get('message'), 'No reservation times remain for today.')


class ReservationTableSyncDateTests(TestCase):
    """Confirmed → RESERVED only locks tables on the reservation calendar day."""

    def setUp(self):
        owner = User.objects.create_user(
            username='sync-owner',
            email='sync-owner@test.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        restaurant = Restaurant.objects.create(
            owner=owner,
            name='Sync Bistro',
            slug='sync-bistro',
            approval_status='approved',
            is_active=True,
        )
        self.branch = Branch.objects.create(
            restaurant=restaurant,
            name='Main',
            city='Mumbai',
            is_active=True,
            is_primary=True,
        )
        self.table = Table.objects.create(
            branch=self.branch,
            table_number='S1',
            capacity=4,
            status=Table.Status.AVAILABLE,
        )

    def _make_reservation(self, reservation_date):
        return Reservation.objects.create(
            branch=self.branch,
            table=self.table,
            guest_name='Sync Guest',
            guest_phone='9999999999',
            party_size=2,
            reservation_date=reservation_date,
            reservation_time=datetime.time(19, 0),
            reservation_number=f'RB-SYNC-{reservation_date.isoformat()}',
            confirmation_code='SYNC01',
            status=Reservation.Status.PENDING,
        )

    def test_future_reservation_confirm_does_not_lock_table(self):
        from rb.reservation_services import reservation_local_now
        from rb.reservation_table_sync import sync_tables_for_reservation_status

        tomorrow = reservation_local_now().date() + datetime.timedelta(days=1)
        reservation = self._make_reservation(tomorrow)
        self.assertEqual(self.table.status, Table.Status.AVAILABLE)

        sync_tables_for_reservation_status(reservation, Reservation.Status.CONFIRMED)
        self.table.refresh_from_db()
        self.assertEqual(self.table.status, Table.Status.AVAILABLE)

    def test_today_reservation_confirm_locks_table(self):
        from rb.reservation_services import reservation_local_now
        from rb.reservation_table_sync import sync_tables_for_reservation_status

        today = reservation_local_now().date()
        reservation = self._make_reservation(today)
        self.assertEqual(self.table.status, Table.Status.AVAILABLE)

        sync_tables_for_reservation_status(reservation, Reservation.Status.CONFIRMED)
        self.table.refresh_from_db()
        self.assertEqual(self.table.status, Table.Status.RESERVED)

