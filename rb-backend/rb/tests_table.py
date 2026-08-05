from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from rb.models import Branch, Restaurant, Table, User

UserModel = get_user_model()


class TableManagementTests(TestCase):
    def setUp(self):
        self.owner = UserModel.objects.create_user(
            username='owner1',
            email='owner1@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.other_owner = UserModel.objects.create_user(
            username='owner2',
            email='owner2@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.restaurant = Restaurant.objects.create(
            name='Test Restaurant',
            slug='test-restaurant',
            owner=self.owner,
            is_active=True,
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='test-branch',
            name='Main Branch',
            is_active=True,
        )
        self.client = APIClient()
        token = RefreshToken.for_user(self.owner)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')

        self.base_url = (
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/tables/'
        )

    def test_create_table_as_owner_succeeds(self):
        response = self.client.post(
            self.base_url,
            {'table_number': 'T1', 'capacity': 4, 'zone': 'Indoor'},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(response.data['success'])
        self.assertEqual(response.data['data']['table_number'], 'T1')
        self.assertEqual(Table.objects.count(), 1)

    def test_non_owner_gets_403(self):
        other_token = RefreshToken.for_user(self.other_owner)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {other_token.access_token}')
        response = self.client.post(
            self.base_url,
            {'table_number': 'T2', 'capacity': 4},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_duplicate_table_number_returns_400(self):
        Table.objects.create(branch=self.branch, table_number='T1', capacity=4)
        response = self.client.post(
            self.base_url,
            {'table_number': 'T1', 'capacity': 2},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('table_number', response.data.get('errors', {}))

    def test_create_reactivates_soft_deleted_table(self):
        Table.objects.create(
            branch=self.branch,
            table_number='T1',
            capacity=2,
            is_active=False,
        )
        response = self.client.post(
            self.base_url,
            {'table_number': 'T1', 'capacity': 6, 'zone': 'Patio'},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(Table.objects.filter(branch=self.branch).count(), 1)
        table = Table.objects.get(branch=self.branch, table_number='T1')
        self.assertTrue(table.is_active)
        self.assertEqual(table.capacity, 6)
        self.assertEqual(table.zone, 'Patio')

    def test_create_table_rejects_capacity_above_restaurant_max(self):
        self.restaurant.max_seats_per_table = 12
        self.restaurant.save(update_fields=['max_seats_per_table'])
        response = self.client.post(
            self.base_url,
            {'table_number': 'Huge', 'capacity': 2000, 'min_capacity': 1},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        errors = response.data.get('errors') or {}
        self.assertIn('capacity', errors)
        self.assertIn('12', str(errors['capacity']))
        self.assertEqual(Table.objects.count(), 0)

    def test_create_table_at_max_seats_succeeds(self):
        self.restaurant.max_seats_per_table = 12
        self.restaurant.save(update_fields=['max_seats_per_table'])
        response = self.client.post(
            self.base_url,
            {'table_number': 'T12', 'capacity': 12, 'min_capacity': 2},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['data']['capacity'], 12)

    def test_create_table_rejects_zero_and_negative_capacity(self):
        for capacity in (0, -3):
            response = self.client.post(
                self.base_url,
                {'table_number': f'Bad{capacity}', 'capacity': capacity},
                format='json',
            )
            self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST, response.data)

    def test_edit_table_rejects_capacity_above_max(self):
        table = Table.objects.create(
            branch=self.branch,
            table_number='T-edit',
            capacity=4,
            min_capacity=1,
        )
        self.restaurant.max_seats_per_table = 8
        self.restaurant.save(update_fields=['max_seats_per_table'])
        response = self.client.patch(
            f'{self.base_url}{table.id}/',
            {'capacity': 20},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        table.refresh_from_db()
        self.assertEqual(table.capacity, 4)

    def test_lowering_max_seats_does_not_alter_existing_tables(self):
        table = Table.objects.create(
            branch=self.branch,
            table_number='Banquet',
            capacity=20,
            min_capacity=10,
        )
        settings_url = f'/api/restaurants/my/{self.restaurant.id}/settings/'
        response = self.client.patch(
            settings_url,
            {'max_seats_per_table': 12},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['data']['max_seats_per_table'], 12)
        self.assertEqual(response.data['data']['tables_over_max_seats_count'], 1)
        table.refresh_from_db()
        self.assertEqual(table.capacity, 20)
        self.assertEqual(table.min_capacity, 10)

    def test_new_restaurant_default_max_seats_per_table_is_12(self):
        self.assertEqual(self.restaurant.max_seats_per_table, 12)
        settings_url = f'/api/restaurants/my/{self.restaurant.id}/settings/'
        response = self.client.get(settings_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['data']['max_seats_per_table'], 12)

    def test_list_excludes_soft_deleted_tables(self):
        Table.objects.create(branch=self.branch, table_number='T1', capacity=4, is_active=False)
        response = self.client.get(self.base_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['data'], [])

    def test_invalid_status_transition_returns_400(self):
        table = Table.objects.create(
            branch=self.branch,
            table_number='T3',
            capacity=4,
            status=Table.Status.AVAILABLE,
        )
        url = f'{self.base_url}{table.id}/status/'
        response = self.client.patch(
            url,
            {'status': Table.Status.CLEANING, 'version': table.version},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_stale_version_on_status_update_returns_409(self):
        table = Table.objects.create(
            branch=self.branch,
            table_number='T4',
            capacity=4,
            status=Table.Status.AVAILABLE,
        )
        url = f'{self.base_url}{table.id}/status/'
        response = self.client.patch(
            url,
            {'status': Table.Status.RESERVED, 'version': table.version + 1},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)

    def test_capacity_zero_returns_400(self):
        response = self.client.post(
            self.base_url,
            {'table_number': 'T5', 'capacity': 0},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('capacity', response.data.get('errors', {}))

    def test_valid_status_transition_succeeds(self):
        table = Table.objects.create(
            branch=self.branch,
            table_number='T6',
            capacity=4,
            status=Table.Status.AVAILABLE,
        )
        url = f'{self.base_url}{table.id}/status/'
        response = self.client.patch(
            url,
            {'status': Table.Status.RESERVED, 'version': table.version},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        table.refresh_from_db()
        self.assertEqual(table.status, Table.Status.RESERVED)
        self.assertEqual(table.version, 1)

    def test_owner_merge_sets_status_available_not_occupied(self):
        """Manual Table Management merge only links tables; stay available until booked."""
        from rb.models import Floor

        floor = Floor.objects.create(branch=self.branch, name='Main', display_order=1)
        t8 = Table.objects.create(
            branch=self.branch,
            floor=floor,
            table_number='T8',
            capacity=10,
            min_capacity=6,
            status=Table.Status.AVAILABLE,
        )
        t9 = Table.objects.create(
            branch=self.branch,
            floor=floor,
            table_number='t9',
            capacity=10,
            min_capacity=7,
            status=Table.Status.AVAILABLE,
        )
        response = self.client.post(
            f'{self.base_url}merge/',
            {'table_ids': [t8.id, t9.id], 'primary_table_id': t8.id},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['success'])
        t8.refresh_from_db()
        t9.refresh_from_db()
        self.assertIsNotNone(t8.merge_group_id)
        self.assertEqual(t8.merge_group_id, t9.merge_group_id)
        self.assertTrue(t8.is_merge_primary)
        self.assertFalse(t9.is_merge_primary)
        self.assertEqual(t8.status, Table.Status.AVAILABLE)
        self.assertEqual(t9.status, Table.Status.AVAILABLE)
        self.assertEqual(response.data['data']['combined_capacity'], 20)


WAITER_PERMISSIONS = {
    'orders': True,
    'menu': False,
    'tables': True,
    'reservations': False,
    'takeaway': False,
    'pos': False,
    'kds': False,
    'inventory': False,
}

MANAGER_PERMISSIONS = {
    'orders': True,
    'menu': True,
    'tables': True,
    'reservations': True,
    'takeaway': True,
    'pos': True,
    'kds': True,
    'inventory': True,
}


class TableFloorAccessControlTests(TestCase):
    def setUp(self):
        self.owner = UserModel.objects.create_user(
            username='floor_owner',
            email='floor_owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.restaurant = Restaurant.objects.create(
            name='Floor Access Restaurant',
            slug='floor-access-restaurant',
            owner=self.owner,
            is_active=True,
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='floor-branch',
            name='Main',
            is_active=True,
        )

        self.waiter_user = UserModel.objects.create_user(
            username='floor_waiter',
            email='floor_waiter@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_STAFF,
            full_name='Floor Waiter',
        )
        self.other_waiter_user = UserModel.objects.create_user(
            username='other_floor_waiter',
            email='other_floor_waiter@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_STAFF,
            full_name='Other Waiter',
        )
        self.manager_user = UserModel.objects.create_user(
            username='floor_manager',
            email='floor_manager@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_STAFF,
            full_name='Floor Manager',
        )

        from rb.models import RestaurantStaff

        self.waiter = RestaurantStaff.objects.create(
            user=self.waiter_user,
            restaurant=self.restaurant,
            branch=self.branch,
            role=RestaurantStaff.StaffRole.STAFF,
            permissions=WAITER_PERMISSIONS,
            is_active=True,
        )
        self.other_waiter = RestaurantStaff.objects.create(
            user=self.other_waiter_user,
            restaurant=self.restaurant,
            branch=self.branch,
            role=RestaurantStaff.StaffRole.STAFF,
            permissions=WAITER_PERMISSIONS,
            is_active=True,
        )
        self.manager = RestaurantStaff.objects.create(
            user=self.manager_user,
            restaurant=self.restaurant,
            branch=self.branch,
            role=RestaurantStaff.StaffRole.STAFF,
            permissions=MANAGER_PERMISSIONS,
            is_active=True,
        )

        self.own_table = Table.objects.create(
            branch=self.branch,
            table_number='W1',
            capacity=4,
            status=Table.Status.OCCUPIED,
            assigned_waiter=self.waiter,
            guest_count=2,
        )
        self.other_table = Table.objects.create(
            branch=self.branch,
            table_number='W2',
            capacity=4,
            status=Table.Status.OCCUPIED,
            assigned_waiter=self.other_waiter,
            guest_count=3,
        )

        self.base_url = (
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/tables/'
        )
        self.waiter_client = APIClient()
        self.waiter_client.credentials(
            HTTP_AUTHORIZATION=f'Bearer {RefreshToken.for_user(self.waiter_user).access_token}'
        )
        self.manager_client = APIClient()
        self.manager_client.credentials(
            HTTP_AUTHORIZATION=f'Bearer {RefreshToken.for_user(self.manager_user).access_token}'
        )
        self.owner_client = APIClient()
        self.owner_client.credentials(
            HTTP_AUTHORIZATION=f'Bearer {RefreshToken.for_user(self.owner).access_token}'
        )

    def test_waiter_can_update_status_on_own_table_without_clearing_assignment(self):
        url = f'{self.base_url}{self.own_table.id}/status/'
        response = self.waiter_client.patch(
            url,
            {'status': Table.Status.AVAILABLE, 'version': self.own_table.version},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.own_table.refresh_from_db()
        self.assertEqual(self.own_table.status, Table.Status.AVAILABLE)
        self.assertEqual(self.own_table.assigned_waiter_id, self.waiter.id)
        self.assertEqual(self.own_table.guest_count, 0)

    def test_waiter_cannot_update_status_on_other_table(self):
        url = f'{self.base_url}{self.other_table.id}/status/'
        response = self.waiter_client.patch(
            url,
            {'status': Table.Status.AVAILABLE, 'version': self.other_table.version},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_waiter_can_update_guest_count_on_own_table_only(self):
        own_url = f'{self.base_url}{self.own_table.id}/guest-count/'
        other_url = f'{self.base_url}{self.other_table.id}/guest-count/'
        ok = self.waiter_client.patch(own_url, {'guest_count': 4}, format='json')
        denied = self.waiter_client.patch(other_url, {'guest_count': 1}, format='json')
        self.assertEqual(ok.status_code, status.HTTP_200_OK)
        self.assertEqual(denied.status_code, status.HTTP_403_FORBIDDEN)
        self.own_table.refresh_from_db()
        self.assertEqual(self.own_table.guest_count, 4)

    def test_waiter_cannot_assign_waiter_merge_or_reposition(self):
        assign = self.waiter_client.patch(
            f'{self.base_url}{self.own_table.id}/assign-waiter/',
            {'waiter_id': self.other_waiter.id},
            format='json',
        )
        merge = self.waiter_client.post(
            f'{self.base_url}merge/',
            {
                'table_ids': [self.own_table.id, self.other_table.id],
                'primary_table_id': self.own_table.id,
            },
            format='json',
        )
        reposition = self.waiter_client.patch(
            f'{self.base_url}{self.own_table.id}/',
            {'position_x': 120, 'position_y': 80},
            format='json',
        )
        self.assertEqual(assign.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(merge.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(reposition.status_code, status.HTTP_403_FORBIDDEN)

    def test_manager_and_owner_retain_full_control(self):
        for client in (self.manager_client, self.owner_client):
            self.other_table.status = Table.Status.OCCUPIED
            self.other_table.version = 0
            self.other_table.assigned_waiter = self.other_waiter
            self.other_table.save(
                update_fields=['status', 'version', 'assigned_waiter', 'updated_at']
            )
            status_resp = client.patch(
                f'{self.base_url}{self.other_table.id}/status/',
                {'status': Table.Status.CLEANING, 'version': self.other_table.version},
                format='json',
            )
            self.assertEqual(status_resp.status_code, status.HTTP_200_OK)
            assign = client.patch(
                f'{self.base_url}{self.other_table.id}/assign-waiter/',
                {'waiter_id': self.waiter.id},
                format='json',
            )
            self.assertEqual(assign.status_code, status.HTTP_200_OK)
            reposition = client.patch(
                f'{self.base_url}{self.other_table.id}/',
                {'position_x': 40, 'position_y': 60},
                format='json',
            )
            self.assertEqual(reposition.status_code, status.HTTP_200_OK)

    def test_empty_permissions_are_waiter_level_not_floor_manager(self):
        from rb.models import RestaurantStaff
        from rb.restaurant_permissions import user_is_floor_manager

        bare_user = UserModel.objects.create_user(
            username='bare_perms_waiter',
            email='bare_perms@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_STAFF,
            full_name='Bare Perms',
        )
        bare_staff = RestaurantStaff.objects.create(
            user=bare_user,
            restaurant=self.restaurant,
            branch=self.branch,
            role=RestaurantStaff.StaffRole.STAFF,
            permissions={},
            is_active=True,
        )
        self.assertFalse(
            user_is_floor_manager(bare_user, self.restaurant.id, self.branch.id)
        )
        # Still gets waiter-safe module defaults (orders + tables).
        self.assertTrue(bare_staff.get_permissions()['tables'])
        self.assertFalse(bare_staff.get_permissions()['kds'])
        self.assertFalse(bare_staff.get_permissions()['reservations'])

        own = Table.objects.create(
            branch=self.branch,
            table_number='BARE1',
            capacity=2,
            status=Table.Status.OCCUPIED,
            assigned_waiter=bare_staff,
            guest_count=1,
        )
        other = Table.objects.create(
            branch=self.branch,
            table_number='BARE2',
            capacity=2,
            status=Table.Status.OCCUPIED,
            assigned_waiter=self.other_waiter,
            guest_count=1,
        )
        client = APIClient()
        client.credentials(
            HTTP_AUTHORIZATION=f'Bearer {RefreshToken.for_user(bare_user).access_token}'
        )
        ok = client.patch(
            f'{self.base_url}{own.id}/status/',
            {'status': Table.Status.AVAILABLE, 'version': own.version},
            format='json',
        )
        denied_other = client.patch(
            f'{self.base_url}{other.id}/status/',
            {'status': Table.Status.AVAILABLE, 'version': other.version},
            format='json',
        )
        denied_assign = client.patch(
            f'{self.base_url}{own.id}/assign-waiter/',
            {'waiter_id': None},
            format='json',
        )
        self.assertEqual(ok.status_code, status.HTTP_200_OK)
        self.assertEqual(denied_other.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(denied_assign.status_code, status.HTTP_403_FORBIDDEN)

    def test_explicit_waiter_and_manager_presets_unchanged(self):
        from rb.restaurant_permissions import user_is_floor_manager

        self.assertFalse(
            user_is_floor_manager(self.waiter_user, self.restaurant.id, self.branch.id)
        )
        self.assertTrue(
            user_is_floor_manager(self.manager_user, self.restaurant.id, self.branch.id)
        )
        self.assertTrue(
            user_is_floor_manager(self.owner, self.restaurant.id, self.branch.id)
        )

    def test_staff_members_list_only_waiter_level(self):
        from rb.models import RestaurantStaff

        kitchen_user = UserModel.objects.create_user(
            username='kitchen_assign',
            email='kitchen_assign@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_STAFF,
            full_name='Kitchen Person',
        )
        RestaurantStaff.objects.create(
            user=kitchen_user,
            restaurant=self.restaurant,
            branch=self.branch,
            role=RestaurantStaff.StaffRole.KITCHEN,
            permissions={'orders': False, 'tables': False, 'kds': True},
            is_active=True,
        )
        response = self.manager_client.get(
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/staff-members/'
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        ids = {row['waiter_id'] for row in response.data['data']}
        self.assertIn(self.waiter.id, ids)
        self.assertIn(self.other_waiter.id, ids)
        self.assertNotIn(self.manager.id, ids)
        self.assertEqual(len(ids), 2)

    def test_assign_rejects_manager_level_staff(self):
        response = self.manager_client.patch(
            f'{self.base_url}{self.own_table.id}/assign-waiter/',
            {'waiter_id': self.manager.id},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.own_table.refresh_from_db()
        self.assertEqual(self.own_table.assigned_waiter_id, self.waiter.id)

    def test_assign_accepts_waiter_level_staff(self):
        response = self.manager_client.patch(
            f'{self.base_url}{self.own_table.id}/assign-waiter/',
            {'waiter_id': self.other_waiter.id},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.own_table.refresh_from_db()
        self.assertEqual(self.own_table.assigned_waiter_id, self.other_waiter.id)

    def _merge_own_and_other_with_mixed_assignments(self):
        """Merge own_table (waiter) + other_table (other_waiter); primary = own."""
        for table in (self.own_table, self.other_table):
            table.status = Table.Status.AVAILABLE
            table.guest_count = 0
            table.merge_group_id = None
            table.is_merge_primary = False
            table.version = 0
            table.save(
                update_fields=[
                    'status',
                    'guest_count',
                    'merge_group_id',
                    'is_merge_primary',
                    'version',
                    'updated_at',
                ]
            )
        merge = self.manager_client.post(
            f'{self.base_url}merge/',
            {
                'table_ids': [self.own_table.id, self.other_table.id],
                'primary_table_id': self.own_table.id,
            },
            format='json',
        )
        self.assertEqual(merge.status_code, status.HTTP_200_OK)
        self.own_table.refresh_from_db()
        self.other_table.refresh_from_db()
        # Keep mixed assignments after merge (merge does not clear assigned_waiter).
        self.own_table.assigned_waiter = self.waiter
        self.own_table.status = Table.Status.OCCUPIED
        self.own_table.guest_count = 4
        self.own_table.save(
            update_fields=['assigned_waiter', 'status', 'guest_count', 'updated_at']
        )
        self.other_table.assigned_waiter = self.other_waiter
        self.other_table.status = Table.Status.OCCUPIED
        self.other_table.save(update_fields=['assigned_waiter', 'status', 'updated_at'])
        self.own_table.refresh_from_db()
        self.other_table.refresh_from_db()
        self.assertIsNotNone(self.own_table.merge_group_id)
        self.assertEqual(self.own_table.merge_group_id, self.other_table.merge_group_id)

    def test_waiter_can_service_other_member_of_merge_group(self):
        """ANY-member: waiter assigned on A can update status on B in the same group."""
        self._merge_own_and_other_with_mixed_assignments()
        response = self.waiter_client.patch(
            f'{self.base_url}{self.other_table.id}/status/',
            {'status': Table.Status.CLEANING, 'version': self.other_table.version},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.own_table.refresh_from_db()
        self.other_table.refresh_from_db()
        self.assertEqual(self.own_table.status, Table.Status.CLEANING)
        self.assertEqual(self.other_table.status, Table.Status.CLEANING)

    def test_outsider_waiter_cannot_service_merge_group(self):
        """Waiter not assigned to any member still cannot manage the group."""
        from rb.models import RestaurantStaff

        outsider_user = UserModel.objects.create_user(
            username='outsider_waiter',
            email='outsider_waiter@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_STAFF,
            full_name='Outsider',
        )
        RestaurantStaff.objects.create(
            user=outsider_user,
            restaurant=self.restaurant,
            branch=self.branch,
            role=RestaurantStaff.StaffRole.STAFF,
            permissions=WAITER_PERMISSIONS,
            is_active=True,
        )
        self._merge_own_and_other_with_mixed_assignments()
        client = APIClient()
        client.credentials(
            HTTP_AUTHORIZATION=f'Bearer {RefreshToken.for_user(outsider_user).access_token}'
        )
        response = client.patch(
            f'{self.base_url}{self.own_table.id}/status/',
            {'status': Table.Status.CLEANING, 'version': self.own_table.version},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_after_split_waiter_permissions_revert_to_own_table(self):
        """After split, ANY-member no longer applies — only the assigned table."""
        self._merge_own_and_other_with_mixed_assignments()
        split = self.manager_client.post(
            f'{self.base_url}{self.own_table.id}/split/',
            {},
            format='json',
        )
        self.assertEqual(split.status_code, status.HTTP_200_OK)
        self.own_table.refresh_from_db()
        self.other_table.refresh_from_db()
        self.assertIsNone(self.own_table.merge_group_id)
        self.assertIsNone(self.other_table.merge_group_id)

        denied = self.waiter_client.patch(
            f'{self.base_url}{self.other_table.id}/status/',
            {'status': Table.Status.AVAILABLE, 'version': self.other_table.version},
            format='json',
        )
        self.assertEqual(denied.status_code, status.HTTP_403_FORBIDDEN)

        ok = self.waiter_client.patch(
            f'{self.base_url}{self.own_table.id}/status/',
            {'status': Table.Status.AVAILABLE, 'version': self.own_table.version},
            format='json',
        )
        self.assertEqual(ok.status_code, status.HTTP_200_OK)

    def test_assigned_to_me_includes_full_merge_group(self):
        """My-tables list expands to every member when assigned to any one."""
        self._merge_own_and_other_with_mixed_assignments()
        response = self.waiter_client.get(f'{self.base_url}?assigned_to_me=true')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        ids = {row['id'] for row in response.data['data']}
        self.assertIn(self.own_table.id, ids)
        self.assertIn(self.other_table.id, ids)
