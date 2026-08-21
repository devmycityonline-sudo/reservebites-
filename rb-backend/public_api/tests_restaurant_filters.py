import datetime
from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from menu.models import MenuCategory, MenuItem
from public_api.services import public_branch_queryset
from rb.test_utils.tax_fixtures import create_menu_item_with_tax
from rb.models import Branch, Restaurant
from rb.offer_models import Offer
from rb.order_models import RestaurantReview

User = get_user_model()
IST = timezone.get_fixed_timezone(330)


class PublicRestaurantDiscoveryFilterTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.owner = User.objects.create_user(
            username='filter-owner',
            email='filter-owner@test.com',
            password='pass12345',
            role='restaurant_owner',
        )
        self.now = timezone.now()

        self.high_rated = self._create_restaurant(
            name='High Rated',
            slug='high-rated',
            cuisines=['Indian'],
            avg_cost=800,
            hours=self._always_open_hours(),
        )
        self.low_rated = self._create_restaurant(
            name='Low Rated',
            slug='low-rated',
            cuisines=['Indian'],
            avg_cost=800,
            hours=self._always_open_hours(),
        )
        self.pure_veg = self._create_restaurant(
            name='Pure Veg Kitchen',
            slug='pure-veg-kitchen',
            cuisines=['Pure Veg'],
            avg_cost=300,
            hours=self._always_open_hours(),
        )
        self.mixed_menu = self._create_restaurant(
            name='Mixed Menu',
            slug='mixed-menu',
            cuisines=['Multi Cuisine'],
            avg_cost=500,
            hours=self._always_open_hours(),
        )
        self.budget = self._create_restaurant(
            name='Budget Bites',
            slug='budget-bites',
            cuisines=['Fast Food'],
            avg_cost=350,
            hours=self._always_open_hours(),
        )
        self.expensive = self._create_restaurant(
            name='Premium Place',
            slug='premium-place',
            cuisines=['Fine Dining'],
            avg_cost=1200,
            hours=self._always_open_hours(),
        )
        self.fast_prep = self._create_restaurant(
            name='Fast Prep',
            slug='fast-prep',
            cuisines=['Quick Bites'],
            avg_cost=400,
            hours=self._always_open_hours(),
        )
        self.slow_prep = self._create_restaurant(
            name='Slow Prep',
            slug='slow-prep',
            cuisines=['Slow Food'],
            avg_cost=400,
            hours=self._always_open_hours(),
        )
        self.closed_now = self._create_restaurant(
            name='Closed Now',
            slug='closed-now',
            cuisines=['Indian'],
            avg_cost=400,
            hours=self._closed_hours(),
        )
        self.with_offer = self._create_restaurant(
            name='Offer House',
            slug='offer-house',
            cuisines=['Indian'],
            avg_cost=500,
            hours=self._always_open_hours(),
        )

        RestaurantReview.objects.create(
            restaurant=self.high_rated,
            branch=self.high_rated.branches.first(),
            customer=self.owner,
            rating=5,
            comment='Great',
        )
        RestaurantReview.objects.create(
            restaurant=self.low_rated,
            branch=self.low_rated.branches.first(),
            customer=self.owner,
            rating=3,
            comment='Okay',
        )

        self._add_menu_item(self.pure_veg.branches.first(), 'Veg Thali', '150.00', food_type=MenuItem.FoodType.VEG)
        self._add_menu_item(self.mixed_menu.branches.first(), 'Paneer', '180.00', food_type=MenuItem.FoodType.VEG)
        self._add_menu_item(self.mixed_menu.branches.first(), 'Chicken', '220.00', food_type=MenuItem.FoodType.NON_VEG)
        self._add_menu_item(self.budget.branches.first(), 'Snack', '120.00', food_type=MenuItem.FoodType.VEG)
        self._add_menu_item(self.expensive.branches.first(), 'Steak', '650.00', food_type=MenuItem.FoodType.NON_VEG)
        self._add_menu_item(self.fast_prep.branches.first(), 'Wrap', '180.00', food_type=MenuItem.FoodType.VEG, prep_time=20)
        self._add_menu_item(self.slow_prep.branches.first(), 'Biryani', '250.00', food_type=MenuItem.FoodType.NON_VEG, prep_time=55)
        self._add_menu_item(self.with_offer.branches.first(), 'Meal', '199.00', food_type=MenuItem.FoodType.VEG)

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

    def _closed_hours(self):
        hours = self._always_open_hours()
        weekday = timezone.now().astimezone(IST).strftime('%A').lower()
        hours[weekday] = {'is_open': False, 'open': '00:00', 'close': '00:00'}
        return hours

    def _create_restaurant(self, *, name, slug, cuisines, avg_cost, hours):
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
            operating_hours=hours,
        )
        Branch.objects.create(
            restaurant=restaurant,
            name='Main',
            branch_code=f'{slug}-main',
            city='Mumbai',
            is_active=True,
            is_primary=True,
            operating_hours=hours,
        )
        return restaurant

    def _add_menu_item(self, branch, name, price, *, food_type=MenuItem.FoodType.VEG, prep_time=25):
        category = MenuCategory.objects.create(branch=branch, name='Mains', slug=f'{branch.branch_code}-mains')
        create_menu_item_with_tax(
            category=category,
            branch=branch,
            name=name,
            slug=name.lower().replace(' ', '-'),
            base_price=price,
            food_type=food_type,
            prep_time_minutes=prep_time,
            is_active=True,
            is_available=True,
        )

    def _slugs(self, params):
        response = self.client.get('/api/public/restaurants/', params)
        self.assertEqual(response.status_code, 200)
        return {row['slug'] for row in response.data['results']}

    def test_min_rating_filters_by_branch_review_average(self):
        slugs = self._slugs({'service_type': 'delivery', 'min_rating': '4'})
        self.assertIn('high-rated', slugs)
        self.assertNotIn('low-rated', slugs)

    def test_pure_veg_includes_branches_with_veg_items_even_if_mixed_menu(self):
        slugs = self._slugs({'service_type': 'delivery', 'pure_veg': 'true'})
        self.assertIn('pure-veg-kitchen', slugs)
        self.assertIn('mixed-menu', slugs)

    def test_max_menu_price_filters_by_cheapest_active_item(self):
        slugs = self._slugs({'service_type': 'delivery', 'max_menu_price': '200'})
        self.assertIn('budget-bites', slugs)
        self.assertNotIn('premium-place', slugs)

    def test_fast_delivery_filters_by_average_prep_time(self):
        slugs = self._slugs({'service_type': 'delivery', 'fast_delivery': 'true'})
        self.assertIn('fast-prep', slugs)
        self.assertNotIn('slow-prep', slugs)

    def test_is_open_now_uses_operating_hours(self):
        slugs = self._slugs({'service_type': 'delivery', 'is_open_now': 'true'})
        self.assertIn('high-rated', slugs)
        self.assertNotIn('closed-now', slugs)

    def test_has_offers_filters_branches_with_active_offer_badge(self):
        slugs = self._slugs({'service_type': 'delivery', 'has_offers': 'true'})
        self.assertIn('offer-house', slugs)
        self.assertNotIn('low-rated', slugs)

    def test_combined_filters_use_and_logic(self):
        slugs = self._slugs({
            'service_type': 'delivery',
            'pure_veg': 'true',
            'has_offers': 'true',
        })
        self.assertEqual(slugs, {'offer-house'})

    def test_sort_rating_orders_highest_first(self):
        response = self.client.get('/api/public/restaurants/', {
            'service_type': 'delivery',
            'sort': 'rating',
        })
        self.assertEqual(response.status_code, 200)
        slugs = [row['slug'] for row in response.data['results']]
        self.assertEqual(slugs[0], 'high-rated')

    def test_sort_cost_low_orders_cheapest_first(self):
        response = self.client.get('/api/public/restaurants/', {
            'service_type': 'delivery',
            'sort': 'cost_low',
        })
        self.assertEqual(response.status_code, 200)
        slugs = [row['slug'] for row in response.data['results']]
        self.assertEqual(slugs[0], 'pure-veg-kitchen')

    def test_sort_fastest_orders_by_prep_time(self):
        response = self.client.get('/api/public/restaurants/', {
            'service_type': 'delivery',
            'sort': 'fastest',
        })
        self.assertEqual(response.status_code, 200)
        slugs = [row['slug'] for row in response.data['results']]
        self.assertEqual(slugs[0], 'fast-prep')

    def test_sort_cost_high_orders_expensive_first(self):
        response = self.client.get('/api/public/restaurants/', {
            'service_type': 'delivery',
            'sort': 'cost_high',
        })
        self.assertEqual(response.status_code, 200)
        slugs = [row['slug'] for row in response.data['results']]
        self.assertEqual(slugs[0], 'premium-place')

    def test_sort_with_customer_coords_does_not_500(self):
        """Regression: distance RawSQL must use Branch._meta.db_table (branches), not rb_branch."""
        response = self.client.get('/api/public/restaurants/', {
            'service_type': 'delivery',
            'sort': 'cost_low',
            'lat': '19.0760',
            'lng': '72.8777',
            'page_size': 5,
        })
        self.assertEqual(
            response.status_code,
            200,
            msg=f'Expected 200 with lat/lng+sort; got {response.status_code}: {getattr(response, "data", response.content)}',
        )
        self.assertTrue(response.data['results'])
        # cost_low should still put cheapest avg_cost first even when distance is annotated
        self.assertEqual(response.data['results'][0]['slug'], 'pure-veg-kitchen')

    def test_sort_cost_falls_back_to_min_menu_price_when_avg_cost_null(self):
        self.pure_veg.avg_cost_for_two = None
        self.pure_veg.save(update_fields=['avg_cost_for_two'])
        self.expensive.avg_cost_for_two = None
        self.expensive.save(update_fields=['avg_cost_for_two'])

        response = self.client.get('/api/public/restaurants/', {
            'service_type': 'delivery',
            'sort': 'cost_low',
        })
        self.assertEqual(response.status_code, 200)
        slugs = [row['slug'] for row in response.data['results']]
        # Budget snack @120 should beat premium steak @650 when avg_cost is null
        self.assertLess(slugs.index('budget-bites'), slugs.index('premium-place'))

    def test_sort_composes_with_pure_veg_filter(self):
        response = self.client.get('/api/public/restaurants/', {
            'service_type': 'delivery',
            'pure_veg': 'true',
            'sort': 'cost_low',
        })
        self.assertEqual(response.status_code, 200)
        slugs = [row['slug'] for row in response.data['results']]
        self.assertTrue(slugs)
        self.assertEqual(slugs[0], 'pure-veg-kitchen')
        self.assertNotIn('premium-place', slugs)

    def test_nearby_restaurants_returns_distance_and_branch_coords_with_lat_lng(self):
        branch = self.pure_veg.branches.first()
        branch.latitude = Decimal('19.0760')
        branch.longitude = Decimal('72.8777')
        branch.save(update_fields=['latitude', 'longitude'])

        response = self.client.get('/api/public/home/nearby-restaurants/', {
            'lat': '19.0860',
            'lng': '72.8777',
            'limit': 5,
        })
        self.assertEqual(response.status_code, 200)
        row = next(item for item in response.data['results'] if item['slug'] == 'pure-veg-kitchen')
        self.assertIsNotNone(row.get('distance_km'))
        self.assertLess(row['distance_km'], 500)
        self.assertEqual(str(row['branch_latitude']), '19.0760000')
        self.assertEqual(str(row['branch_longitude']), '72.8777000')

    def test_nearby_restaurants_without_branch_coords_returns_null_distance_km(self):
        branch = self.pure_veg.branches.first()
        branch.latitude = None
        branch.longitude = None
        branch.save(update_fields=['latitude', 'longitude'])

        response = self.client.get('/api/public/home/nearby-restaurants/', {
            'lat': '19.0860',
            'lng': '72.8777',
            'limit': 50,
        })
        self.assertEqual(response.status_code, 200)
        slugs = [item['slug'] for item in response.data['results']]
        self.assertIn('pure-veg-kitchen', slugs)
        row = next(item for item in response.data['results'] if item['slug'] == 'pure-veg-kitchen')
        self.assertIsNone(row.get('distance_km'))
        for item in response.data['results']:
            self.assertNotIn(item.get('distance_km'), (9999, 9999.0))

    def test_nearby_restaurants_without_user_coords_omits_distance_km(self):
        response = self.client.get('/api/public/home/nearby-restaurants/', {'limit': 5})
        self.assertEqual(response.status_code, 200)
        for row in response.data['results']:
            self.assertIsNone(row.get('distance_km'))

    def test_nearby_restaurants_include_created_at_for_unrated_badge_logic(self):
        response = self.client.get('/api/public/home/nearby-restaurants/', {'limit': 1})
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data['results'])
        self.assertIn('created_at', response.data['results'][0])

    def test_sort_change_paginates_from_page_one_in_new_order(self):
        """Page 1 under rating must be the top-rated row, not a leftover middle page."""
        page1 = self.client.get('/api/public/restaurants/', {
            'service_type': 'delivery',
            'sort': 'rating',
            'page': 1,
            'page_size': 1,
        })
        self.assertEqual(page1.status_code, 200)
        self.assertEqual(page1.data['results'][0]['slug'], 'high-rated')

        page2 = self.client.get('/api/public/restaurants/', {
            'service_type': 'delivery',
            'sort': 'rating',
            'page': 2,
            'page_size': 1,
        })
        self.assertEqual(page2.status_code, 200)
        self.assertNotEqual(page2.data['results'][0]['slug'], 'high-rated')

        # Switching sort resets ordering for page 1 (API always accepts page=1).
        cost_page1 = self.client.get('/api/public/restaurants/', {
            'service_type': 'delivery',
            'sort': 'cost_low',
            'page': 1,
            'page_size': 1,
        })
        self.assertEqual(cost_page1.status_code, 200)
        self.assertEqual(cost_page1.data['results'][0]['slug'], 'pure-veg-kitchen')


