from decimal import Decimal
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from rb.device_provisioning_services import provision_new_branch
from rb.models import Branch, Restaurant, RestaurantStaff, User
from rb.platform_models import PlatformSettings
from rb.saas_billing_models import AddonModule, BranchAddonSubscription
from rb.saas_device_entitlements import (
    SESSION_STALE_SECONDS,
    SESSION_TTL_SECONDS,
    _session_cache_key,
    active_device_session_count,
    list_device_sessions,
    release_device_session,
    session_metadata_for_user,
    try_acquire_device_session,
)

UserModel = get_user_model()


class PosCapacityEnforcementTests(TestCase):
    def setUp(self):
        cache.clear()
        PlatformSettings.get_solo()
        self.owner = UserModel.objects.create_user(
            username='pos-cap-owner',
            email='pos-cap@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.restaurant = Restaurant.objects.create(
            name='POS Cap Rest',
            slug='pos-cap-rest',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='pos-cap-branch',
            name='Main',
            city='Pune',
            is_active=True,
        )
        provision_new_branch(self.branch, log_adjustments=False, pos_qty=3)

    def tearDown(self):
        cache.clear()

    def test_fourth_login_rejected_first_three_unaffected(self):
        meta = session_metadata_for_user(self.owner, role='staff')
        for index in range(3):
            ok, err = try_acquire_device_session(
                self.branch.id,
                'pos',
                f'session-{index}',
                3,
                metadata={**meta, 'display_name': f'Staff {index}'},
            )
            self.assertTrue(ok, err)
            self.assertIsNone(err)

        self.assertEqual(active_device_session_count(self.branch.id, 'pos'), 3)

        ok, err = try_acquire_device_session(
            self.branch.id,
            'pos',
            'session-fourth',
            3,
            metadata={**meta, 'display_name': 'Staff 4'},
        )
        self.assertFalse(ok)
        self.assertIn('3/3', err or '')
        self.assertEqual(active_device_session_count(self.branch.id, 'pos'), 3)

        sessions = list_device_sessions(self.branch.id, 'pos')
        self.assertEqual(len(sessions), 3)
        self.assertEqual({row['session_id'] for row in sessions}, {'session-0', 'session-1', 'session-2'})

    def test_release_frees_slot_for_new_login(self):
        meta = session_metadata_for_user(self.owner, role='staff')
        for index in range(3):
            try_acquire_device_session(self.branch.id, 'pos', f's-{index}', 3, metadata=meta)

        release_device_session(self.branch.id, 'pos', 's-1')
        self.assertEqual(active_device_session_count(self.branch.id, 'pos'), 2)

        ok, err = try_acquire_device_session(self.branch.id, 'pos', 's-new', 3, metadata=meta)
        self.assertTrue(ok, err)
        self.assertEqual(active_device_session_count(self.branch.id, 'pos'), 3)

    def test_stale_session_freed_on_next_acquire(self):
        """Abandoned sessions (no heartbeat past stale window) free capacity even within hard TTL."""
        import time

        meta = session_metadata_for_user(self.owner, role='staff')
        ok, err = try_acquire_device_session(self.branch.id, 'pos', 's-stale', 1, metadata=meta)
        self.assertTrue(ok, err)
        self.assertEqual(active_device_session_count(self.branch.id, 'pos'), 1)

        key = _session_cache_key(self.branch.id, 'pos')
        sessions = cache.get(key)
        self.assertIn('s-stale', sessions)
        sessions['s-stale']['last_seen'] = time.time() - SESSION_STALE_SECONDS - 30
        # Hard TTL still valid — only inactivity should free the slot.
        sessions['s-stale']['expires_at'] = time.time() + (SESSION_TTL_SECONDS / 2)
        cache.set(key, sessions, SESSION_TTL_SECONDS)

        ok, err = try_acquire_device_session(self.branch.id, 'pos', 's-fresh', 1, metadata=meta)
        self.assertTrue(ok, err)
        self.assertIsNone(err)
        self.assertEqual(active_device_session_count(self.branch.id, 'pos'), 1)
        rows = list_device_sessions(self.branch.id, 'pos')
        self.assertEqual(rows[0]['session_id'], 's-fresh')

    def test_recent_heartbeat_keeps_capacity_enforced(self):
        import time

        meta = session_metadata_for_user(self.owner, role='staff')
        ok, err = try_acquire_device_session(self.branch.id, 'pos', 's-active', 1, metadata=meta)
        self.assertTrue(ok, err)

        key = _session_cache_key(self.branch.id, 'pos')
        sessions = cache.get(key)
        sessions['s-active']['last_seen'] = time.time() - 60  # 1 minute ago
        sessions['s-active']['expires_at'] = time.time() + SESSION_TTL_SECONDS
        cache.set(key, sessions, SESSION_TTL_SECONDS)

        ok, err = try_acquire_device_session(self.branch.id, 'pos', 's-other', 1, metadata=meta)
        self.assertFalse(ok)
        self.assertIn('1/1', err or '')
        self.assertEqual(active_device_session_count(self.branch.id, 'pos'), 1)


