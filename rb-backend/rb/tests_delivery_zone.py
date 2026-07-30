import uuid
from decimal import Decimal

from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from menu.models import MenuCategory, MenuItem
from rb.delivery_zone_services import (
    DEFAULT_DELIVERY_RADIUS_KM,
    haversine_distance_km,
    validate_delivery_address_zone,
)
from rb.models import Branch, CustomerAddress, Restaurant
from rb.order_models import Cart, CartItem
from rb.test_utils.tax_fixtures import create_menu_item_with_tax

User = get_user_model()

# Mumbai CBD reference point for radius tests
MUMBAI_LAT = Decimal('19.0760000')
MUMBAI_LNG = Decimal('72.8777000')
NEARBY_LAT = Decimal('19.0820000')
NEARBY_LNG = Decimal('72.8777000')
MID_LAT = Decimal('19.1300000')
MID_LNG = Decimal('72.8777000')
FAR_LAT = Decimal('19.2000000')
FAR_LNG = Decimal('72.8777000')


class DeliveryZoneServiceTests(APITestCase):
    def setUp(self):
        owner = User.objects.create_user(
            username='zone_owner',
            email='zone_owner@test.com',
            password='pass12345',
            role='restaurant_owner',
        )
        self.restaurant = Restaurant.objects.create(
            owner=owner,
            name='Zone Kitchen',
            slug='zone-kitchen',
            city='Mumbai',
            is_active=True,
            approval_status='approved',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='zone-main',
            city='Mumbai',
            is_active=True,
            is_primary=True,
        )

    def test_matching_city_passes(self):
        address = CustomerAddress(city='Mumbai')
        self.assertIsNone(
            validate_delivery_address_zone(address, self.branch, self.restaurant),
        )

    def test_mismatched_city_rejected(self):
        address = CustomerAddress(city='Delhi')
        self.assertEqual(
            validate_delivery_address_zone(address, self.branch, self.restaurant),
            'This restaurant does not deliver to your address city.',
        )

    def test_ahmedabad_locality_city_matches_parent_city(self):
        self.restaurant.city = 'Ahmedabad'
        self.branch.city = 'Ahmedabad'
        address = CustomerAddress(city='Sarkhej', area='Makarba')
        self.assertIsNone(
            validate_delivery_address_zone(address, self.branch, self.restaurant),
        )

    def test_ahmedabad_area_token_matches_when_city_is_locality(self):
        self.restaurant.city = 'Ahmedabad'
        self.branch.city = 'Ahmedabad'
        address = CustomerAddress(city='Sarkhej', area='Makarba')
        # Even if area alone carries the locality signal, city alias still passes.
        self.assertIsNone(
            validate_delivery_address_zone(address, self.branch, self.restaurant),
        )

    def test_vadodara_still_rejected_for_ahmedabad_restaurant(self):
        self.restaurant.city = 'Ahmedabad'
        self.branch.city = 'Ahmedabad'
        address = CustomerAddress(city='Vadodara', area='Makarpura')
        self.assertEqual(
            validate_delivery_address_zone(address, self.branch, self.restaurant),
            'This restaurant does not deliver to your address city.',
        )

    def test_within_radius_still_requires_city_match(self):
        self.branch.latitude = MUMBAI_LAT
        self.branch.longitude = MUMBAI_LNG
        self.branch.delivery_radius_km = 7
        self.branch.save(update_fields=['latitude', 'longitude', 'delivery_radius_km'])

        address = CustomerAddress(
            city='Thane',
            latitude=NEARBY_LAT,
            longitude=NEARBY_LNG,
        )
        self.assertEqual(
            validate_delivery_address_zone(address, self.branch, self.restaurant),
            'This restaurant does not deliver to your address city.',
        )

    def test_within_radius_and_matching_city_passes(self):
        self.branch.latitude = MUMBAI_LAT
        self.branch.longitude = MUMBAI_LNG
        self.branch.delivery_radius_km = 7
        self.branch.save(update_fields=['latitude', 'longitude', 'delivery_radius_km'])

        address = CustomerAddress(
            city='Mumbai',
            latitude=NEARBY_LAT,
            longitude=NEARBY_LNG,
        )
        self.assertIsNone(
            validate_delivery_address_zone(address, self.branch, self.restaurant),
        )

    def test_blank_branch_and_restaurant_city_rejects(self):
        self.branch.city = ''
        self.restaurant.city = ''
        address = CustomerAddress(city='Mumbai')
        self.assertEqual(
            validate_delivery_address_zone(address, self.branch, self.restaurant),
            'This restaurant has not configured a delivery city. Delivery is unavailable.',
        )

    def test_outside_radius_rejected(self):
        self.branch.latitude = MUMBAI_LAT
        self.branch.longitude = MUMBAI_LNG
        self.branch.delivery_radius_km = 7
        self.branch.save(update_fields=['latitude', 'longitude', 'delivery_radius_km'])

        address = CustomerAddress(
            city='Mumbai',
            latitude=FAR_LAT,
            longitude=FAR_LNG,
        )
        distance = haversine_distance_km(
            float(MUMBAI_LAT),
            float(MUMBAI_LNG),
            float(FAR_LAT),
            float(FAR_LNG),
        )
        self.assertGreater(distance, 7)
        self.assertEqual(
            validate_delivery_address_zone(address, self.branch, self.restaurant),
            'This restaurant does not deliver to your address.',
        )

    def test_branch_without_coordinates_falls_back_to_city_match(self):
        address = CustomerAddress(city='Delhi', latitude=FAR_LAT, longitude=FAR_LNG)
        self.assertEqual(
            validate_delivery_address_zone(address, self.branch, self.restaurant),
            'This restaurant does not deliver to your address city.',
        )

    def test_branch_radius_defaults_to_restaurant_then_constant(self):
        self.branch.latitude = MUMBAI_LAT
        self.branch.longitude = MUMBAI_LNG
        self.branch.save(update_fields=['latitude', 'longitude'])

        self.restaurant.delivery_radius_km = 5
        self.restaurant.save(update_fields=['delivery_radius_km'])

        address = CustomerAddress(
            city='Mumbai',
            latitude=MID_LAT,
            longitude=MID_LNG,
        )
        distance = haversine_distance_km(
            float(MUMBAI_LAT),
            float(MUMBAI_LNG),
            float(MID_LAT),
            float(MID_LNG),
        )
        self.assertGreater(distance, 5)
        self.assertLessEqual(distance, DEFAULT_DELIVERY_RADIUS_KM)
        self.assertEqual(
            validate_delivery_address_zone(address, self.branch, self.restaurant),
            'This restaurant does not deliver to your address.',
        )