class PureVegQueryIsolationTests(TestCase):
    """Isolate pure_veg query correctness from production data quality issues."""

    def setUp(self):
        self.owner = User.objects.create_user(
            username='pure-veg-isolation-owner',
            email='pure-veg-isolation@test.com',
            password='pass12345',
            role='restaurant_owner',
        )
        hours = {day: {'is_open': True, 'open': '00:00', 'close': '23:59'} for day in [
            'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday',
        ]}
        self.all_veg_restaurant = Restaurant.objects.create(
            owner=self.owner,
            name='All Veg Place',
            slug='all-veg-place',
            is_active=True,
            approval_status='approved',
            service_types=['delivery'],
            city='Mumbai',
            operating_hours=hours,
        )
        self.all_veg_branch = Branch.objects.create(
            restaurant=self.all_veg_restaurant,
            name='Main',
            branch_code='all-veg-main',
            city='Mumbai',
            is_active=True,
            is_primary=True,
            operating_hours=hours,
        )
        self.mixed_restaurant = Restaurant.objects.create(
            owner=self.owner,
            name='One Non Veg Place',
            slug='one-non-veg-place',
            is_active=True,
            approval_status='approved',
            service_types=['delivery'],
            city='Mumbai',
            operating_hours=hours,
        )
        self.mixed_branch = Branch.objects.create(
            restaurant=self.mixed_restaurant,
            name='Main',
            branch_code='one-non-veg-main',
            city='Mumbai',
            is_active=True,
            is_primary=True,
            operating_hours=hours,
        )

        def add_item(branch, name, food_type):
            category = MenuCategory.objects.create(
                branch=branch,
                name='Mains',
                slug=f'{branch.branch_code}-mains',
            )
            create_menu_item_with_tax(
                category=category,
                branch=branch,
                name=name,
                slug=name.lower().replace(' ', '-'),
                base_price='150.00',
                food_type=food_type,
                is_active=True,
                is_available=True,
            )

        add_item(self.all_veg_branch, 'Dal', MenuItem.FoodType.VEG)
        add_item(self.all_veg_branch, 'Roti', MenuItem.FoodType.VEG)
        add_item(self.mixed_branch, 'Paneer', MenuItem.FoodType.VEG)
        add_item(self.mixed_branch, 'Chicken', MenuItem.FoodType.NON_VEG)

    def test_pure_veg_includes_fully_veg_branch(self):
        from public_api.restaurant_filters import filter_branches_pure_veg

        qs = public_branch_queryset().filter(id=self.all_veg_branch.id)
        result = filter_branches_pure_veg(qs)
        self.assertEqual(list(result.values_list('id', flat=True)), [self.all_veg_branch.id])

    def test_pure_veg_includes_mixed_branch_when_it_has_veg_items(self):
        from public_api.restaurant_filters import filter_branches_pure_veg

        qs = public_branch_queryset().filter(id=self.mixed_branch.id)
        result = filter_branches_pure_veg(qs)
        self.assertEqual(list(result.values_list('id', flat=True)), [self.mixed_branch.id])


