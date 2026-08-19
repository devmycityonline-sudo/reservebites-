from django.contrib.auth import get_user_model
from django.db import connection
from django.test import TestCase
from rest_framework.test import APIClient

from menu.models import MenuCategory, MenuItem
from public_api.search import (
    build_boolean_fulltext_query,
    filter_branches_by_search,
    order_branches_by_search_relevance,
    search_sql_uses_fulltext,
)
from public_api.services import apply_public_restaurant_filters, public_branch_queryset
from rb.models import Branch, Restaurant
from rb.test_utils.tax_fixtures import create_menu_item_with_tax

User = get_user_model()


class PublicSearchTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.owner = User.objects.create_user(
            username='search-owner',
            email='search-owner@test.com',
            password='pass12345',
            role='restaurant_owner',
        )
        self.italian_place = Restaurant.objects.create(
            owner=self.owner,
            name='Trattoria Roma',
            slug='trattoria-roma',
            is_active=True,
            approval_status='approved',
            cuisine_types=['Italian', 'Continental'],
            city='Mumbai',
            locality='Bandra',
        )
        self.italian_branch = Branch.objects.create(
            restaurant=self.italian_place,
            name='Bandra Outlet',
            branch_code='trattoria-bandra',
            city='Mumbai',
            is_active=True,
            is_primary=True,
        )
        self.category = MenuCategory.objects.create(
            branch=self.italian_branch,
            name='Pizzas',
            slug='pizzas',
            is_active=True,
            is_disabled_by_admin=False,
        )
        self.margherita = create_menu_item_with_tax(
            category=self.category,
            branch=self.italian_branch,
            name='Margherita Pizza',
            slug='margherita-pizza',
            description='Classic cheese pizza with basil',
            tags=['veg', 'classic'],
            base_price='299.00',
            is_active=True,
            is_available=True,
        )
        self.other_restaurant = Restaurant.objects.create(
            owner=self.owner,
            name='Spice Garden',
            slug='spice-garden-search',
            is_active=True,
            approval_status='approved',
            cuisine_types=['North Indian'],
            city='Mumbai',
        )
        self.other_branch = Branch.objects.create(
            restaurant=self.other_restaurant,
            name='Main Branch',
            branch_code='spice-garden-main',
            city='Mumbai',
            is_active=True,
            is_primary=True,
        )

    def test_exact_restaurant_name_search_still_works(self):
        response = self.client.get('/api/public/restaurants/', {'search': 'Spice Garden'})
        self.assertEqual(response.status_code, 200)
        slugs = {row['slug'] for row in response.data['results']}
        self.assertIn('spice-garden-search', slugs)

    def test_dish_search_returns_restaurant_with_matching_menu_item(self):
        response = self.client.get('/api/public/restaurants/', {'search': 'margherita'})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['total'], 1)
        row = response.data['results'][0]
        self.assertEqual(row['slug'], 'trattoria-roma')
        self.assertIsNotNone(row.get('search_match'))
        self.assertIn('dish', row['search_match']['match_types'])
        self.assertEqual(row['search_match']['matched_menu_items'][0]['name'], 'Margherita Pizza')

    def test_typo_search_finds_near_miss_menu_item(self):
        response = self.client.get('/api/public/restaurants/', {'search': 'margrita'})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['total'], 1)
        row = response.data['results'][0]
        self.assertEqual(row['slug'], 'trattoria-roma')
        self.assertIn('fuzzy_dish', row['search_match']['match_types'])

    def test_pizza_synonym_matches_italian_tagged_restaurant(self):
        response = self.client.get('/api/public/restaurants/', {'search': 'pizza'})
        self.assertEqual(response.status_code, 200)
        slugs = {row['slug'] for row in response.data['results']}
        self.assertIn('trattoria-roma', slugs)

    def test_fulltext_query_is_used_for_three_char_terms(self):
        ft_query = build_boolean_fulltext_query('margherita')
        self.assertTrue(ft_query)

        qs = filter_branches_by_search(public_branch_queryset(), 'margherita')
        sql = str(qs.query)
        self.assertTrue(search_sql_uses_fulltext(sql))

    def test_fulltext_indexes_exist(self):
        with connection.cursor() as cursor:
            cursor.execute("SHOW INDEX FROM restaurants WHERE Key_name = 'ft_restaurants_name_locality'")
            self.assertTrue(cursor.fetchone())
            cursor.execute("SHOW INDEX FROM branches WHERE Key_name = 'ft_branches_name'")
            self.assertTrue(cursor.fetchone())
            cursor.execute("SHOW INDEX FROM menu_items WHERE Key_name = 'ft_menu_items_name_desc'")
            self.assertTrue(cursor.fetchone())
            cursor.execute("SHOW INDEX FROM menu_items WHERE Key_name = 'idx_menu_items_name'")
            self.assertTrue(cursor.fetchone())

    def test_inactive_menu_items_do_not_match(self):
        self.margherita.is_available = False
        self.margherita.save(update_fields=['is_available'])

        response = self.client.get('/api/public/restaurants/', {'search': 'margherita'})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['total'], 0)

    def test_apply_public_restaurant_filters_composes_with_review_annotations(self):
        qs = apply_public_restaurant_filters(public_branch_queryset(), {'search': 'margherita'})
        self.assertEqual(qs.count(), 1)
        branch = qs.first()
        self.assertTrue(hasattr(branch, 'review_avg'))
        self.assertTrue(hasattr(branch, 'review_count'))

    def test_menu_item_search_returns_dish_without_restaurant_name_match(self):
        """Dish-only search: term matches menu item name, not any restaurant name."""
        xyzzy_category = MenuCategory.objects.create(
            branch=self.other_branch,
            name='Beverages',
            slug='beverages',
            is_active=True,
            is_disabled_by_admin=False,
        )
        create_menu_item_with_tax(
            category=xyzzy_category,
            branch=self.other_branch,
            name='MARBella Smoothie',
            slug='marbella-smoothie',
            description='Fruit blend',
            base_price='149.00',
            food_type='veg',
            is_active=True,
            is_available=True,
        )

        response = self.client.get('/api/public/menu-items/search/', {'q': 'MAR'})
        self.assertEqual(response.status_code, 200)
        self.assertGreaterEqual(response.data['total'], 1)

        marbella = next(
            (row for row in response.data['results'] if row['name'] == 'MARBella Smoothie'),
            None,
        )
        self.assertIsNotNone(marbella)
        self.assertEqual(marbella['restaurant_slug'], 'spice-garden-search')
        self.assertEqual(marbella['branch_id'], self.other_branch.id)
        self.assertEqual(marbella['food_type'], 'veg')
        self.assertEqual(marbella['price'], '149.00')
        self.assertFalse(marbella['needs_customization'])

    def test_menu_item_search_marks_customizable_items(self):
        from menu.models import MenuItemVariant

        MenuItemVariant.objects.create(
            item=self.margherita,
            name='Large',
            price='399.00',
            is_default=False,
            is_active=True,
        )

        response = self.client.get('/api/public/menu-items/search/', {'q': 'margherita'})
        self.assertEqual(response.status_code, 200)
        row = next(item for item in response.data['results'] if item['name'] == 'Margherita Pizza')
        self.assertTrue(row['needs_customization'])
        self.assertEqual(row['price'], '299.00')
        self.assertFalse(row['price_from'])

    def test_menu_item_search_uses_cheapest_variant_when_base_price_zero(self):
        from menu.models import MenuItemVariant

        variant_item = create_menu_item_with_tax(
            category=self.category,
            branch=self.italian_branch,
            name='Variant Margherita',
            slug='variant-margherita',
            description='Cheese pizza with size options',
            base_price='0',
            is_active=True,
            is_available=True,
        )
        MenuItemVariant.objects.create(
            item=variant_item,
            name='Regular',
            price='199.00',
            is_default=True,
            is_active=True,
        )
        MenuItemVariant.objects.create(
            item=variant_item,
            name='Large',
            price='249.00',
            is_default=False,
            is_active=True,
        )

        response = self.client.get('/api/public/menu-items/search/', {'q': 'variant margherita'})
        self.assertEqual(response.status_code, 200)
        row = next(
            item for item in response.data['results'] if item['name'] == 'Variant Margherita'
        )
        self.assertEqual(row['price'], '199.00')
        self.assertTrue(row['price_from'])
        self.assertTrue(row['needs_customization'])

    def test_menu_item_search_excludes_unavailable_items(self):
        self.margherita.is_available = False
        self.margherita.save(update_fields=['is_available'])

        response = self.client.get('/api/public/menu-items/search/', {'q': 'margherita'})
        self.assertEqual(response.status_code, 200)
        names = {row['name'] for row in response.data['results']}
        self.assertNotIn('Margherita Pizza', names)

    def test_exact_restaurant_name_ranks_before_partial_match(self):
        partial = Restaurant.objects.create(
            owner=self.owner,
            name='Spice Garden Corner',
            slug='spice-garden-corner',
            is_active=True,
            approval_status='approved',
            city='Mumbai',
        )
        Branch.objects.create(
            restaurant=partial,
            name='Corner Branch',
            branch_code='spice-garden-corner-main',
            city='Mumbai',
            is_active=True,
            is_primary=True,
        )

        qs = public_branch_queryset().filter(
            restaurant__slug__in=['spice-garden-search', 'spice-garden-corner'],
        )
        ordered = list(order_branches_by_search_relevance(qs, 'Spice Garden'))
        ranks = {branch.restaurant.slug: branch.search_rank for branch in ordered}
        self.assertGreater(ranks['spice-garden-search'], ranks['spice-garden-corner'])

    def test_api_search_preserves_relevance_rank_over_alphabetical(self):
        """sort=relevance must keep -search_rank (not overwrite with name A→Z)."""
        from public_api.restaurant_filters import apply_public_restaurant_sort

        partial = Restaurant.objects.create(
            owner=self.owner,
            name='Spice Garden Corner',
            slug='spice-garden-corner-api',
            is_active=True,
            approval_status='approved',
            city='Mumbai',
        )
        Branch.objects.create(
            restaurant=partial,
            name='AAA Alphabetically First Branch',
            branch_code='spice-garden-corner-api',
            city='Mumbai',
            is_active=True,
            is_primary=True,
        )
        qs = public_branch_queryset().filter(
            restaurant__slug__in=['spice-garden-search', 'spice-garden-corner-api'],
        )
        ranked = order_branches_by_search_relevance(qs, 'Spice Garden')
        # Alphabetical would put AAA branch / Corner first; relevance must not.
        ordered = list(apply_public_restaurant_sort(ranked, 'relevance', has_search=True))
        ordered_slugs = [branch.restaurant.slug for branch in ordered]
        self.assertEqual(ordered_slugs[0], 'spice-garden-search')
        self.assertIn('spice-garden-corner-api', ordered_slugs)

    def test_empty_search_defaults_to_rating_not_name_dump(self):
        from rb.order_models import RestaurantReview

        reviewer = User.objects.create_user(
            username='rank-reviewer',
            email='rank-reviewer@test.com',
            password='pass12345',
            role='customer',
        )
        RestaurantReview.objects.create(
            restaurant=self.other_restaurant,
            branch=self.other_branch,
            customer=reviewer,
            rating=5,
            comment='Great',
        )
        RestaurantReview.objects.create(
            restaurant=self.italian_place,
            branch=self.italian_branch,
            customer=reviewer,
            rating=2,
            comment='Ok',
        )
        qs = apply_public_restaurant_filters(
            public_branch_queryset().filter(
                restaurant__slug__in=['spice-garden-search', 'trattoria-roma'],
            ),
            {'sort': 'relevance'},
        )
        ordered = list(qs)
        self.assertEqual(ordered[0].restaurant.slug, 'spice-garden-search')

    def test_distance_orders_closer_branches_first_without_search(self):
        from django.db import connection

        table = Branch._meta.db_table
        with connection.cursor() as cursor:
            cursor.execute(f'SHOW COLUMNS FROM `{table}` LIKE %s', ['latitude'])
            self.assertTrue(
                cursor.fetchone(),
                'Branch.latitude column missing — apply rb.0071_branch_delivery_geofence',
            )
            cursor.execute(f'SHOW COLUMNS FROM `{table}` LIKE %s', ['longitude'])
            self.assertTrue(
                cursor.fetchone(),
                'Branch.longitude column missing — apply rb.0071_branch_delivery_geofence',
            )

        self.italian_branch.latitude = '19.0600000'
        self.italian_branch.longitude = '72.8300000'
        self.italian_branch.save(update_fields=['latitude', 'longitude'])
        self.other_branch.latitude = '19.2000000'
        self.other_branch.longitude = '72.9000000'
        self.other_branch.save(update_fields=['latitude', 'longitude'])

        qs = apply_public_restaurant_filters(
            public_branch_queryset().filter(
                restaurant__slug__in=['spice-garden-search', 'trattoria-roma'],
            ),
            {'sort': 'relevance', 'lat': '19.061', 'lng': '72.831'},
        )
        ordered = list(qs)

        self.assertEqual(ordered[0].restaurant.slug, 'trattoria-roma')

    def test_dish_search_multi_word_and_pure_veg(self):
        self.margherita.food_type = MenuItem.FoodType.VEG
        self.margherita.save(update_fields=['food_type'])
        chicken = create_menu_item_with_tax(
            category=self.category,
            branch=self.italian_branch,
            name='Chicken Pizza',
            slug='chicken-pizza',
            description='Non veg pizza',
            base_price='349.00',
            food_type=MenuItem.FoodType.NON_VEG,
            is_active=True,
            is_available=True,
        )
        response = self.client.get(
            '/api/public/menu-items/search/',
            {'q': 'margherita pizza'},
        )
        self.assertEqual(response.status_code, 200)
        names = [row['name'] for row in response.data['results']]
        self.assertIn('Margherita Pizza', names)

        veg_only = self.client.get(
            '/api/public/menu-items/search/',
            {'q': 'pizza', 'pure_veg': 'true'},
        )
        self.assertEqual(veg_only.status_code, 200)
        veg_names = {row['name'] for row in veg_only.data['results']}
        self.assertIn('Margherita Pizza', veg_names)
        self.assertNotIn(chicken.name, veg_names)

    def test_dish_search_fuzzy_typo(self):
        response = self.client.get(
            '/api/public/menu-items/search/',
            {'q': 'margheritta'},
        )
        self.assertEqual(response.status_code, 200)
        names = {row['name'] for row in response.data['results']}
        self.assertIn('Margherita Pizza', names)
