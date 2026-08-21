from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from menu.models import MenuCategory, MenuItem
from rb.models import Branch, Restaurant
from rb.test_utils.tax_fixtures import create_menu_item_with_tax
from rb.order_models import Order, OrderItem
from public_api.suggestions import get_explore_cuisines_for_city, get_popular_dishes_for_city

User = get_user_model()


class SearchSuggestionsTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.owner = User.objects.create_user(
            username='suggest-owner',
            email='suggest-owner@test.com',
            password='pass12345',
            role='restaurant_owner',
        )
        self.customer = User.objects.create_user(
            username='suggest-customer',
            email='suggest-customer@test.com',
            password='pass12345',
            role='customer',
        )
        self.mumbai_restaurant = Restaurant.objects.create(
            owner=self.owner,
            name='Mumbai Spice',
            slug='mumbai-spice',
            is_active=True,
            approval_status='approved',
            cuisine_types=['North Indian', 'Biryani'],
            city='Mumbai',
        )
        self.mumbai_branch = Branch.objects.create(
            restaurant=self.mumbai_restaurant,
            name='Andheri',
            branch_code='mumbai-andheri',
            city='Mumbai',
            is_active=True,
            is_primary=True,
        )
        self.delhi_restaurant = Restaurant.objects.create(
            owner=self.owner,
            name='Delhi Dhaba',
            slug='delhi-dhaba',
            is_active=True,
            approval_status='approved',
            cuisine_types=['Chinese', 'North Indian'],
            city='Delhi',
        )
        self.delhi_branch = Branch.objects.create(
            restaurant=self.delhi_restaurant,
            name='CP',
            branch_code='delhi-cp',
            city='Delhi',
            is_active=True,
            is_primary=True,
        )
        category = MenuCategory.objects.create(
            branch=self.mumbai_branch,
            name='Mains',
            slug='mains',
            is_active=True,
            is_disabled_by_admin=False,
        )
        self.menu_item = create_menu_item_with_tax(
            category=category,
            branch=self.mumbai_branch,
            name='Paneer Tikka',
            slug='paneer-tikka',
            base_price='199.00',
            is_active=True,
            is_available=True,
        )

    def _create_completed_order(self, branch, item_name: str, quantity: int):
        order = Order.objects.create(
            order_number=f'RB-SUG-{Order.objects.count() + 1}',
            user=self.customer,
            restaurant=branch.restaurant,
            branch=branch,
            service_type='delivery',
            status=Order.Status.COMPLETED,
            subtotal='199.00',
            total_amount='199.00',
        )
        OrderItem.objects.create(
            order=order,
            menu_item=self.menu_item,
            menu_item_name=item_name,
            quantity=quantity,
            unit_price='199.00',
            item_total='199.00',
        )
        return order

    def test_explore_cuisines_scoped_to_city_by_frequency(self):
        cuisines = get_explore_cuisines_for_city('Mumbai')
        self.assertIn('North Indian', cuisines)
        self.assertIn('Biryani', cuisines)
        self.assertNotIn('Chinese', cuisines)
        self.assertEqual(cuisines[0], 'North Indian')

    def test_popular_dishes_from_completed_orders_in_city(self):
        self._create_completed_order(self.mumbai_branch, 'Paneer Tikka', 5)
        self._create_completed_order(self.mumbai_branch, 'Butter Chicken', 2)
        self._create_completed_order(self.delhi_branch, 'Chow Mein', 9)

        popular = get_popular_dishes_for_city('Mumbai')
        self.assertEqual(popular[0], 'Paneer Tikka')
        self.assertIn('Butter Chicken', popular)
        self.assertNotIn('Chow Mein', popular)

    def test_popular_dishes_normalizes_common_menu_name_typos_for_display(self):
        self._create_completed_order(self.mumbai_branch, 'margrita', 4)

        popular = get_popular_dishes_for_city('Mumbai')
        self.assertIn('Margherita Pizza', popular)
        self.assertNotIn('margrita', popular)

    def test_public_suggestions_endpoint(self):
        self._create_completed_order(self.mumbai_branch, 'Masala Dosa', 3)

        response = self.client.get('/api/public/search/suggestions/', {'city': 'Mumbai'})
        self.assertEqual(response.status_code, 200)
        self.assertIn('Masala Dosa', response.data['popular_near_you'])
        self.assertIn('North Indian', response.data['explore_cuisines'])
        self.assertEqual(response.data['city'], 'Mumbai')