class PublicRestaurantDiscoveryFilterExtendedTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.owner = User.objects.create_user(
            username='filter-ext-owner',
            email='filter-ext@test.com',
            password='pass12345',
            role='restaurant_owner',
        )
        self.now = timezone.now()
        hours = {day: {'is_open': True, 'open': '00:00', 'close': '23:59'} for day in [
            'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday',
        ]}

        self.pizza_veg = Restaurant.objects.create(
            owner=self.owner,
            name='Pizza Veg Express',
            slug='pizza-veg-express',
            is_active=True,
            approval_status='approved',
            cuisine_types=['Pizza', 'Italian'],
            service_types=['delivery'],
            city='Mumbai',
            operating_hours=hours,
        )
        self.pizza_veg_branch = Branch.objects.create(
            restaurant=self.pizza_veg,
            name='Main',
            branch_code='pizza-veg-express-main',
            city='Mumbai',
            is_active=True,
            is_primary=True,
            operating_hours=hours,
        )
        self.biryani_mixed = Restaurant.objects.create(
            owner=self.owner,
            name='Biryani Hub',
            slug='biryani-hub',
            is_active=True,
            approval_status='approved',
            cuisine_types=['Biryani', 'Indian'],
            service_types=['delivery'],
            city='Mumbai',
            operating_hours=hours,
        )
        self.biryani_branch = Branch.objects.create(
            restaurant=self.biryani_mixed,
            name='Main',
            branch_code='biryani-hub-main',
            city='Mumbai',
            is_active=True,
            is_primary=True,
            operating_hours=hours,
        )

        pizza_cat = MenuCategory.objects.create(
            branch=self.pizza_veg_branch,
            name='Pizza',
            slug='pizza-veg-pizza',
        )
        create_menu_item_with_tax(
            category=pizza_cat,
            branch=self.pizza_veg_branch,
            name='Margherita',
            slug='margherita-clean',
            base_price='199.00',
            food_type=MenuItem.FoodType.VEG,
            is_active=True,
            is_available=True,
        )
        biryani_cat = MenuCategory.objects.create(
            branch=self.biryani_branch,
            name='Biryani',
            slug='biryani-hub-biryani',
        )
        create_menu_item_with_tax(
            category=biryani_cat,
            branch=self.biryani_branch,
            name='Veg Biryani',
            slug='veg-biryani',
            base_price='180.00',
            food_type=MenuItem.FoodType.VEG,
            is_active=True,
            is_available=True,
        )
        create_menu_item_with_tax(
            category=biryani_cat,
            branch=self.biryani_branch,
            name='Chicken Biryani',
            slug='chicken-biryani',
            base_price='220.00',
            food_type=MenuItem.FoodType.NON_VEG,
            is_active=True,
            is_available=True,
        )

        Offer.objects.create(
            restaurant=self.pizza_veg,
            title='Free Delivery',
            code='PIZZAFREE',
            type=Offer.OfferType.FREE_DELIVERY,
            start_date=self.now - timedelta(days=1),
            end_date=self.now + timedelta(days=30),
            is_active=True,
            show_on_page=True,
            service_types=['delivery'],
        )

    def _slugs(self, params):
        response = self.client.get('/api/public/restaurants/', params)
        self.assertEqual(response.status_code, 200)
        return {row['slug'] for row in response.data['results']}

    def test_has_free_delivery_returns_only_branches_with_active_free_delivery_offer(self):
        slugs = self._slugs({'service_type': 'delivery', 'has_free_delivery': 'true'})
        self.assertIn('pizza-veg-express', slugs)
        self.assertNotIn('biryani-hub', slugs)

    def test_has_non_veg_returns_branches_with_non_veg_items(self):
        slugs = self._slugs({'service_type': 'delivery', 'has_non_veg': 'true'})
        self.assertIn('biryani-hub', slugs)
        self.assertNotIn('pizza-veg-express', slugs)

    def test_cuisine_filter_matches_restaurant_cuisine_tags(self):
        slugs = self._slugs({'service_type': 'delivery', 'cuisine': 'Pizza'})
        self.assertIn('pizza-veg-express', slugs)
        self.assertNotIn('biryani-hub', slugs)

    def test_cuisine_filter_supports_or_logic_for_multiple_values(self):
        slugs = self._slugs({'service_type': 'delivery', 'cuisine': 'Pizza,Biryani'})
        self.assertIn('pizza-veg-express', slugs)
        self.assertIn('biryani-hub', slugs)

    def test_combined_pure_veg_cuisine_and_free_delivery_use_and_logic(self):
        slugs = self._slugs({
            'service_type': 'delivery',
            'pure_veg': 'true',
            'cuisine': 'Pizza',
            'has_free_delivery': 'true',
        })
        self.assertEqual(slugs, {'pizza-veg-express'})


