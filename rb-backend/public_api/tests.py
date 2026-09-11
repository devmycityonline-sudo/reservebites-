from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from menu.models import AddOnGroup, AddOnOption, MenuCategory, MenuItem, MenuItemVariant
from rb.models import Branch, Restaurant
from rb.test_utils.tax_fixtures import create_menu_item_with_tax

User = get_user_model()


class PublicApiSmokeTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.owner = User.objects.create_user(
            username='owner1',
            email='owner1@test.com',
            password='pass12345',
            role='restaurant_owner',
        )
        self.approved = Restaurant.objects.create(
            owner=self.owner,
            name='Spice Garden',
            slug='spice-garden',
            is_active=True,
            approval_status='approved',
            cuisine_types=['Indian', 'North Indian'],
            service_types=['delivery', 'dine_in'],
            city='Mumbai',
        )
        self.draft = Restaurant.objects.create(
            owner=self.owner,
            name='Hidden Kitchen',
            slug='hidden-kitchen',
            is_active=True,
            approval_status='pending',
            city='Mumbai',
        )
        self.branch = Branch.objects.create(
            restaurant=self.approved,
            name='Main Branch',
            branch_code='spice-main',
            city='Mumbai',
            is_active=True,
            is_primary=True,
        )
        self.inactive_branch = Branch.objects.create(
            restaurant=self.approved,
            name='Closed Branch',
            branch_code='spice-closed',
            city='Mumbai',
            is_active=False,
        )
        self.category_active = MenuCategory.objects.create(
            branch=self.branch,
            name='Starters',
            slug='starters',
            is_active=True,
            is_disabled_by_admin=False,
        )
        self.category_disabled = MenuCategory.objects.create(
            branch=self.branch,
            name='Banned',
            slug='banned',
            is_active=True,
            is_disabled_by_admin=True,
        )
        self.item_available = create_menu_item_with_tax(
            category=self.category_active,
            branch=self.branch,
            name='Paneer Tikka',
            slug='paneer-tikka',
            base_price='199.00',
            is_active=True,
            is_available=True,
        )
        self.item_unavailable = create_menu_item_with_tax(
            category=self.category_active,
            branch=self.branch,
            name='Sold Out',
            slug='sold-out',
            base_price='99.00',
            is_active=True,
            is_available=False,
        )
        MenuItemVariant.objects.create(
            item=self.item_available,
            name='Regular',
            price='199.00',
            is_default=True,
            is_active=True,
        )
        group = AddOnGroup.objects.create(
            item=self.item_available,
            name='Extras',
            is_active=True,
        )
        AddOnOption.objects.create(group=group, name='Cheese', price='30.00', is_active=True)

    def test_list_returns_only_approved_restaurants(self):
        response = self.client.get('/api/public/restaurants/')
        self.assertEqual(response.status_code, 200)
        results = response.data['results']
        slugs = {row['slug'] for row in results}
        self.assertIn('spice-garden', slugs)
        self.assertNotIn('hidden-kitchen', slugs)

    def test_detail_404_for_unapproved_restaurant(self):
        response = self.client.get('/api/public/restaurants/hidden-kitchen/')
        self.assertEqual(response.status_code, 404)

    def test_menu_excludes_disabled_categories_and_unavailable_items(self):
        response = self.client.get(f'/api/public/branches/{self.branch.id}/menu/')
        self.assertEqual(response.status_code, 200)
        names = [category['name'] for category in response.data]
        self.assertIn('Starters', names)
        self.assertNotIn('Banned', names)
        starters = next(category for category in response.data if category['name'] == 'Starters')
        item_names = {item['name'] for item in starters['items']}
        self.assertIn('Paneer Tikka', item_names)
        self.assertNotIn('Sold Out', item_names)

    def test_menu_404_for_inactive_branch(self):
        response = self.client.get(f'/api/public/branches/{self.inactive_branch.id}/menu/')
        self.assertEqual(response.status_code, 404)

    def test_menu_item_labels_returns_names_for_unavailable_items(self):
        response = self.client.get(
            f'/api/public/branches/{self.branch.id}/menu-item-labels/',
            {'ids': f'{self.item_available.id},{self.item_unavailable.id},999999'},
        )
        self.assertEqual(response.status_code, 200)
        labels = {row['id']: row['name'] for row in response.data['items']}
        self.assertEqual(labels[self.item_available.id], 'Paneer Tikka')
        self.assertEqual(labels[self.item_unavailable.id], 'Sold Out')
        self.assertNotIn(999999, labels)
