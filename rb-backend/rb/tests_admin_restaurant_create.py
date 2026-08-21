"""ADM-07: super-admin creates approved partner restaurants."""

import json

from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from rb.models import Branch, Restaurant, User

UserModel = get_user_model()

CREATE_URL = "/api/admin/restaurants/create/"


class AdminRestaurantCreateTests(APITestCase):
    def setUp(self):
        self.super_admin = UserModel.objects.create_user(
            username="adm-create-super",
            email="adm-create-super@example.com",
            password="pass12345",
            role=User.Role.SUPER_ADMIN,
            is_active=True,
        )
        self.customer = UserModel.objects.create_user(
            username="adm-create-customer",
            email="customer-blocked@example.com",
            password="pass12345",
            role=User.Role.CUSTOMER,
            is_active=True,
        )
        token = RefreshToken.for_user(self.super_admin)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token.access_token}")

    def _payload(self, **overrides):
        base = {
            "restaurant_name": "Admin Created Bistro",
            "cuisine_types": json.dumps(["North Indian"]),
            "address": "12 MG Road",
            "city": "Bengaluru",
            "phone": "9876543210",
            "owner_name": "Ravi Owner",
            "owner_email": "ravi-owner@example.com",
            "operating_hours": json.dumps(
                {
                    "monday": {"is_open": True, "open": "10:00", "close": "22:00"},
                    "tuesday": {"is_open": True, "open": "10:00", "close": "22:00"},
                }
            ),
            "service_types": json.dumps(["delivery", "takeaway"]),
            "commission_rates": json.dumps({"delivery": "14", "takeaway": "11"}),
            "latitude": "12.9716000",
            "longitude": "77.5946000",
        }
        base.update(overrides)
        return base

    def test_super_admin_creates_approved_restaurant(self):
        response = self.client.post(CREATE_URL, self._payload(), format="multipart")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        restaurant = Restaurant.objects.get(pk=response.data["restaurant_id"])
        self.assertEqual(restaurant.approval_status, Restaurant.ApprovalStatus.APPROVED)
        self.assertTrue(restaurant.is_active)
        self.assertEqual(restaurant.owner.email, "ravi-owner@example.com")
        self.assertEqual(restaurant.owner.role, User.Role.RESTAURANT_OWNER)
        branch = Branch.objects.get(pk=response.data["branch_id"])
        self.assertTrue(branch.is_active)
        self.assertTrue(branch.is_primary)

    def test_admin_create_preserves_multi_window_operating_hours(self):
        multi_window = {
            "monday": {
                "is_open": True,
                "slots": [
                    {"open": "10:00", "close": "14:00"},
                    {"open": "18:00", "close": "23:00"},
                ],
            },
            "tuesday": {
                "is_open": True,
                "slots": [
                    {"open": "11:00", "close": "22:00"},
                ],
            },
        }
        response = self.client.post(
            CREATE_URL,
            self._payload(
                owner_email="multi-window-owner@example.com",
                operating_hours=json.dumps(multi_window),
            ),
            format="multipart",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        restaurant = Restaurant.objects.get(pk=response.data["restaurant_id"])
        branch = Branch.objects.get(pk=response.data["branch_id"])

        monday = restaurant.operating_hours["monday"]
        self.assertIn("slots", monday)
        self.assertEqual(len(monday["slots"]), 2)
        self.assertEqual(monday["slots"][0]["open"], "10:00")
        self.assertEqual(monday["slots"][0]["close"], "14:00")
        self.assertEqual(monday["slots"][1]["open"], "18:00")
        self.assertEqual(monday["slots"][1]["close"], "23:00")
        # Must not collapse to a single false-continuous window.
        self.assertNotEqual(
            (monday.get("open"), monday.get("close")),
            ("10:00", "23:00"),
        )

        branch_monday = branch.operating_hours["monday"]
        self.assertEqual(len(branch_monday["slots"]), 2)
        self.assertEqual(branch_monday["slots"][1]["close"], "23:00")

    def test_customer_email_blocked(self):
        response = self.client.post(
            CREATE_URL,
            self._payload(owner_email="customer-blocked@example.com"),
            format="multipart",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        body = json.dumps(response.data)
        self.assertIn("owner_email", body)

    def test_non_super_admin_forbidden(self):
        owner_token = RefreshToken.for_user(
            UserModel.objects.create_user(
                username="owner-only",
                email="owner-only@example.com",
                password="pass12345",
                role=User.Role.RESTAURANT_OWNER,
            )
        )
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {owner_token.access_token}")
        response = client.post(CREATE_URL, self._payload(), format="multipart")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
