import io

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from rb.models import CustomerProfile

User = get_user_model()


def _png_bytes(size=(8, 8), color=(255, 0, 0)):
    buf = io.BytesIO()
    Image.new('RGB', size, color).save(buf, format='PNG')
    return buf.getvalue()


class CustomerProfilePhotoTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            username='photo_customer',
            email='photo_customer@test.com',
            password='pass12345',
            role='customer',
            full_name='Photo Customer',
        )
        self.profile = CustomerProfile.objects.create(user=self.user)
        token = RefreshToken.for_user(self.user)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')
        self.url = '/api/profile/photo/'

    def test_get_profile_includes_null_photo_url(self):
        response = self.client.get('/api/profile/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('profile_photo_url', response.data)
        self.assertIsNone(response.data['profile_photo_url'])

    def test_upload_valid_png(self):
        upload = SimpleUploadedFile('avatar.png', _png_bytes(), content_type='image/png')
        response = self.client.post(self.url, {'photo': upload}, format='multipart')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['profile_photo_url'])
        self.profile.refresh_from_db()
        self.assertTrue(self.profile.profile_photo)
        self.assertIn(f'customers/profile/{self.user.id}/', self.profile.profile_photo.name)

    def test_reject_non_image_content(self):
        upload = SimpleUploadedFile(
            'fake.png',
            b'not-an-image-at-all',
            content_type='image/png',
        )
        response = self.client.post(self.url, {'photo': upload}, format='multipart')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('photo', response.data)
        self.profile.refresh_from_db()
        self.assertFalse(bool(self.profile.profile_photo))

    def test_reject_oversized_file(self):
        oversized = SimpleUploadedFile(
            'big.png',
            b'x' * (5 * 1024 * 1024 + 1),
            content_type='image/png',
        )
        response = self.client.post(self.url, {'photo': oversized}, format='multipart')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('photo', response.data)

    def test_reject_missing_file(self):
        response = self.client.post(self.url, {}, format='multipart')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('photo', response.data)

    def test_unauthenticated_rejected(self):
        anon = APIClient()
        upload = SimpleUploadedFile('avatar.png', _png_bytes(), content_type='image/png')
        response = anon.post(self.url, {'photo': upload}, format='multipart')
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_replace_and_delete_photo(self):
        first = SimpleUploadedFile('one.png', _png_bytes(), content_type='image/png')
        second = SimpleUploadedFile(
            'two.png',
            _png_bytes(color=(0, 255, 0)),
            content_type='image/png',
        )
        r1 = self.client.post(self.url, {'photo': first}, format='multipart')
        self.assertEqual(r1.status_code, status.HTTP_200_OK)
        first_name = CustomerProfile.objects.get(pk=self.profile.pk).profile_photo.name

        r2 = self.client.post(self.url, {'photo': second}, format='multipart')
        self.assertEqual(r2.status_code, status.HTTP_200_OK)
        self.profile.refresh_from_db()
        self.assertNotEqual(self.profile.profile_photo.name, first_name)

        deleted = self.client.delete(self.url)
        self.assertEqual(deleted.status_code, status.HTTP_200_OK)
        self.assertIsNone(deleted.data['profile_photo_url'])
        self.profile.refresh_from_db()
        self.assertFalse(bool(self.profile.profile_photo))
