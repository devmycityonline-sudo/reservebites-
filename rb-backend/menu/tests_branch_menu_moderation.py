"""Branch menu category admin moderation (disable/enable per branch)."""

from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from menu.models import MenuCategory
from rb.models import Branch, Restaurant, User

UserModel = get_user_model()


class BranchMenuModerationTests(APITestCase):
    def setUp(self):
        self.owner = UserModel.objects.create_user(
            username="branch-menu-owner",
            email="branch-menu-owner@example.com",
            password="pass12345",
            role=User.Role.RESTAURANT_OWNER,
        )
        self.super_admin = UserModel.objects.create_user(
            username="branch-menu-admin",
            email="branch-menu-admin@example.com",
            password="pass12345",
            role=User.Role.SUPER_ADMIN,
        )
        self.restaurant = Restaurant.objects.create(
            name="Moderation Bistro",
            slug="moderation-bistro",
            owner=self.owner,
            approval_status=Restaurant.ApprovalStatus.APPROVED,
            is_active=True,
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code="mod-main",
            name="Main Branch",
            city="Bengaluru",
            is_active=True,
        )
        self.category = MenuCategory.objects.create(
            branch=self.branch,
            name="Starters",
            slug="starters",
            is_active=True,
        )
        token = RefreshToken.for_user(self.super_admin)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token.access_token}")

    def test_list_all_categories_includes_branch_context(self):
        response = self.client.get("/api/menu/categories/all/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        rows = response.data["data"]
        match = next(row for row in rows if row["id"] == self.category.id)
        self.assertEqual(match["branch_name"], "Main Branch")
        self.assertEqual(match["restaurant_name"], "Moderation Bistro")

    def test_disable_and_enable_category(self):
        disable = self.client.post(
            f"/api/menu/branches/{self.branch.id}/categories/{self.category.id}/disable/",
            {"reason": "Test policy"},
            format="json",
        )
        self.assertEqual(disable.status_code, status.HTTP_200_OK)
        self.category.refresh_from_db()
        self.assertTrue(self.category.is_disabled_by_admin)
        self.assertEqual(self.category.disabled_reason, "Test policy")

        enable = self.client.post(
            f"/api/menu/branches/{self.branch.id}/categories/{self.category.id}/enable/",
            format="json",
        )
        self.assertEqual(enable.status_code, status.HTTP_200_OK)
        self.category.refresh_from_db()
        self.assertFalse(self.category.is_disabled_by_admin)


class MenuCategoryAdminUnlinkTests(APITestCase):
    def setUp(self):
        self.owner = UserModel.objects.create_user(
            username="unlink-owner",
            email="unlink-owner@example.com",
            password="pass12345",
            role=User.Role.RESTAURANT_OWNER,
        )
        self.super_admin = UserModel.objects.create_user(
            username="unlink-admin",
            email="unlink-admin@example.com",
            password="pass12345",
            role=User.Role.SUPER_ADMIN,
        )
        self.restaurant = Restaurant.objects.create(
            name="Unlink Bistro",
            slug="unlink-bistro",
            owner=self.owner,
            approval_status=Restaurant.ApprovalStatus.APPROVED,
            is_active=True,
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code="unlink-main",
            name="Unlink Branch",
            city="Bengaluru",
            is_active=True,
        )
        self.category = MenuCategory.objects.create(
            branch=self.branch,
            name="Empty Link",
            slug="empty-link",
            is_active=True,
        )
        token = RefreshToken.for_user(self.super_admin)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token.access_token}")

    def test_unlink_succeeds_when_no_active_items(self):
        response = self.client.delete(
            f"/api/menu/branches/{self.branch.id}/categories/{self.category.id}/unlink/",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data["success"])
        self.assertFalse(MenuCategory.objects.filter(pk=self.category.id).exists())

    def test_unlink_blocked_when_active_items_exist(self):
        from menu.models import MenuItem

        MenuItem.objects.create(
            category=self.category,
            branch=self.branch,
            name="Active Dish",
            slug="active-dish",
            base_price="100.00",
            is_active=True,
        )
        response = self.client.delete(
            f"/api/menu/branches/{self.branch.id}/categories/{self.category.id}/unlink/",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(response.data["success"])
        self.assertIn("active menu item", response.data["error"].lower())
        self.assertTrue(MenuCategory.objects.filter(pk=self.category.id).exists())