class DeliveryZoneCheckoutTests(APITestCase):
    def setUp(self):
        owner = User.objects.create_user(
            username='zone_checkout_owner',
            email='zone_checkout_owner@test.com',
            password='pass12345',
            role='restaurant_owner',
        )
        self.customer = User.objects.create_user(
            username='zone_checkout_customer',
            email='zone_checkout_customer@test.com',
            password='pass12345',
            role='customer',
        )
        self.restaurant = Restaurant.objects.create(
            owner=owner,
            name='Zone Checkout Kitchen',
            slug='zone-checkout-kitchen',
            city='Mumbai',
            is_active=True,
            approval_status='approved',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='zone-checkout-main',
            city='Mumbai',
            is_active=True,
            is_primary=True,
        )
        category = MenuCategory.objects.create(branch=self.branch, name='Mains')
        self.menu_item = create_menu_item_with_tax(
            category=category,
            branch=self.branch,
            name='Zone Burger',
            base_price=Decimal('150.00'),
            is_available=True,
            is_active=True,
        )
        self.address = CustomerAddress.objects.create(
            user=self.customer,
            label='home',
            house_no='1',
            area='Test',
            city='Delhi',
            state='Delhi',
            pincode='110001',
            is_default=True,
        )
        cart = Cart.objects.create(user=self.customer, branch=self.branch, service_type='delivery')
        CartItem.objects.create(cart=cart, menu_item=self.menu_item, quantity=1)

        token = RefreshToken.for_user(self.customer)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')

    def test_place_order_rejects_out_of_city_delivery_address(self):
        response = self.client.post(
            '/api/orders/place/',
            {
                'idempotency_key': str(uuid.uuid4()),
                'service_type': 'delivery',
                'payment_method': 'cash',
                'delivery_address_id': self.address.id,
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        payload = response.data
        if isinstance(payload, dict) and payload.get('error'):
            self.assertIn('delivery_address_id', str(payload['error']))
        else:
            self.assertIn('delivery_address_id', payload)

    def test_place_order_rejects_outside_radius_when_branch_has_coordinates(self):
        self.branch.latitude = MUMBAI_LAT
        self.branch.longitude = MUMBAI_LNG
        self.branch.delivery_radius_km = 7
        self.branch.save(update_fields=['latitude', 'longitude', 'delivery_radius_km'])

        self.address.city = 'Mumbai'
        self.address.latitude = FAR_LAT
        self.address.longitude = FAR_LNG
        self.address.save(update_fields=['city', 'latitude', 'longitude'])

        response = self.client.post(
            '/api/orders/place/',
            {
                'idempotency_key': str(uuid.uuid4()),
                'service_type': 'delivery',
                'payment_method': 'cash',
                'delivery_address_id': self.address.id,
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        payload = response.data
        if isinstance(payload, dict) and payload.get('error'):
            self.assertIn('delivery_address_id', str(payload['error']))
            self.assertIn('does not deliver to your address', str(payload['error']).lower())
        else:
            self.assertIn('delivery_address_id', payload)
            self.assertIn(
                'does not deliver to your address',
                str(payload['delivery_address_id']).lower(),
            )

    def test_place_order_accepts_within_radius(self):
        self.branch.latitude = MUMBAI_LAT
        self.branch.longitude = MUMBAI_LNG
        self.branch.delivery_radius_km = 7
        self.branch.save(update_fields=['latitude', 'longitude', 'delivery_radius_km'])

        self.address.city = 'Mumbai'
        self.address.latitude = NEARBY_LAT
        self.address.longitude = NEARBY_LNG
        self.address.save(update_fields=['city', 'latitude', 'longitude'])

        response = self.client.post(
            '/api/orders/place/',
            {
                'idempotency_key': str(uuid.uuid4()),
                'service_type': 'delivery',
                'payment_method': 'cash',
                'delivery_address_id': self.address.id,
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)


class WalkInProximityTests(APITestCase):
    def setUp(self):
        from rb.delivery_zone_services import validate_walkin_proximity

        self.validate = validate_walkin_proximity
        owner = User.objects.create_user(
            username='walkin_zone_owner',
            email='walkin_zone_owner@test.com',
            password='pass12345',
            role='restaurant_owner',
        )
        self.restaurant = Restaurant.objects.create(
            owner=owner,
            name='WalkIn Zone Kitchen',
            slug='walkin-zone-kitchen',
            city='Mumbai',
            is_active=True,
            approval_status='approved',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='walkin-zone-main',
            city='Mumbai',
            is_active=True,
            is_primary=True,
            latitude=MUMBAI_LAT,
            longitude=MUMBAI_LNG,
            delivery_radius_km=7,
        )

    def test_within_radius_passes(self):
        self.assertIsNone(
            self.validate(
                branch=self.branch,
                restaurant=self.restaurant,
                latitude=float(NEARBY_LAT),
                longitude=float(NEARBY_LNG),
            ),
        )

    def test_outside_radius_rejected(self):
        err = self.validate(
            branch=self.branch,
            restaurant=self.restaurant,
            latitude=float(FAR_LAT),
            longitude=float(FAR_LNG),
        )
        self.assertIsNotNone(err)
        self.assertIn('restaurant radius', err.lower())
        self.assertIn('7 km', err)

    def test_missing_guest_coords_rejected(self):
        err = self.validate(
            branch=self.branch,
            restaurant=self.restaurant,
            latitude=None,
            longitude=None,
        )
        self.assertIn('Location is required', err)

    def test_join_api_rejects_far_guest(self):
        response = self.client.post(
            f'/api/walkin/{self.branch.id}/join/',
            {
                'guest_name': 'Far Guest',
                'guest_phone': '9876543210',
                'party_size': 2,
                'guest_latitude': float(FAR_LAT),
                'guest_longitude': float(FAR_LNG),
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_join_api_accepts_nearby_guest(self):
        response = self.client.post(
            f'/api/walkin/{self.branch.id}/join/',
            {
                'guest_name': 'Near Guest',
                'guest_phone': '9876543210',
                'party_size': 2,
                'guest_latitude': float(NEARBY_LAT),
                'guest_longitude': float(NEARBY_LNG),
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