class CategoryBrowseListingTests(TestCase):
    """Category browse page must not list branches with an enabled but empty category."""

    def setUp(self):
        self.client = APIClient()
        self.owner = User.objects.create_user(
            username='category-browse-owner',
            email='category-browse@test.com',
            password='pass12345',
            role='restaurant_owner',
        )
        hours = {
            day: {'is_open': True, 'open': '00:00', 'close': '23:59'}
            for day in ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
        }

        from rb.models import FoodCategory

        self.combo_food_category = FoodCategory.objects.create(name='Combo')

        self.empty_branch_restaurant = Restaurant.objects.create(
            owner=self.owner,
            name='Bitess Third Branch',
            slug='bitess-third-branch',
            is_active=True,
            approval_status='approved',
            service_types=['delivery'],
            city='Mumbai',
            operating_hours=hours,
        )
        self.empty_branch = Branch.objects.create(
            restaurant=self.empty_branch_restaurant,
            name='My Third Branch',
            branch_code='bitess-third',
            city='Mumbai',
            is_active=True,
            is_primary=True,
            operating_hours=hours,
        )
        MenuCategory.objects.create(
            branch=self.empty_branch,
            food_category=self.combo_food_category,
            name='Combo',
            slug='bitess-third-combo',
            is_active=True,
        )

        self.stocked_branch_restaurant = Restaurant.objects.create(
            owner=self.owner,
            name='Combo Kitchen',
            slug='combo-kitchen',
            is_active=True,
            approval_status='approved',
            service_types=['delivery'],
            city='Mumbai',
            operating_hours=hours,
        )
        self.stocked_branch = Branch.objects.create(
            restaurant=self.stocked_branch_restaurant,
            name='Main',
            branch_code='combo-kitchen-main',
            city='Mumbai',
            is_active=True,
            is_primary=True,
            operating_hours=hours,
        )
        stocked_combo_category = MenuCategory.objects.create(
            branch=self.stocked_branch,
            food_category=self.combo_food_category,
            name='Combo',
            slug='combo-kitchen-combo',
            is_active=True,
        )
        create_menu_item_with_tax(
            category=stocked_combo_category,
            branch=self.stocked_branch,
            name='Value Meal',
            slug='value-meal',
            base_price='299.00',
            food_type=MenuItem.FoodType.VEG,
            is_active=True,
            is_available=True,
        )

        self.out_of_stock_only_restaurant = Restaurant.objects.create(
            owner=self.owner,
            name='Sold Out Combos',
            slug='sold-out-combos',
            is_active=True,
            approval_status='approved',
            service_types=['delivery'],
            city='Mumbai',
            operating_hours=hours,
        )
        self.out_of_stock_branch = Branch.objects.create(
            restaurant=self.out_of_stock_only_restaurant,
            name='Main',
            branch_code='sold-out-combos-main',
            city='Mumbai',
            is_active=True,
            is_primary=True,
            operating_hours=hours,
        )
        oos_combo_category = MenuCategory.objects.create(
            branch=self.out_of_stock_branch,
            food_category=self.combo_food_category,
            name='Combo',
            slug='sold-out-combo',
            is_active=True,
        )
        create_menu_item_with_tax(
            category=oos_combo_category,
            branch=self.out_of_stock_branch,
            name='Old Combo',
            slug='old-combo',
            base_price='199.00',
            food_type=MenuItem.FoodType.VEG,
            is_active=True,
            is_available=False,
        )

    def _category_listing_slugs(self):
        response = self.client.get('/api/public/restaurants/', {'category': 'Combo', 'page_size': 100})
        self.assertEqual(response.status_code, 200)
        return {row['slug'] for row in response.data['results']}

    def test_empty_enabled_category_branch_excluded_from_category_listing(self):
        slugs = self._category_listing_slugs()
        self.assertNotIn('bitess-third-branch', slugs)

    def test_branch_with_sellable_items_included_in_category_listing(self):
        slugs = self._category_listing_slugs()
        self.assertIn('combo-kitchen', slugs)

    def test_out_of_stock_only_branch_excluded_from_category_listing(self):
        slugs = self._category_listing_slugs()
        self.assertNotIn('sold-out-combos', slugs)

    def test_marquee_includes_category_when_any_branch_has_sellable_items(self):
        from public_api.services import get_public_marquee_categories

        names = {row.name for row in get_public_marquee_categories(limit=50)}
        self.assertIn('Combo', names)


