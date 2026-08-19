"""FoodCategory delete guard — block when branch menus reference the category."""

from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from menu.models import MenuCategory, MenuItem
from rb.models import Branch, FoodCategory, Restaurant

User = get_user_model()


class FoodCategoryDeleteGuardTests(APITestCase):
    def setUp(self):
        self.super_admin = User.objects.create_user(
            username='guard-super@example.com',
            email='guard-super@example.com',
            password='pass12345',
            role=User.Role.SUPER_ADMIN,
        )
        self.restaurant = Restaurant.objects.create(
            owner=self.super_admin,
            name='Guard Test Place',
            approval_status=Restaurant.ApprovalStatus.APPROVED,
            is_active=True,
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Branch 17',
            branch_code='guard-branch',
            city='Ahmedabad',
            is_active=True,
            is_primary=True,
        )
        self.client.force_authenticate(user=self.super_admin)

    def test_usage_endpoint_reports_references(self):
        food_category = FoodCategory.objects.create(name='Pizza Guard')
        menu_category = MenuCategory.objects.create(
            branch=self.branch,
            food_category=food_category,
            name='Pizza Guard',
            slug='pizza-guard',
        )
        MenuItem.objects.create(
            category=menu_category,
            branch=self.branch,
            name='Margherita',
            slug='margherita',
            base_price='250.00',
            is_active=True,
        )

        response = self.client.get(f'/api/categories/{food_category.id}/usage/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['menu_categories'], 1)
        self.assertEqual(response.data['active_menu_items'], 1)
        self.assertEqual(response.data['branches'], ['Branch 17'])
        self.assertFalse(response.data['can_delete'])

    def test_delete_blocked_with_structured_blockers(self):
        food_category = FoodCategory.objects.create(name='Blocked Cat')
        MenuCategory.objects.create(
            branch=self.branch,
            food_category=food_category,
            name='Blocked Cat',
            slug='blocked-cat',
        )

        response = self.client.delete(f'/api/categories/{food_category.id}/')
        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)
        self.assertFalse(response.data['success'])
        self.assertEqual(response.data['error'], 'Category in use')
        blockers = response.data['blockers']
        self.assertEqual(blockers['menu_categories'], 1)
        self.assertEqual(blockers['branches'], ['Branch 17'])
        self.assertTrue(FoodCategory.objects.filter(pk=food_category.id).exists())

    def test_delete_allowed_when_no_branch_menu_links(self):
        food_category = FoodCategory.objects.create(name='Orphan Cat')

        response = self.client.delete(f'/api/categories/{food_category.id}/')
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(FoodCategory.objects.filter(pk=food_category.id).exists())

    def test_usage_includes_blocking_links_and_can_delete_after_unlink(self):
        food_category = FoodCategory.objects.create(name='Unlinkable Cat')
        empty_link = MenuCategory.objects.create(
            branch=self.branch,
            food_category=food_category,
            name='Unlinkable Cat',
            slug='unlinkable-cat',
        )

        usage = self.client.get(f'/api/categories/{food_category.id}/usage/')
        self.assertEqual(usage.status_code, status.HTTP_200_OK)
        self.assertFalse(usage.data['can_delete'])
        self.assertEqual(len(usage.data['blocking_links']), 1)
        link = usage.data['blocking_links'][0]
        self.assertEqual(link['menu_category_id'], empty_link.id)
        self.assertTrue(link['can_unlink'])

        unlink = self.client.delete(
            f'/api/menu/branches/{self.branch.id}/categories/{empty_link.id}/unlink/',
        )
        self.assertEqual(unlink.status_code, status.HTTP_200_OK)

        usage_after = self.client.get(f'/api/categories/{food_category.id}/usage/')
        self.assertTrue(usage_after.data['can_delete'])
        self.assertEqual(usage_after.data['menu_categories'], 0)

        delete = self.client.delete(f'/api/categories/{food_category.id}/')
        self.assertEqual(delete.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(FoodCategory.objects.filter(pk=food_category.id).exists())