class StaffPosLoginCapacityTests(APITestCase):
    def setUp(self):
        cache.clear()
        PlatformSettings.get_solo()
        self.owner = UserModel.objects.create_user(
            username='pos-login-owner',
            email='pos-login@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.restaurant = Restaurant.objects.create(
            name='POS Login Rest',
            slug='pos-login-rest',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='pos-login-branch',
            name='Main',
            city='Pune',
            is_active=True,
        )
        provision_new_branch(self.branch, log_adjustments=False, pos_qty=3)

        self.staff_user = UserModel.objects.create_user(
            username='pos-staff-4',
            email='pos-staff-4@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_STAFF,
            full_name='Fourth Staff',
        )
        RestaurantStaff.objects.create(
            user=self.staff_user,
            restaurant=self.restaurant,
            branch=self.branch,
            is_active=True,
            permissions={'pos': True, 'orders': True},
        )

        for index in range(3):
            key = _session_cache_key(self.branch.id, 'pos')
            sessions = cache.get(key) or {}
            sessions[f'existing-{index}'] = {
                'expires_at': __import__('time').time() + 3600,
                'last_seen': __import__('time').time(),
                'user_id': index,
                'display_name': f'Existing {index}',
                'role': 'staff',
                'login_at': '2026-01-01T00:00:00+00:00',
            }
            cache.set(key, sessions, 3600)
        self.client = APIClient()

    def tearDown(self):
        cache.clear()

    def test_staff_login_allowed_when_pos_at_capacity(self):
        """POS capacity must not block staff login — other modules stay available."""
        response = self.client.post(
            '/api/auth/login/staff/',
            {
                'username': 'pos-staff-4',
                'password': 'pass12345',
                'restaurant_slug': self.restaurant.slug,
                'branch_code': self.branch.branch_code,
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        body = response.data.get('data') or response.data
        self.assertIsNone(body.get('pos_session_id'))
        self.assertTrue(body.get('access'))


class OwnerPosSessionAcquireTests(APITestCase):
    def setUp(self):
        cache.clear()
        PlatformSettings.get_solo()
        self.owner = UserModel.objects.create_user(
            username='owner-pos-acquire',
            email='owner-pos@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.restaurant = Restaurant.objects.create(
            name='Owner POS Rest',
            slug='owner-pos-rest',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='owner-pos-branch',
            name='Main',
            city='Pune',
            is_active=True,
        )
        provision_new_branch(self.branch, log_adjustments=False, pos_qty=2)
        token = RefreshToken.for_user(self.owner)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')

    def tearDown(self):
        cache.clear()

    @patch('rb.device_usage_views.restaurant_saas_live_ops_allowed', return_value=True)
    def test_owner_acquires_pos_session(self, _mock):
        response = self.client.post(
            '/api/pos/session/acquire/',
            {'branch_id': self.branch.id},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['data']['capacity'], 2)
        self.assertEqual(active_device_session_count(self.branch.id, 'pos'), 1)

    @patch('rb.device_usage_views.restaurant_saas_live_ops_allowed', return_value=True)
    def test_owner_acquire_rejected_at_capacity(self, _mock):
        meta = session_metadata_for_user(self.owner, role='owner')
        try_acquire_device_session(self.branch.id, 'pos', 'a', 2, metadata=meta)
        try_acquire_device_session(self.branch.id, 'pos', 'b', 2, metadata=meta)

        response = self.client.post(
            '/api/pos/session/acquire/',
            {'branch_id': self.branch.id},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertIn('2/2', str(response.data))


class KioskCapacityTests(TestCase):
    def setUp(self):
        PlatformSettings.get_solo()
        self.owner = UserModel.objects.create_user(
            username='kiosk-cap-owner',
            email='kiosk-cap@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.restaurant = Restaurant.objects.create(
            name='Kiosk Cap Rest',
            slug='kiosk-cap-rest',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='kiosk-cap-branch',
            name='Main',
            city='Pune',
            is_active=True,
        )
        provision_new_branch(self.branch, log_adjustments=False, kiosk_qty=2)

    def test_downgrade_blocked_when_active_kiosks_exceed_new_quantity(self):
        from rb.models import Kiosk
        from rb.saas_device_entitlements import get_minimum_device_quantity

        Kiosk.objects.create(
            branch=self.branch,
            name='K1',
            status=Kiosk.Status.ACTIVE,
            qr_secret='k1secret',
            pin='111111',
        )
        Kiosk.objects.create(
            branch=self.branch,
            name='K2',
            status=Kiosk.Status.ACTIVE,
            qr_secret='k2secret',
            pin='222222',
        )
        minimum = get_minimum_device_quantity(self.branch, 'kiosk')
        self.assertEqual(minimum, 2)

        pos_addon = AddonModule.objects.filter(code='kiosk', is_active=True).first()
        row = BranchAddonSubscription.objects.get(branch=self.branch, addon=pos_addon)
        self.assertGreaterEqual(row.quantity, 2)
