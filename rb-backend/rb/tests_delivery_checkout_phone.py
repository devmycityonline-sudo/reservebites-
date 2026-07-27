import uuid
from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from menu.models import MenuCategory, MenuItem
from rb.models import Branch, CustomerAddress, Restaurant
from rb.order_models import Cart, CartItem, Order
from rb.tax_models import TaxCategory, TaxCategoryVersion

User = get_user_model()


class DeliveryCheckoutPhoneRequiredTests(APITestCase):
    def setUp(self):
        now = timezone.now()
        owner = User.objects.create_user(
            username='del_phone_owner',
            email='del_phone_owner@test.com',
            password='pass12345',
            role='restaurant_owner',
        )
        self.customer = User.objects.create_user(
            username='del_phone_customer',
            email='del_phone_customer@test.com',
            password='pass12345',
            role='customer',
            phone='',
        )
        restaurant = Restaurant.objects.create(
            owner=owner,
            name='Phone Gate Kitchen',
            slug='phone-gate-kitchen',
            city='Ahmedabad',
            is_active=True,
            approval_status='approved',
            gst_number='24AAAAA0000A1Z5',
            state='Gujarat',
        )
        self.branch = Branch.objects.create(
            restaurant=restaurant,
            name='Main',
            branch_code='phone-gate-main',
            city='Ahmedabad',
            is_active=True,
            is_primary=True,
            state='Gujarat',
        )
        food = TaxCategory.objects.create(
            name='Food 5% Phone Gate',
            hsn_sac_code='996331',
            applies_to='food',
            is_active=True,
        )
        delivery_cat = TaxCategory.objects.create(
            name='Delivery Phone Gate',
            hsn_sac_code='996511',
            applies_to='delivery',
            is_active=True,
            is_system=True,
        )
        for cat, cgst, sgst, igst in (
            (food, '2.50', '2.50', '5.00'),
            (delivery_cat, '9.00', '9.00', '18.00'),
        ):
            TaxCategoryVersion.objects.create(
                tax_category=cat,
                cgst_percent=Decimal(cgst),
                sgst_percent=Decimal(sgst),
                igst_percent=Decimal(igst),
                cess_percent=Decimal('0'),
                effective_from=now - timedelta(days=1),
            )
        category = MenuCategory.objects.create(branch=self.branch, name='Mains')
        item = MenuItem.objects.create(
            category=category,
            branch=self.branch,
            name='Phone Gate Bowl',
            base_price=Decimal('200.00'),
            is_available=True,
            is_active=True,
            tax_category=food,
            tax_category_locked=True,
        )
        self.address = CustomerAddress.objects.create(
            user=self.customer,
            label='home',
            house_no='12B',
            building='MG Road',
            area='Vastrapur',
            city='Ahmedabad',
            state='Gujarat',
            pincode='380015',
            is_default=True,
        )
        cart = Cart.objects.create(user=self.customer, branch=self.branch, service_type='delivery')
        CartItem.objects.create(cart=cart, menu_item=item, quantity=1)
        token = RefreshToken.for_user(self.customer)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')

    def test_delivery_place_rejects_missing_phone(self):
        response = self.client.post(
            '/api/orders/place/',
            {
                'idempotency_key': str(uuid.uuid4()),
                'service_type': 'delivery',
                'payment_method': 'cod',
                'delivery_address_id': self.address.id,
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('phone', str(response.data).lower())
        self.assertFalse(Order.objects.filter(user=self.customer).exists())

    def test_dine_in_allows_missing_phone(self):
        cart = Cart.objects.get(user=self.customer)
        cart.service_type = 'dine_in'
        cart.save(update_fields=['service_type', 'updated_at'])
        response = self.client.post(
            '/api/orders/place/',
            {
                'idempotency_key': str(uuid.uuid4()),
                'service_type': 'dine_in',
                'payment_method': 'cod',
                'table_number': 'T1',
            },
            format='json',
        )
        # May succeed or fail for unrelated reasons; must not fail on phone.
        if response.status_code == status.HTTP_400_BAD_REQUEST:
            self.assertNotIn('phone', str(response.data).lower())

    def test_delivery_place_succeeds_with_phone(self):
        self.customer.phone = '9876543210'
        self.customer.save(update_fields=['phone'])
        response = self.client.post(
            '/api/orders/place/',
            {
                'idempotency_key': str(uuid.uuid4()),
                'service_type': 'delivery',
                'payment_method': 'cod',
                'delivery_address_id': self.address.id,
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertTrue(Order.objects.filter(user=self.customer).exists())

    def test_delivery_upi_initiate_rejects_missing_phone(self):
        response = self.client.post(
            '/api/checkout/payments/initiate/',
            {
                'idempotency_key': str(uuid.uuid4()),
                'service_type': 'delivery',
                'payment_method': 'upi',
                'delivery_address_id': self.address.id,
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('phone', str(response.data).lower())
