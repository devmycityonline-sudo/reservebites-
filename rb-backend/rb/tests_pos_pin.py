"""POS staff PIN security: set / verify / lockout / revoke / audit."""

from django.contrib.auth.hashers import check_password
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from rb.models import Branch, Restaurant, RestaurantStaff, StaffPosPin, StaffPosPinAuditLog, User
from rb.pos_pin_constants import POS_PIN_LOCKOUT_MINUTES, POS_PIN_MAX_FAILED_ATTEMPTS
from rb.pos_pin_services import set_staff_pos_pin, verify_pos_pin


class PosPinSecurityTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.owner = User.objects.create_user(
            username='pos-pin-owner',
            email='pos-pin-owner@test.com',
            password='pass12345',
            role='restaurant_owner',
            full_name='Owner',
        )
        self.restaurant = Restaurant.objects.create(
            owner=self.owner,
            name='PIN Cafe',
            slug='pin-cafe',
            is_active=True,
            approval_status='approved',
            city='Mumbai',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='pin-main',
            city='Mumbai',
            is_active=True,
            is_primary=True,
        )
        self.staff_user = User.objects.create_user(
            username='pos-pin-staff',
            email='pos-pin-staff@test.com',
            password='pass12345',
            role='restaurant_staff',
            full_name='Cashier',
        )
        self.staff = RestaurantStaff.objects.create(
            user=self.staff_user,
            restaurant=self.restaurant,
            branch=self.branch,
            role=RestaurantStaff.StaffRole.STAFF,
            permissions={**RestaurantStaff.DEFAULT_PERMISSIONS, 'pos': True},
            is_active=True,
            created_by=self.owner,
        )
        self.waiter = User.objects.create_user(
            username='pos-pin-waiter',
            email='pos-pin-waiter@test.com',
            password='pass12345',
            role='restaurant_staff',
            full_name='Waiter',
        )
        self.waiter_profile = RestaurantStaff.objects.create(
            user=self.waiter,
            restaurant=self.restaurant,
            branch=self.branch,
            permissions={**RestaurantStaff.DEFAULT_PERMISSIONS, 'pos': False},
            is_active=True,
            created_by=self.owner,
        )
        self.session_id = 'test-pos-session-1'

    def test_owner_sets_pin_write_only_and_staff_cannot(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            f'/api/restaurants/my/{self.restaurant.id}/staff/{self.staff.id}/pos-pin/',
            {'pin': '1234', 'branch_id': self.branch.id},
            format='json',
        )
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data['data']['has_pos_pin'])
        self.assertNotIn('pin', response.data['data'])
        self.assertNotIn('pin_hash', response.data['data'])

        pin_row = StaffPosPin.objects.get(staff_user=self.staff_user, branch=self.branch)
        self.assertTrue(check_password('1234', pin_row.pin_hash))
        self.assertTrue(
            StaffPosPinAuditLog.objects.filter(
                action=StaffPosPinAuditLog.Action.SET,
                staff_user=self.staff_user,
            ).exists()
        )

        self.client.force_authenticate(user=self.waiter)
        forbidden = self.client.post(
            f'/api/restaurants/my/{self.restaurant.id}/staff/{self.staff.id}/pos-pin/',
            {'pin': '9999', 'branch_id': self.branch.id},
            format='json',
        )
        self.assertEqual(forbidden.status_code, 403)

    def test_fixed_4_digit_pin_set_and_verify(self):
        """Exactly 4 digits assign and unlock."""
        pin = '2468'
        set_staff_pos_pin(
            staff_profile=self.staff,
            branch=self.branch,
            raw_pin=pin,
            actor=self.owner,
            is_reset=True,
        )
        row = StaffPosPin.objects.get(staff_user=self.staff_user, branch=self.branch)
        self.assertTrue(check_password(pin, row.pin_hash))

        ok = verify_pos_pin(
            staff_user=self.staff_user,
            branch=self.branch,
            pin=pin,
            session_id='sess-2468',
        )
        self.assertTrue(ok.ok, ok.message)

    def test_rejects_pin_not_exactly_4_digits_on_assign(self):
        self.client.force_authenticate(user=self.owner)
        for bad in ('123', '12345', '123456', '1234567'):
            response = self.client.post(
                f'/api/restaurants/my/{self.restaurant.id}/staff/{self.staff.id}/pos-pin/',
                {'pin': bad, 'branch_id': self.branch.id},
                format='json',
            )
            self.assertEqual(response.status_code, 400, bad)
            self.assertIn('exactly 4', (response.data.get('error') or response.data.get('message') or '').lower())

    def test_verify_success_and_failure_remaining_attempts(self):
        set_staff_pos_pin(
            staff_profile=self.staff,
            branch=self.branch,
            raw_pin='4321',
            actor=self.owner,
        )
        self.client.force_authenticate(user=self.staff_user)

        bad = self.client.post(
            '/api/pos/pin/verify/',
            {'branch_id': self.branch.id, 'session_id': self.session_id, 'pin': '0000'},
            format='json',
        )
        self.assertEqual(bad.status_code, 400)
        self.assertEqual(bad.data['data']['remaining_attempts'], POS_PIN_MAX_FAILED_ATTEMPTS - 1)

        good = self.client.post(
            '/api/pos/pin/verify/',
            {'branch_id': self.branch.id, 'session_id': self.session_id, 'pin': '4321'},
            format='json',
        )
        self.assertEqual(good.status_code, 200)
        self.assertTrue(good.data['data']['unlocked'])

        status = self.client.get(
            '/api/pos/pin/status/',
            {'branch_id': self.branch.id, 'session_id': self.session_id},
        )
        self.assertEqual(status.status_code, 200)
        self.assertTrue(status.data['data']['unlocked'])

    def test_lockout_after_max_failures(self):
        set_staff_pos_pin(
            staff_profile=self.staff,
            branch=self.branch,
            raw_pin='5555',
            actor=self.owner,
        )
        self.client.force_authenticate(user=self.staff_user)
        for _ in range(POS_PIN_MAX_FAILED_ATTEMPTS):
            self.client.post(
                '/api/pos/pin/verify/',
                {'branch_id': self.branch.id, 'session_id': self.session_id, 'pin': '1111'},
                format='json',
            )

        locked = self.client.post(
            '/api/pos/pin/verify/',
            {'branch_id': self.branch.id, 'session_id': self.session_id, 'pin': '5555'},
            format='json',
        )
        self.assertEqual(locked.status_code, 400)
        self.assertIsNotNone(locked.data['data'].get('locked_until'))
        self.assertTrue(
            StaffPosPinAuditLog.objects.filter(action=StaffPosPinAuditLog.Action.LOCKOUT).exists()
        )

        # Shared verify_pos_pin refuses without checking during lockout window.
        pin_row = StaffPosPin.objects.get(staff_user=self.staff_user, branch=self.branch)
        self.assertIsNotNone(pin_row.locked_until)
        self.assertGreater(pin_row.locked_until, timezone.now())
        result = verify_pos_pin(
            staff_user=self.staff_user,
            branch=self.branch,
            pin='5555',
            session_id=self.session_id,
            for_logout=False,
        )
        self.assertFalse(result.ok)
        self.assertIn('locked', result.message.lower())

    def test_revoke_pin_and_logout_confirm(self):
        set_staff_pos_pin(
            staff_profile=self.staff,
            branch=self.branch,
            raw_pin='7777',
            actor=self.owner,
        )
        self.client.force_authenticate(user=self.owner)
        revoked = self.client.delete(
            f'/api/restaurants/my/{self.restaurant.id}/staff/{self.staff.id}/pos-pin/',
            {'branch_id': self.branch.id},
            format='json',
        )
        self.assertEqual(revoked.status_code, 200)
        self.assertFalse(StaffPosPin.objects.filter(staff_user=self.staff_user, branch=self.branch).exists())
        self.assertTrue(
            StaffPosPinAuditLog.objects.filter(action=StaffPosPinAuditLog.Action.REVOKE).exists()
        )

        set_staff_pos_pin(
            staff_profile=self.staff,
            branch=self.branch,
            raw_pin='8888',
            actor=self.owner,
        )
        self.client.force_authenticate(user=self.staff_user)
        self.client.post(
            '/api/pos/pin/verify/',
            {'branch_id': self.branch.id, 'session_id': self.session_id, 'pin': '8888'},
            format='json',
        )
        logout = self.client.post(
            '/api/pos/logout-confirm/',
            {'branch_id': self.branch.id, 'session_id': self.session_id, 'pin': '8888'},
            format='json',
        )
        self.assertEqual(logout.status_code, 200)
        self.assertTrue(logout.data['data']['confirmed'])
        self.assertTrue(
            StaffPosPinAuditLog.objects.filter(
                action=StaffPosPinAuditLog.Action.LOGOUT_CONFIRMED
            ).exists()
        )

    def test_unauthenticated_verify_rejected(self):
        set_staff_pos_pin(
            staff_profile=self.staff,
            branch=self.branch,
            raw_pin='1212',
            actor=self.owner,
        )
        self.client.force_authenticate(user=None)
        response = self.client.post(
            '/api/pos/pin/verify/',
            {'branch_id': self.branch.id, 'session_id': self.session_id, 'pin': '1212'},
            format='json',
        )
        self.assertIn(response.status_code, (401, 403))

    def test_idle_lock_clears_unlock(self):
        set_staff_pos_pin(
            staff_profile=self.staff,
            branch=self.branch,
            raw_pin='3434',
            actor=self.owner,
        )
        self.client.force_authenticate(user=self.staff_user)
        ok = self.client.post(
            '/api/pos/pin/verify/',
            {'branch_id': self.branch.id, 'session_id': self.session_id, 'pin': '3434'},
            format='json',
        )
        self.assertEqual(ok.status_code, 200)
        status_before = self.client.get(
            '/api/pos/pin/status/',
            {'branch_id': self.branch.id, 'session_id': self.session_id},
        )
        self.assertTrue(status_before.data['data']['unlocked'])

        locked = self.client.post(
            '/api/pos/pin/lock/',
            {'session_id': self.session_id},
            format='json',
        )
        self.assertEqual(locked.status_code, 200)
        status_after = self.client.get(
            '/api/pos/pin/status/',
            {'branch_id': self.branch.id, 'session_id': self.session_id},
        )
        self.assertFalse(status_after.data['data']['unlocked'])
        self.assertEqual(status_after.data['data']['idle_relock_seconds'], 15 * 60)
