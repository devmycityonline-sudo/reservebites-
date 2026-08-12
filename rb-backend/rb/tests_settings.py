from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from rb.models import Branch, Restaurant, User

UserModel = get_user_model()


class RestaurantSettingsTests(APITestCase):
    def setUp(self):
        self.owner = UserModel.objects.create_user(
            username='settings-owner',
            email='settings-owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
            full_name='Settings Owner',
        )
        self.other_owner = UserModel.objects.create_user(
            username='other-settings-owner',
            email='other-settings-owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
            full_name='Other Owner',
        )
        self.restaurant = Restaurant.objects.create(
            name='Spice Garden',
            slug='spice-garden',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
            cuisine_types=['North Indian', 'Mughlai'],
            service_types=['delivery', 'dine_in', 'takeaway', 'drive_through'],
            address_line1='Satellite Road, Ahmedabad',
            logo='https://images.unsplash.com/example.jpg',
            operating_hours={
                'monday': {'open': '10:00', 'close': '23:00', 'is_open': True},
                'sunday': {'open': '10:00', 'close': '23:00', 'is_open': True},
            },
        )
        owner_token = RefreshToken.for_user(self.owner)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {owner_token.access_token}')
        self.url = f'/api/restaurants/my/{self.restaurant.id}/settings/'

    def test_owner_can_fetch_settings(self):
        response = self.client.get(self.url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['success'])
        self.assertEqual(response.data['data']['name'], 'Spice Garden')
        self.assertEqual(response.data['data']['cuisine_type'], 'North Indian, Mughlai')
        self.assertEqual(response.data['data']['address'], 'Satellite Road, Ahmedabad')
        self.assertTrue(response.data['data']['service_modes']['delivery'])
        self.assertEqual(response.data['data']['max_seats_per_table'], 12)
        self.assertEqual(response.data['data']['tables_over_max_seats_count'], 0)

    def test_owner_can_update_max_seats_per_table(self):
        response = self.client.patch(self.url, {'max_seats_per_table': 24}, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['data']['max_seats_per_table'], 24)
        self.restaurant.refresh_from_db()
        self.assertEqual(self.restaurant.max_seats_per_table, 24)

    def test_owner_can_patch_partial_settings(self):
        response = self.client.patch(self.url, {'name': 'New Name'}, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['data']['name'], 'New Name')
        self.restaurant.refresh_from_db()
        self.assertEqual(self.restaurant.name, 'New Name')

    def test_unauthenticated_request_returns_401(self):
        anon_client = APIClient()
        response = anon_client.get(self.url)
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_other_owner_cannot_access_settings(self):
        other_token = RefreshToken.for_user(self.other_owner)
        other_client = APIClient()
        other_client.credentials(HTTP_AUTHORIZATION=f'Bearer {other_token.access_token}')
        response = other_client.get(self.url)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_patch_operating_hours_persists(self):
        response = self.client.patch(
            self.url,
            {'operating_hours': {'sunday': {'open': '11:00', 'close': '22:00', 'is_open': False}}},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertFalse(response.data['data']['operating_hours']['sunday']['is_open'])
        self.restaurant.refresh_from_db()
        self.assertFalse(self.restaurant.operating_hours['sunday']['is_open'])

    def test_unrelated_settings_patch_preserves_multi_window_hours(self):
        """Owner Settings must not destroy flexible multi-window hours on unrelated saves."""
        multi_window_hours = {
            'monday': {
                'is_open': True,
                'is_24_hours': False,
                'slots': [
                    {'open': '10:00', 'close': '14:00', 'closes_next_day': False},
                    {'open': '18:00', 'close': '23:00', 'closes_next_day': False},
                ],
            },
            'tuesday': {
                'is_open': True,
                'slots': [
                    {'open': '11:00', 'close': '15:00'},
                    {'open': '19:00', 'close': '22:00'},
                ],
            },
        }
        self.restaurant.operating_hours = multi_window_hours
        self.restaurant.pan_number = 'ABCDE1234F'
        self.restaurant.save(update_fields=['operating_hours', 'pan_number'])

        branch = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='spice-multi-window',
            name='Multi Window Branch',
            is_active=True,
            operating_hours={
                'monday': {
                    'is_open': True,
                    'slots': [
                        {'open': '09:00', 'close': '13:00'},
                        {'open': '17:00', 'close': '21:00'},
                    ],
                },
            },
        )

        # 1) Unrelated field only — hours must be untouched.
        response = self.client.patch(
            self.url,
            {
                'payout_details': {
                    'pan_number': 'XYZAB5678C',
                    'account_holder_name': 'Settings Owner',
                    'ifsc_code': 'HDFC0001234',
                    'bank_account_number': '123456789012',
                    'bank_name': 'HDFC',
                },
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.restaurant.refresh_from_db()
        branch.refresh_from_db()
        self.assertEqual(self.restaurant.pan_number, 'XYZAB5678C')
        self.assertEqual(
            self.restaurant.operating_hours['monday']['slots'],
            multi_window_hours['monday']['slots'],
        )
        self.assertEqual(len(branch.operating_hours['monday']['slots']), 2)
        self.assertEqual(branch.operating_hours['monday']['slots'][0]['open'], '09:00')
        self.assertEqual(branch.operating_hours['monday']['slots'][1]['close'], '21:00')

        # 2) GET must expose slots (not collapse to a single open/close).
        get_response = self.client.get(self.url)
        self.assertEqual(get_response.status_code, status.HTTP_200_OK)
        monday = get_response.data['data']['operating_hours']['monday']
        self.assertIn('slots', monday)
        self.assertEqual(len(monday['slots']), 2)
        self.assertEqual(monday['slots'][0]['close'], '14:00')
        self.assertEqual(monday['slots'][1]['open'], '18:00')

        # 3) Legacy single-range write for monday must NOT downgrade existing flexible day.
        response = self.client.patch(
            self.url,
            {
                'operating_hours': {
                    'monday': {'open': '10:00', 'close': '23:00', 'is_open': True},
                },
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.restaurant.refresh_from_db()
        monday_after = self.restaurant.operating_hours['monday']
        self.assertIn('slots', monday_after)
        self.assertEqual(len(monday_after['slots']), 2)
        self.assertEqual(monday_after['slots'][0]['open'], '10:00')
        self.assertEqual(monday_after['slots'][0]['close'], '14:00')
        self.assertEqual(monday_after['slots'][1]['open'], '18:00')
        self.assertEqual(monday_after['slots'][1]['close'], '23:00')
        branch.refresh_from_db()
        self.assertEqual(len(branch.operating_hours['monday']['slots']), 2)

    def test_flexible_settings_save_updates_primary_branch_hours(self):
        """Flexible Settings writes sync to every branch so import matches Settings."""
        primary = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='spice-primary',
            name='Main Branch',
            is_active=True,
            is_primary=True,
            operating_hours={
                'monday': {'is_open': True, 'open': '09:00', 'close': '21:00'},
            },
        )
        secondary = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='spice-second',
            name='My second branch',
            is_active=True,
            is_primary=False,
            operating_hours={
                'monday': {'is_open': True, 'open': '10:00', 'close': '22:00'},
            },
        )
        flexible_hours = {
            'monday': {
                'is_open': True,
                'slots': [
                    {'open': '10:00', 'close': '14:00'},
                    {'open': '18:00', 'close': '23:00'},
                ],
            },
            'tuesday': {
                'is_open': True,
                'slots': [{'open': '10:00', 'close': '22:00'}],
            },
            'wednesday': {'is_open': False, 'slots': []},
            'thursday': {'is_open': False, 'slots': []},
            'friday': {'is_open': False, 'slots': []},
            'saturday': {'is_open': False, 'slots': []},
            'sunday': {'is_open': False, 'slots': []},
        }
        response = self.client.patch(
            self.url,
            {'operating_hours': flexible_hours},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.restaurant.refresh_from_db()
        primary.refresh_from_db()
        secondary.refresh_from_db()
        self.assertEqual(len(self.restaurant.operating_hours['monday']['slots']), 2)
        self.assertEqual(len(primary.operating_hours['monday']['slots']), 2)
        self.assertEqual(len(secondary.operating_hours['monday']['slots']), 2)
        self.assertEqual(secondary.operating_hours['monday']['slots'][0]['close'], '14:00')
        self.assertEqual(secondary.operating_hours['monday']['slots'][1]['open'], '18:00')
        monday = response.data['data']['operating_hours']['monday']
        self.assertEqual(len(monday['slots']), 2)
        branch = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='spice-garden-main',
            name='Main Branch',
            is_active=True,
            accepts_takeaway=True,
        )
        response = self.client.patch(
            self.url,
            {'service_modes': {'takeaway': False, 'drive_through': False}},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        branch.refresh_from_db()
        self.assertFalse(branch.accepts_takeaway)
        self.assertFalse(branch.takeaway_settings.is_enabled)
        self.assertFalse(branch.drive_through_settings.is_enabled)

    def test_patch_service_modes_persists(self):
        response = self.client.patch(
            self.url,
            {'service_modes': {'takeaway': False}},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertFalse(response.data['data']['service_modes']['takeaway'])
        self.restaurant.refresh_from_db()
        self.assertNotIn('takeaway', self.restaurant.service_types)

    def test_patch_temporary_closure_with_legacy_formatted_address(self):
        from rb.restaurant_serializers import _format_restaurant_address

        self.restaurant.address_line1 = 'Shop 12, Ground Floor'
        self.restaurant.address_line2 = 'Orion Business Park'
        self.restaurant.locality = 'Satellite'
        self.restaurant.city = 'Ahmedabad'
        self.restaurant.state = 'Gujarat'
        self.restaurant.pincode = '380015'
        self.restaurant.save()

        formatted = _format_restaurant_address(self.restaurant)
        response = self.client.patch(
            self.url,
            {
                'is_temporarily_closed': True,
                'address': formatted,
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.restaurant.refresh_from_db()
        self.assertTrue(self.restaurant.is_temporarily_closed)
        self.assertEqual(self.restaurant.address_line1, 'Shop 12, Ground Floor')

    def test_temporary_closure_and_reopen_time(self):
        from django.utils import timezone
        from datetime import timedelta

        reopen_at = timezone.now() + timedelta(hours=6)
        response = self.client.patch(
            self.url,
            {
                'is_temporarily_closed': True,
                'temporarily_closed_until': reopen_at.isoformat(),
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['data']['is_temporarily_closed'])
        self.restaurant.refresh_from_db()
        self.assertTrue(self.restaurant.is_temporarily_closed)
        self.assertIsNotNone(self.restaurant.temporarily_closed_until)

        response = self.client.patch(
            self.url,
            {'is_temporarily_closed': False},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.restaurant.refresh_from_db()
        self.assertFalse(self.restaurant.is_temporarily_closed)
        self.assertIsNone(self.restaurant.temporarily_closed_until)

    def test_owner_can_upload_settings_image(self):
        upload_url = f'/api/restaurants/my/{self.restaurant.id}/settings/upload-image/'
        image = SimpleUploadedFile(
            'logo.png',
            b'\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR',
            content_type='image/png',
        )
        response = self.client.post(upload_url, {'image': image}, format='multipart')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['success'])
        self.assertIn('url', response.data['data'])
        self.restaurant.refresh_from_db()
        self.assertEqual(self.restaurant.logo, response.data['data']['url'])

    def test_upload_settings_image_requires_file(self):
        upload_url = f'/api/restaurants/my/{self.restaurant.id}/settings/upload-image/'
        response = self.client.post(upload_url, {}, format='multipart')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
