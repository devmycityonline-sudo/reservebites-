"""Draft PATCH merges form-only updates without wiping savedImages."""

from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from rb.models import RestaurantDraft

User = get_user_model()


class RestaurantDraftMergeTests(APITestCase):
    def setUp(self):
        self.owner = User.objects.create_user(
            username='draft_owner',
            email='draft_owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.client.force_authenticate(user=self.owner)
        self.draft = RestaurantDraft.objects.create(
            owner=self.owner,
            restaurant_name='Original',
            data={
                'form': {'restaurantName': 'Original'},
                'step': 3,
                'completed': [1, 2],
                'serviceTypes': ['delivery'],
                'savedImages': {
                    'aadharDocument': {'data': 'data:application/pdf;base64,AAAA', 'name': 'a.pdf'},
                    'restaurantImages': [],
                },
            },
        )

    def test_form_only_patch_preserves_saved_images(self):
        response = self.client.patch(
            f'/api/restaurant/drafts/{self.draft.id}/',
            {
                'restaurant_name': 'Renamed Cafe',
                'data': {
                    'form': {'restaurantName': 'Renamed Cafe'},
                    'step': 3,
                    'completed': [1, 2],
                    'serviceTypes': ['delivery'],
                },
            },
            format='json',
        )
        self.assertEqual(response.status_code, 200)
        self.draft.refresh_from_db()
        self.assertEqual(self.draft.restaurant_name, 'Renamed Cafe')
        self.assertEqual(self.draft.data['form']['restaurantName'], 'Renamed Cafe')
        self.assertIn('savedImages', self.draft.data)
        self.assertEqual(
            self.draft.data['savedImages']['aadharDocument']['name'],
            'a.pdf',
        )

    def test_explicit_saved_images_update_replaces(self):
        response = self.client.patch(
            f'/api/restaurant/drafts/{self.draft.id}/',
            {
                'restaurant_name': 'Original',
                'data': {
                    'form': {'restaurantName': 'Original'},
                    'savedImages': {'aadharDocument': None, 'restaurantImages': []},
                },
            },
            format='json',
        )
        self.assertEqual(response.status_code, 200)
        self.draft.refresh_from_db()
        self.assertIsNone(self.draft.data['savedImages']['aadharDocument'])
