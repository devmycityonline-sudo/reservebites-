from decimal import Decimal
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase, TransactionTestCase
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
        pos_addon = AddonModule.objects.filter(code='pos', is_active=True).first()
        if pos_addon is None:
            pos_addon = AddonModule.objects.create(
                code='pos',
                name='POS',
                is_active=True,
                price_monthly=Decimal('0'),
            )
        BranchAddonSubscription.objects.update_or_create(
            branch=self.branch,
            addon=pos_addon,
            defaults={'quantity': 2, 'is_active': True},
        )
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
        kiosk_addon = AddonModule.objects.filter(code='kiosk', is_active=True).first()
        if kiosk_addon is None:
            kiosk_addon = AddonModule.objects.create(
                code='kiosk',
                name='Kiosk',
                is_active=True,
                price_monthly=Decimal('0'),
            )
        BranchAddonSubscription.objects.update_or_create(
            branch=self.branch,
            addon=kiosk_addon,
            defaults={'quantity': 2, 'is_active': True},
        )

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

    def test_stale_active_kiosks_are_pruned_from_usage_and_capacity(self):
        from datetime import timedelta

        from django.utils import timezone

        from rb.models import Kiosk
        from rb.saas_device_entitlements import (
            KIOSK_STALE_SECONDS,
            build_branch_device_usage,
            check_can_add_active_kiosk,
            prune_stale_active_kiosks,
        )

        now = timezone.now()
        stale = Kiosk.objects.create(
            branch=self.branch,
            name='Stale Kiosk',
            status=Kiosk.Status.ACTIVE,
            qr_secret='stale-secret',
            pin='333333',
            last_sync=now - timedelta(seconds=KIOSK_STALE_SECONDS + 60),
        )
        never_synced = Kiosk.objects.create(
            branch=self.branch,
            name='Never Synced',
            status=Kiosk.Status.ACTIVE,
            qr_secret='never-secret',
            pin='444444',
        )
        Kiosk.objects.filter(pk=never_synced.pk).update(
            created_at=now - timedelta(seconds=KIOSK_STALE_SECONDS + 120),
        )
        live = Kiosk.objects.create(
            branch=self.branch,
            name='Live Kiosk',
            status=Kiosk.Status.ACTIVE,
            qr_secret='live-secret',
            pin='555555',
            last_sync=now - timedelta(minutes=1),
        )

        pruned = prune_stale_active_kiosks(self.branch)
        self.assertEqual(pruned, 2)
        stale.refresh_from_db()
        never_synced.refresh_from_db()
        live.refresh_from_db()
        self.assertEqual(stale.status, Kiosk.Status.INACTIVE)
        self.assertEqual(never_synced.status, Kiosk.Status.INACTIVE)
        self.assertEqual(live.status, Kiosk.Status.ACTIVE)

        usage = build_branch_device_usage(self.branch)
        self.assertEqual(usage['kiosk']['in_use'], 1)
        self.assertEqual(usage['kiosk']['capacity'], 2)
        self.assertFalse(usage['kiosk']['over_capacity'])

        # One live active against capacity 2 → can still add another.
        ok, _ = check_can_add_active_kiosk(self.branch)
        self.assertTrue(ok)

    def test_owner_can_deactivate_kiosk_from_device_usage_release(self):
        from django.utils import timezone

        from rb.models import Kiosk

        kiosk = Kiosk.objects.create(
            branch=self.branch,
            name='Owner Deactivate',
            status=Kiosk.Status.ACTIVE,
            qr_secret='owner-deact',
            pin='666666',
            last_sync=timezone.now(),
        )
        client = APIClient()
        token = RefreshToken.for_user(self.owner)
        client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')
        response = client.post(
            f'/api/restaurants/my/{self.restaurant.id}/device-usage/release/',
            {
                'branch_id': self.branch.id,
                'device_code': 'kiosk',
                'session_id': str(kiosk.id),
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        kiosk.refresh_from_db()
        self.assertEqual(kiosk.status, Kiosk.Status.INACTIVE)


class PosKdsDowngradeFloorTests(TestCase):
    """POS/KDS addon downgrades must block below genuinely active session count."""

    def setUp(self):
        cache.clear()
        PlatformSettings.get_solo()
        self.owner = UserModel.objects.create_user(
            username='downgrade-owner',
            email='downgrade@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.restaurant = Restaurant.objects.create(
            name='Downgrade Rest',
            slug='downgrade-rest',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='downgrade-branch',
            name='Main',
            city='Pune',
            is_active=True,
        )
        provision_new_branch(self.branch, log_adjustments=False, pos_qty=3, kds_qty=3)
        for code, qty in (('pos', 3), ('kds', 3)):
            addon = AddonModule.objects.filter(code=code, is_active=True).first()
            if addon is None:
                addon = AddonModule.objects.create(
                    code=code,
                    name=code.upper(),
                    is_active=True,
                    price_monthly=Decimal('0'),
                )
            BranchAddonSubscription.objects.update_or_create(
                branch=self.branch,
                addon=addon,
                defaults={'quantity': qty, 'is_active': True},
            )

    def tearDown(self):
        cache.clear()

    def _ensure_addon(self, code: str, quantity: int):
        addon = AddonModule.objects.get(code=code, is_active=True)
        BranchAddonSubscription.objects.update_or_create(
            branch=self.branch,
            addon=addon,
            defaults={'quantity': quantity, 'is_active': True},
        )
        return addon

    def test_downgrade_blocked_when_active_pos_sessions_exceed_new_quantity(self):
        from rb.saas_device_entitlements import (
            DeviceQuantityTooLowError,
            device_quantity_floor_error,
            get_minimum_device_quantity,
            sync_branch_device_addon_quantities,
        )

        meta = session_metadata_for_user(self.owner, role='staff')
        for index in range(2):
            ok, err = try_acquire_device_session(
                self.branch.id, 'pos', f'pos-{index}', 3, metadata=meta
            )
            self.assertTrue(ok, err)

        minimum = get_minimum_device_quantity(self.branch, 'pos')
        self.assertEqual(minimum, 2)

        with self.assertRaises(DeviceQuantityTooLowError) as ctx:
            sync_branch_device_addon_quantities(self.branch, pos_qty=1)
        self.assertIn('Cannot reduce POS seats to 1', ctx.exception.message)
        self.assertIn('2 are currently in active use', ctx.exception.message)
        self.assertEqual(
            ctx.exception.message,
            device_quantity_floor_error('pos', 2, 1),
        )

        # At-or-above active count still succeeds.
        sync_branch_device_addon_quantities(self.branch, pos_qty=2)
        row = BranchAddonSubscription.objects.get(
            branch=self.branch,
            addon=AddonModule.objects.get(code='pos'),
        )
        self.assertEqual(row.quantity, 2)

    def test_downgrade_blocked_when_active_kds_sessions_exceed_new_quantity(self):
        from rb.saas_device_entitlements import (
            DeviceQuantityTooLowError,
            get_minimum_device_quantity,
            sync_branch_device_addon_quantities,
        )

        meta = session_metadata_for_user(self.owner, role='kitchen')
        for index in range(2):
            ok, err = try_acquire_device_session(
                self.branch.id, 'kds', f'kds-{index}', 3, metadata=meta
            )
            self.assertTrue(ok, err)

        self.assertEqual(get_minimum_device_quantity(self.branch, 'kds'), 2)
        with self.assertRaises(DeviceQuantityTooLowError) as ctx:
            sync_branch_device_addon_quantities(self.branch, kds_qty=1)
        self.assertIn('Cannot reduce KDS seats to 1', ctx.exception.message)
        self.assertIn('2 are currently in active use', ctx.exception.message)

    def test_stale_pos_session_pruned_before_downgrade_floor(self):
        import time

        from rb.saas_device_entitlements import (
            get_minimum_device_quantity,
            sync_branch_device_addon_quantities,
        )

        meta = session_metadata_for_user(self.owner, role='staff')
        ok, err = try_acquire_device_session(self.branch.id, 'pos', 'stale-pos', 3, metadata=meta)
        self.assertTrue(ok, err)
        ok, err = try_acquire_device_session(self.branch.id, 'pos', 'live-pos', 3, metadata=meta)
        self.assertTrue(ok, err)

        key = _session_cache_key(self.branch.id, 'pos')
        sessions = cache.get(key)
        sessions['stale-pos']['last_seen'] = time.time() - SESSION_STALE_SECONDS - 30
        sessions['stale-pos']['expires_at'] = time.time() + (SESSION_TTL_SECONDS / 2)
        cache.set(key, sessions, SESSION_TTL_SECONDS)

        # Floor prunes stale first → only 1 live session remains.
        self.assertEqual(get_minimum_device_quantity(self.branch, 'pos'), 1)
        sync_branch_device_addon_quantities(self.branch, pos_qty=1)
        row = BranchAddonSubscription.objects.get(
            branch=self.branch,
            addon=AddonModule.objects.get(code='pos'),
        )
        self.assertEqual(row.quantity, 1)

    def test_owner_branch_addons_api_blocks_pos_downgrade(self):
        from rb.saas_billing_services import create_trial_subscription

        meta = session_metadata_for_user(self.owner, role='staff')
        for index in range(2):
            try_acquire_device_session(self.branch.id, 'pos', f'api-{index}', 3, metadata=meta)

        addon = self._ensure_addon('pos', 3)
        create_trial_subscription(self.restaurant)

        client = APIClient()
        token = RefreshToken.for_user(self.owner)
        client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')

        response = client.put(
            f'/api/restaurants/my/{self.restaurant.id}/saas/branch-addons/',
            {
                'branch_id': self.branch.id,
                'addon_id': addon.id,
                'quantity': 1,
                'confirm_proration': True,
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST, response.data)
        self.assertIn('Cannot reduce POS seats to 1', str(response.data))
        self.assertIn('2 are currently in active use', str(response.data))


class ConcurrentDeviceAcquireTests(TransactionTestCase):
    """Last remaining slot must not be double-booked under concurrent acquires."""

    def setUp(self):
        cache.clear()
        PlatformSettings.get_solo()
        self.owner = UserModel.objects.create_user(
            username='race-owner',
            email='race@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.restaurant = Restaurant.objects.create(
            name='Race Rest',
            slug='race-rest',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='race-branch',
            name='Main',
            city='Pune',
            is_active=True,
        )
        provision_new_branch(self.branch, log_adjustments=False, pos_qty=1, kds_qty=1)

    def tearDown(self):
        cache.clear()

    def _concurrent_last_slot(self, device_code: str):
        from concurrent.futures import ThreadPoolExecutor, as_completed

        from django.db import close_old_connections

        meta = session_metadata_for_user(self.owner, role='staff')
        allowed = 1
        attempt_count = 20
        branch_id = self.branch.id

        def attempt(index: int):
            close_old_connections()
            try:
                return try_acquire_device_session(
                    branch_id,
                    device_code,
                    f'{device_code}-race-{index}',
                    allowed,
                    metadata={**meta, 'display_name': f'Racer {index}'},
                )
            finally:
                close_old_connections()

        results = []
        with ThreadPoolExecutor(max_workers=attempt_count) as pool:
            futures = [pool.submit(attempt, i) for i in range(attempt_count)]
            for fut in as_completed(futures):
                results.append(fut.result())

        successes = [ok for ok, _ in results if ok]
        failures = [(ok, err) for ok, err in results if not ok]
        self.assertEqual(
            len(successes),
            1,
            f'Expected exactly 1 success for {device_code}, got {len(successes)}; '
            f'failures={len(failures)}; count={active_device_session_count(branch_id, device_code)}',
        )
        self.assertEqual(len(failures), attempt_count - 1)
        for _, err in failures:
            self.assertIsNotNone(err)
            self.assertIn('1/1', err or '')
        self.assertEqual(active_device_session_count(branch_id, device_code), 1)

    def test_concurrent_pos_acquire_only_one_gets_last_slot(self):
        self._concurrent_last_slot('pos')

    def test_concurrent_kds_acquire_only_one_gets_last_slot(self):
        self._concurrent_last_slot('kds')

    def test_single_acquire_release_still_works_after_locking(self):
        meta = session_metadata_for_user(self.owner, role='staff')
        ok, err = try_acquire_device_session(self.branch.id, 'pos', 'solo', 1, metadata=meta)
        self.assertTrue(ok, err)
        self.assertEqual(active_device_session_count(self.branch.id, 'pos'), 1)
        release_device_session(self.branch.id, 'pos', 'solo')
        self.assertEqual(active_device_session_count(self.branch.id, 'pos'), 0)
        ok, err = try_acquire_device_session(self.branch.id, 'pos', 'solo-2', 1, metadata=meta)
        self.assertTrue(ok, err)
        self.assertEqual(active_device_session_count(self.branch.id, 'pos'), 1)