class MarqueeCategoryListingTests(TestCase):
    """Home marquee must hide platform categories with zero sellable inventory everywhere."""

    def setUp(self):
        self.client = APIClient()
        self.owner = User.objects.create_user(
            username='marquee-owner',
            email='marquee-owner@test.com',
            password='pass12345',
            role='restaurant_owner',
        )
        hours = {
            day: {'is_open': True, 'open': '00:00', 'close': '23:59'}
            for day in ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
        }

        from rb.models import FoodCategory

        self.combo_food_category = FoodCategory.objects.create(name='Combo')
        self.burger_food_category = FoodCategory.objects.create(name='Burger')

        restaurant = Restaurant.objects.create(
            owner=self.owner,
            name='Empty Only',
            slug='empty-only',
            is_active=True,
            approval_status='approved',
            service_types=['delivery'],
            city='Mumbai',
            operating_hours=hours,
        )
        branch = Branch.objects.create(
            restaurant=restaurant,
            name='Main',
            branch_code='empty-only-main',
            city='Mumbai',
            is_active=True,
            is_primary=True,
            operating_hours=hours,
        )
        MenuCategory.objects.create(
            branch=branch,
            food_category=self.combo_food_category,
            name='Combo',
            slug='empty-only-combo',
            is_active=True,
        )
        burger_category = MenuCategory.objects.create(
            branch=branch,
            food_category=self.burger_food_category,
            name='Burger',
            slug='empty-only-burger',
            is_active=True,
        )
        create_menu_item_with_tax(
            category=burger_category,
            branch=branch,
            name='Classic Burger',
            slug='classic-burger',
            base_price='149.00',
            food_type=MenuItem.FoodType.VEG,
            is_active=True,
            is_available=True,
        )

    def test_marquee_excludes_category_with_no_sellable_items_anywhere(self):
        from public_api.services import get_public_marquee_categories

        names = {row.name for row in get_public_marquee_categories(limit=50)}
        self.assertNotIn('Combo', names)

    def test_marquee_includes_category_with_sellable_items(self):
        from public_api.services import get_public_marquee_categories

        names = {row.name for row in get_public_marquee_categories(limit=50)}
        self.assertIn('Burger', names)

    def test_marquee_api_endpoint_reflects_sellable_inventory(self):
        response = self.client.get('/api/public/home/marquee-categories/', {'limit': 50})
        self.assertEqual(response.status_code, 200)
        names = {row['name'] for row in response.data['results']}
        self.assertNotIn('Combo', names)
        self.assertIn('Burger', names)
