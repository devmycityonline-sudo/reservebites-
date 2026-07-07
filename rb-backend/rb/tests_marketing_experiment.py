from io import BytesIO

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from rb.marketing_experiment_services import assign_variant_for_session
from rb.models import User
from rb.platform_models import MarketingExperiment, MarketingVariant

UserModel = get_user_model()

PNG_1X1 = (
    b'\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01'
    b'\x08\x06\x00\x00\x00\x1f\x15\xc4\x89\x00\x00\x00\nIDATx\x9cc\x00\x01'
    b'\x00\x00\x05\x00\x01\r\n-\xdb\x00\x00\x00\x00IEND\xaeB`\x82'
)


def make_image(name='variant.png'):
    return SimpleUploadedFile(name, PNG_1X1, content_type='image/png')


class MarketingExperimentServiceTests(APITestCase):
    def test_assignment_is_deterministic_for_session(self):
        experiment = MarketingExperiment.objects.create(name='Hero test', status=MarketingExperiment.Status.RUNNING)
        MarketingVariant.objects.create(
            experiment=experiment,
            label='A',
            title='Variant A',
            image=make_image('a.png'),
            traffic_weight=50,
        )
        MarketingVariant.objects.create(
            experiment=experiment,
            label='B',
            title='Variant B',
            image=make_image('b.png'),
            traffic_weight=50,
        )
        first = assign_variant_for_session(experiment, 'session-abc-12345')
        second = assign_variant_for_session(experiment, 'session-abc-12345')
        self.assertEqual(first.id, second.id)


class MarketingExperimentApiTests(APITestCase):
    def setUp(self):
        self.super_admin = UserModel.objects.create_user(
            username='mkt_super',
            email='mkt_super@test.com',
            password='pass12345',
            role=User.Role.SUPER_ADMIN,
        )
        self.customer = UserModel.objects.create_user(
            username='mkt_customer',
            email='mkt_customer@test.com',
            password='pass12345',
            role=User.Role.CUSTOMER,
        )
        self.session_id = 'test-session-12345678'
        self.client = APIClient()

    def _admin_client(self):
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f'Bearer {RefreshToken.for_user(self.super_admin).access_token}')
        return client

    def _create_running_experiment(self):
        response = self._admin_client().post(
            '/api/admin/marketing/experiments/',
            {
                'name': 'Homepage Hero Test',
                'variant_a_title': 'Summer A',
                'variant_a_image': make_image('a.png'),
                'variant_a_traffic_weight': 50,
                'variant_b_title': 'Summer B',
                'variant_b_image': make_image('b.png'),
                'variant_b_traffic_weight': 50,
                'start': 'true',
            },
            format='multipart',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        return response.data

    def test_public_assignment_requires_session_id(self):
        response = self.client.get('/api/platform/banners/experiment/')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_public_assignment_returns_variant_for_running_experiment(self):
        created = self._create_running_experiment()
        response = self.client.get(
            '/api/platform/banners/experiment/',
            {'session_id': self.session_id},
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['experiment']['id'], created['id'])
        self.assertIn(response.data['variant']['label'], {'A', 'B'})

    def test_events_increment_impression_and_click_counts(self):
        created = self._create_running_experiment()
        variant = created['variants'][0]
        impression = self.client.post(
            '/api/platform/banners/events/',
            {
                'session_id': self.session_id,
                'experiment_id': created['id'],
                'variant_id': variant['id'],
                'event_type': 'impression',
            },
            format='json',
        )
        self.assertEqual(impression.status_code, status.HTTP_200_OK)
        click = self.client.post(
            '/api/platform/banners/events/',
            {
                'session_id': self.session_id,
                'experiment_id': created['id'],
                'variant_id': variant['id'],
                'event_type': 'click',
            },
            format='json',
        )
        self.assertEqual(click.status_code, status.HTTP_200_OK)

        refreshed = MarketingVariant.objects.get(pk=variant['id'])
        self.assertEqual(refreshed.impression_count, 1)
        self.assertEqual(refreshed.click_count, 1)

    def test_customer_cannot_create_experiment(self):
        client = APIClient()
        client.force_authenticate(user=self.customer)
        response = client.post(
            '/api/admin/marketing/experiments/',
            {'name': 'Blocked'},
            format='multipart',
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_filter_limits_assignment_to_running_experiment(self):
        experiment = MarketingExperiment.objects.create(
            name='Ended test',
            status=MarketingExperiment.Status.ENDED,
        )
        MarketingVariant.objects.create(
            experiment=experiment,
            label='A',
            title='A',
            image=make_image('ended.png'),
            traffic_weight=100,
        )
        response = self.client.get(
            '/api/platform/banners/experiment/',
            {'session_id': self.session_id},
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIsNone(response.data['experiment'])
