import datetime
from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from menu.models import MenuCategory, MenuItem
from rb.models import Branch, Restaurant
from rb.test_utils.tax_fixtures import create_menu_item_with_tax
from rb.offer_models import Offer

User = get_user_model()
IST = timezone.get_fixed_timezone(330)


class PublicMenuItemDiscoverTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.owner = User.objects.create_user(
            username='discover-owner',
            email='discover-owner@test.com',
            password='pass12345',
            role='restaurant_owner',
        )
        self.now = timezone.now()
        self.hours = self._always_open_hours()

        self.biryani_house = self._create_restaurant(
            name='Biryani House',
            slug='biryani-house',
            cuisines=['Biryani', 'Indian'],
            avg_cost=400,
        )
        self.budget = self._create_restaurant(
            name='Budget Bites',
            slug='budget-bites',
            cuisines=['Fast Food'],
            avg_cost=300,
        )
        self.with_offer = self._create_restaurant(
            name='Offer House',
            slug='offer-house',
            cuisines=['Indian'],
            avg_cost=500,
        )

        self._add_menu_item(
            self.biryani_house.branches.first(),
            'Hyderabadi Biryani',
            '280.00',
            food_type=MenuItem.FoodType.NON_VEG,
            is_featured=True,
        )
        self._add_menu_item(
            self.budget.branches.first(),
            'Snack',
            '120.00',
            food_type=MenuItem.FoodType.VEG,
        )
        self._add_menu_item(
            self.budget.branches.first(),
            'Feast',
            '450.00',
            food_type=MenuItem.FoodType.VEG,
        )
        self._add_menu_item(
            self.with_offer.branches.first(),
            'Meal Deal',
            '199.00',
            food_type=MenuItem.FoodType.VEG,
            is_featured=True,
        )

        Offer.objects.create(
            restaurant=self.with_offer,
            title='Delivery Deal',
            code='DELIV10',
            type=Offer.OfferType.FLAT,
            discount_type=Offer.DiscountType.PERCENTAGE,
            discount_value=Decimal('10'),
            start_date=self.now - timedelta(days=1),
            end_date=self.now + timedelta(days=30),
            is_active=True,
            show_on_page=True,
            service_types=['delivery'],
        )

    def _always_open_hours(self):
        day = {'is_open': True, 'open': '00:00', 'close': '23:59'}
        return {key: day for key in ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']}

    def _create_restaurant(self, *, name, slug, cuisines, avg_cost):
        restaurant = Restaurant.objects.create(
            owner=self.owner,
            name=name,
            slug=slug,
            is_active=True,
            approval_status='approved',
            cuisine_types=cuisines,
            service_types=['delivery'],
            city='Mumbai',
            avg_cost_for_two=avg_cost,
            operating_hours=self.hours,
        )
        Branch.objects.create(
            restaurant=restaurant,
            name='Main',
            branch_code=f'{slug}-main',
            city='Mumbai',
            is_active=True,
            is_primary=True,
            operating_hours=self.hours,
        )
        return restaurant

    def _add_menu_item(
        self,
        branch,
        name,
        price,
        *,
        food_type=MenuItem.FoodType.VEG,
        is_featured=False,
    ):
        category = MenuCategory.objects.create(branch=branch, name='Mains', slug=f'{branch.branch_code}-mains')
        create_menu_item_with_tax(
            category=category,
            branch=branch,
            name=name,
            slug=name.lower().replace(' ', '-'),
            base_price=price,
            food_type=food_type,
            prep_time_minutes=25,
            is_active=True,
            is_available=True,
            is_featured=is_featured,
        )

    def _discover(self, params):
        response = self.client.get('/api/public/menu-items/discover/', params)
        self.assertEqual(response.status_code, 200)
        return response.data['results']

    def test_default_discover_returns_trending_dishes(self):
        results = self._discover({'service_type': 'delivery'})
        names = [row['name'] for row in results]
        self.assertIn('Hyderabadi Biryani', names)
        self.assertIn('Meal Deal', names)
        self.assertTrue(all(row['is_available'] for row in results))

    def test_cuisine_filter_returns_dishes_from_matching_branches(self):
        results = self._discover({'service_type': 'delivery', 'cuisine': 'Biryani'})
        names = {row['name'] for row in results}
        self.assertEqual(names, {'Hyderabadi Biryani'})

    def test_max_menu_price_returns_only_affordable_dishes(self):
        results = self._discover({'service_type': 'delivery', 'max_menu_price': '200'})
        names = {row['name'] for row in results}
        self.assertIn('Snack', names)
        self.assertIn('Meal Deal', names)
        self.assertNotIn('Feast', names)
        self.assertNotIn('Hyderabadi Biryani', names)

    def test_has_offers_returns_dishes_from_offer_restaurants(self):
        results = self._discover({'service_type': 'delivery', 'has_offers': 'true'})
        names = {row['name'] for row in results}
        self.assertEqual(names, {'Meal Deal'})

    def test_response_includes_restaurant_and_branch_fields(self):
        results = self._discover({'service_type': 'delivery', 'cuisine': 'Biryani'})
        self.assertEqual(len(results), 1)
        row = results[0]
        self.assertEqual(row['restaurant_name'], 'Biryani House')
        self.assertEqual(row['restaurant_slug'], 'biryani-house')
        self.assertTrue(row['branch_id'])
        self.assertTrue(row['price'])

    def test_pure_veg_returns_only_veg_dishes(self):
        mixed = self._create_restaurant(
            name='Mixed Kitchen',
            slug='mixed-kitchen',
            cuisines=['Indian'],
            avg_cost=400,
        )
        branch = mixed.branches.first()
        self._add_menu_item(branch, 'Paneer Tikka', '180.00', food_type=MenuItem.FoodType.VEG)
        self._add_menu_item(branch, 'Chicken Curry', '220.00', food_type=MenuItem.FoodType.NON_VEG)

        results = self._discover({'service_type': 'delivery', 'pure_veg': 'true'})
        names = {row['name'] for row in results}
        self.assertIn('Snack', names)
        self.assertIn('Meal Deal', names)
        self.assertIn('Paneer Tikka', names)
        self.assertNotIn('Chicken Curry', names)
        self.assertNotIn('Hyderabadi Biryani', names)
