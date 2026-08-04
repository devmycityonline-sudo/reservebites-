"""Branch menu copy must assign tax_category like CSV / write serializer."""

from decimal import Decimal

from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from menu.models import MenuCategory, MenuItem
from rb.models import Branch, Restaurant
from rb.test_utils.tax_fixtures import create_menu_item_with_tax

User = get_user_model()


class MenuBranchImportTaxTests(APITestCase):
    def setUp(self):
        self.owner = User.objects.create_user(
            username='menu_copy_owner',
            email='menu_copy_owner@example.com',
            password='Password123!',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.restaurant = Restaurant.objects.create(
            owner=self.owner,
            name='Copy Rest',
            slug='copy-rest-tax',
            approval_status=Restaurant.ApprovalStatus.APPROVED,
            is_active=True,
        )
        self.source = Branch.objects.create(
            restaurant=self.restaurant,
            name='Source',
            branch_code='SRC1',
            is_active=True,
        )
        self.target = Branch.objects.create(
            restaurant=self.restaurant,
            name='Target',
            branch_code='TGT1',
            is_active=True,
        )
        self.category = MenuCategory.objects.create(
            branch=self.source,
            name='Mains',
            is_active=True,
        )
        self.item = create_menu_item_with_tax(
            branch=self.source,
            category=self.category,
            name='Paneer Tikka',
            base_price=Decimal('199.00'),
            is_active=True,
        )
        token = RefreshToken.for_user(self.owner)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')

    def test_branch_import_copies_tax_category(self):
        response = self.client.post(
            f'/api/menu/branches/{self.target.id}/import-menu/',
            {'source_branch_id': self.source.id, 'overwrite': True},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, msg=response.data)
        copied = MenuItem.objects.get(branch=self.target, name='Paneer Tikka')
        self.assertEqual(copied.tax_category_id, self.item.tax_category_id)
        self.assertTrue(copied.tax_category_locked)
