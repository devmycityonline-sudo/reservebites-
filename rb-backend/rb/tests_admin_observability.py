"""Admin platform read-only walk-in queues and tables."""

from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from rb.models import Branch, Restaurant, Table, User, WalkInQueue

UserModel = get_user_model()


class AdminObservabilityTests(APITestCase):
    def setUp(self):
        self.owner = UserModel.objects.create_user(
            username="obs-owner",
            email="obs-owner@example.com",
            password="pass12345",
            role=User.Role.RESTAURANT_OWNER,
        )
        self.super_admin = UserModel.objects.create_user(
            username="obs-admin",
            email="obs-admin@example.com",
            password="pass12345",
            role=User.Role.SUPER_ADMIN,
        )
        self.restaurant = Restaurant.objects.create(
            name="Obs Bistro",
            slug="obs-bistro",
            owner=self.owner,
            approval_status=Restaurant.ApprovalStatus.APPROVED,
            is_active=True,
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code="obs-main",
            name="Main Branch",
            city="Bengaluru",
            is_active=True,
        )
        self.table = Table.objects.create(
            branch=self.branch,
            table_number="T1",
            capacity=4,
            status=Table.Status.AVAILABLE,
        )
        self.queue_entry = WalkInQueue.objects.create(
            branch=self.branch,
            guest_name="Riya Patel",
            party_size=3,
            status=WalkInQueue.Status.WAITING,
            estimated_wait=15,
        )
        token = RefreshToken.for_user(self.super_admin)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token.access_token}")

    def test_walkin_queues_list(self):
        response = self.client.get("/api/admin/walkin-queues/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        ids = [row["id"] for row in response.data["results"]]
        self.assertIn(self.queue_entry.id, ids)

    def test_tables_list(self):
        response = self.client.get("/api/admin/tables/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        ids = [row["id"] for row in response.data["results"]]
        self.assertIn(self.table.id, ids)
