"""Overnight walk-in expire + recent history window."""

from datetime import timedelta

from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from rb.models import Branch, Restaurant, Table, User, WalkInQueue
from rb.walkin_services import (
    WALKIN_HISTORY_LOOKBACK_DAYS,
    expire_stale_walkin_entries,
    walkin_day_start,
    walkin_history_cutoff,
)

UserModel = get_user_model()


class WalkInExpireAndHistoryTests(APITestCase):
    def setUp(self):
        self.owner = UserModel.objects.create_user(
            username='walkin-expire-owner',
            email='walkin-expire-owner@test.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.restaurant = Restaurant.objects.create(
            owner=self.owner,
            name='Expire Cafe',
            slug='expire-cafe',
            is_active=True,
            approval_status=Restaurant.ApprovalStatus.APPROVED,
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='expire-main',
            is_active=True,
            is_primary=True,
        )
        self.table = Table.objects.create(
            branch=self.branch,
            table_number='T1',
            capacity=4,
            status=Table.Status.AVAILABLE,
        )
        token = RefreshToken.for_user(self.owner)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')
        self.queue_url = (
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/walkin/'
        )

    def _create_entry(self, *, status_value, guest_name, joined_at, assigned_table=None):
        entry = WalkInQueue.objects.create(
            branch=self.branch,
            guest_name=guest_name,
            guest_phone='9876543210',
            party_size=2,
            status=status_value,
            assigned_table=assigned_table,
        )
        WalkInQueue.objects.filter(pk=entry.pk).update(joined_at=joined_at)
        entry.refresh_from_db()
        return entry

    def test_expire_waiting_becomes_cancelled(self):
        yesterday = walkin_day_start() - timedelta(hours=2)
        entry = self._create_entry(
            status_value=WalkInQueue.Status.WAITING,
            guest_name='Old Waiting',
            joined_at=yesterday,
        )
        count = expire_stale_walkin_entries(branch=self.branch)
        self.assertEqual(count, 1)
        entry.refresh_from_db()
        self.assertEqual(entry.status, WalkInQueue.Status.CANCELLED)
        self.assertIn('Auto-expired overnight', entry.notes)

    def test_expire_called_becomes_no_show_and_releases_table(self):
        yesterday = walkin_day_start() - timedelta(hours=2)
        self.table.status = Table.Status.RESERVED
        self.table.save(update_fields=['status'])
        entry = self._create_entry(
            status_value=WalkInQueue.Status.CALLED,
            guest_name='Old Called',
            joined_at=yesterday,
            assigned_table=self.table,
        )
        count = expire_stale_walkin_entries(branch=self.branch)
        self.assertEqual(count, 1)
        entry.refresh_from_db()
        self.table.refresh_from_db()
        self.assertEqual(entry.status, WalkInQueue.Status.NO_SHOW)
        self.assertIsNone(entry.assigned_table_id)
        self.assertEqual(self.table.status, Table.Status.AVAILABLE)
        self.assertIn('Auto no-show overnight', entry.notes)

    def test_today_waiting_not_expired(self):
        today = walkin_day_start() + timedelta(hours=1)
        entry = self._create_entry(
            status_value=WalkInQueue.Status.WAITING,
            guest_name='Today Guest',
            joined_at=today,
        )
        count = expire_stale_walkin_entries(branch=self.branch)
        self.assertEqual(count, 0)
        entry.refresh_from_db()
        self.assertEqual(entry.status, WalkInQueue.Status.WAITING)

    def test_dry_run_does_not_mutate(self):
        yesterday = walkin_day_start() - timedelta(hours=2)
        entry = self._create_entry(
            status_value=WalkInQueue.Status.WAITING,
            guest_name='Dry Run',
            joined_at=yesterday,
        )
        count = expire_stale_walkin_entries(branch=self.branch, dry_run=True)
        self.assertEqual(count, 1)
        entry.refresh_from_db()
        self.assertEqual(entry.status, WalkInQueue.Status.WAITING)

    def test_branch_list_expires_stale_active(self):
        yesterday = walkin_day_start() - timedelta(hours=3)
        today = walkin_day_start() + timedelta(hours=2)
        stale = self._create_entry(
            status_value=WalkInQueue.Status.WAITING,
            guest_name='Yesterday',
            joined_at=yesterday,
        )
        fresh = self._create_entry(
            status_value=WalkInQueue.Status.WAITING,
            guest_name='Today',
            joined_at=today,
        )

        response = self.client.get(f'{self.queue_url}?status=waiting')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        names = [row['guest_name'] for row in response.data['data']]
        self.assertIn('Today', names)
        self.assertNotIn('Yesterday', names)

        stale.refresh_from_db()
        fresh.refresh_from_db()
        self.assertEqual(stale.status, WalkInQueue.Status.CANCELLED)
        self.assertEqual(fresh.status, WalkInQueue.Status.WAITING)

    def test_history_limited_to_lookback_window(self):
        inside = walkin_history_cutoff() + timedelta(hours=1)
        outside = walkin_history_cutoff() - timedelta(days=1)
        recent = self._create_entry(
            status_value=WalkInQueue.Status.SEATED,
            guest_name='Recent Seated',
            joined_at=inside,
        )
        old = self._create_entry(
            status_value=WalkInQueue.Status.SEATED,
            guest_name='Old Seated',
            joined_at=outside,
        )
        WalkInQueue.objects.filter(pk=recent.pk).update(status=WalkInQueue.Status.SEATED)
        WalkInQueue.objects.filter(pk=old.pk).update(status=WalkInQueue.Status.SEATED)

        response = self.client.get(f'{self.queue_url}?status=history')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        names = [row['guest_name'] for row in response.data['data']]
        self.assertIn('Recent Seated', names)
        self.assertNotIn('Old Seated', names)
        self.assertEqual(WALKIN_HISTORY_LOOKBACK_DAYS, 7)

    def test_admin_list_expires_stale(self):
        admin = UserModel.objects.create_user(
            username='walkin-expire-admin',
            email='walkin-expire-admin@test.com',
            password='pass12345',
            role=User.Role.SUPER_ADMIN,
        )
        yesterday = walkin_day_start() - timedelta(hours=2)
        stale = self._create_entry(
            status_value=WalkInQueue.Status.WAITING,
            guest_name='Admin Stale',
            joined_at=yesterday,
        )
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f'Bearer {RefreshToken.for_user(admin).access_token}')
        response = client.get('/api/admin/walkin-queues/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        ids = [row['id'] for row in response.data['results']]
        self.assertNotIn(stale.id, ids)
        stale.refresh_from_db()
        self.assertEqual(stale.status, WalkInQueue.Status.CANCELLED)

    def test_join_expires_stale_before_positioning(self):
        yesterday = walkin_day_start() - timedelta(hours=2)
        self._create_entry(
            status_value=WalkInQueue.Status.WAITING,
            guest_name='Leftover',
            joined_at=yesterday,
        )
        response = self.client.post(
            f'/api/walkin/{self.branch.id}/join/',
            {
                'guest_name': 'Fresh Guest',
                'guest_phone': '9876543211',
                'party_size': 2,
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['data']['queue_position'], 1)
        self.assertEqual(
            WalkInQueue.objects.filter(
                branch=self.branch,
                status=WalkInQueue.Status.WAITING,
            ).count(),
            1,
        )
