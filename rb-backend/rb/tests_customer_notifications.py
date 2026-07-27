"""Customer in-app notifications API."""
from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from rb.models import Notification

User = get_user_model()


class CustomerNotificationApiTests(APITestCase):
    def setUp(self):
        self.customer = User.objects.create_user(
            username='notif_customer',
            email='notif_customer@test.com',
            password='pass12345',
            role='customer',
        )
        token = RefreshToken.for_user(self.customer)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')
        Notification.objects.create(
            user=self.customer,
            type=Notification.NotificationType.RESERVATION_UPDATE,
            title='Reservation Update',
            message='Your reservation is confirmed!',
            redirect_url='/reservations',
        )

    def test_list_notifications_returns_unread_count(self):
        response = self.client.get('/api/notifications/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['unread_count'], 1)
        self.assertEqual(len(response.data['notifications']), 1)

    def test_mark_notification_read(self):
        notification = Notification.objects.get(user=self.customer)
        response = self.client.patch(f'/api/notifications/{notification.id}/read/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        notification.refresh_from_db()
        self.assertTrue(notification.is_read)

    def test_list_filters_by_type_and_unread(self):
        Notification.objects.create(
            user=self.customer,
            type=Notification.NotificationType.WAITER_CALLED,
            title='Table 1 needs a waiter',
            message='Assistance requested',
            redirect_url='/restaurant-staff/tables',
        )
        Notification.objects.create(
            user=self.customer,
            type=Notification.NotificationType.WAITER_CALLED,
            title='Table 2 needs a waiter',
            message='Assistance requested',
            is_read=True,
            redirect_url='/restaurant-staff/tables',
        )
        response = self.client.get('/api/notifications/?type=waiter_called&unread=1')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data['notifications']), 1)
        self.assertEqual(response.data['notifications'][0]['type'], 'waiter_called')
        self.assertFalse(response.data['notifications'][0]['is_read'])
