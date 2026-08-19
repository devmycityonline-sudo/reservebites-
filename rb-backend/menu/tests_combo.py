from decimal import Decimal

from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APIClient, APITestCase

from menu.models import MenuCategory, MenuComboComponent, MenuItem
from rb.customer_serializers import AddToCartSerializer, PlaceOrderSerializer
from rb.models import Branch, Restaurant, User
from rb.order_models import Cart, Order, OrderItem
from rb.test_utils.tax_fixtures import create_menu_item_with_tax

UserModel = get_user_model()


class ComboMenuTestMixin:
    def setUpBranchMenu(self):
        self.owner = UserModel.objects.create_user(
            username='combo-owner',
            email='combo-owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
            full_name='Combo Owner',
        )
        self.customer = UserModel.objects.create_user(
            username='combo-customer',
            email='combo-customer@example.com',
            password='pass12345',
            role=User.Role.CUSTOMER,
            full_name='Combo Customer',
        )
        self.restaurant = Restaurant.objects.create(
            name='Combo Place',
            owner=self.owner,
            is_active=True,
            approval_status=Restaurant.ApprovalStatus.APPROVED,
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='combo-main',
            is_active=True,
            accepts_takeaway=True,
        )
        self.category = MenuCategory.objects.create(branch=self.branch, name='Meals')
        self.burger = create_menu_item_with_tax(
            category=self.category,
            branch=self.branch,
            name='Burger',
            base_price=Decimal('120.00'),
            is_active=True,
            is_available=True,
        )
        self.fries = create_menu_item_with_tax(
            category=self.category,
            branch=self.branch,
            name='Fries',
            base_price=Decimal('60.00'),
            is_active=True,
            is_available=True,
        )

    def _create_combo(self, *, discount_percent=Decimal('0')):
        combo = create_menu_item_with_tax(
            category=self.category,
            branch=self.branch,
            name='Combo Meal',
            item_type=MenuItem.ItemType.COMBO,
            base_price=Decimal('0'),
            discount_percent=discount_percent,
            is_active=True,
            is_available=True,
        )
        MenuComboComponent.objects.create(
            combo_item=combo,
            component_item=self.burger,
            quantity=1,
            sort_order=0,
        )
        MenuComboComponent.objects.create(
            combo_item=combo,
            component_item=self.fries,
            quantity=1,
            sort_order=1,
        )
        combo.base_price = Decimal('180.00')
        combo.save(update_fields=['base_price'])
        return combo


class ComboCreationValidationTests(ComboMenuTestMixin, APITestCase):
    def setUp(self):
        self.setUpBranchMenu()
        self.client = APIClient()
        self.client.force_authenticate(user=self.owner)

    def test_create_combo_via_api(self):
        response = self.client.post(
            f'/api/menu/branches/{self.branch.id}/items/',
            {
                'category': self.category.id,
                'name': 'Lunch Combo',
                'description': 'Burger + Fries',
                'food_type': 'veg',
                'item_type': 'combo',
                'discount_percent': '10',
                'is_available': True,
                'is_active': True,
                'components': [
                    {'component_item': self.burger.id, 'quantity': 1},
                    {'component_item': self.fries.id, 'quantity': 1},
                ],
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        data = response.data['data']
        self.assertEqual(data['item_type'], 'combo')
        self.assertEqual(data['base_price'], '180.00')
        self.assertEqual(data['discounted_price'], '162.00')
        self.assertEqual(len(data['combo_components']), 2)

    def test_reject_nested_combo_component(self):
        combo = self._create_combo()
        response = self.client.post(
            f'/api/menu/branches/{self.branch.id}/items/',
            {
                'category': self.category.id,
                'name': 'Invalid Combo',
                'food_type': 'veg',
                'item_type': 'combo',
                'components': [{'component_item': combo.id, 'quantity': 1}],
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_validate_combo_component_rejects_explicit_zero_quantity(self):
        from menu.combo_services import validate_combo_component_rows

        with self.assertRaises(ValueError) as ctx:
            validate_combo_component_rows(
                branch_id=self.branch.id,
                components_data=[{'component_item': self.burger.id, 'quantity': 0}],
            )
        self.assertIn('must be at least 1', str(ctx.exception))
        self.assertIn('0', str(ctx.exception))


class ComboCartAndOrderTests(ComboMenuTestMixin, APITestCase):
    def setUp(self):
        self.setUpBranchMenu()
        self.combo = self._create_combo()

    def test_cart_rejects_combo_when_component_unavailable(self):
        self.fries.is_available = False
        self.fries.save(update_fields=['is_available'])

        serializer = AddToCartSerializer(
            data={
                'branch_id': self.branch.id,
                'menu_item_id': self.combo.id,
                'quantity': 1,
                'service_type': 'takeaway',
            }
        )
        self.assertFalse(serializer.is_valid())
        self.assertIn('menu_item_id', serializer.errors)

    def test_order_creation_stores_components_snapshot(self):
        cart, _ = Cart.objects.get_or_create(user=self.customer)
        cart.branch = self.branch
        cart.service_type = 'takeaway'
        cart.save()
        cart.items.create(menu_item=self.combo, quantity=1)

        subtotal, order_items_data = PlaceOrderSerializer()._build_order_items_data(cart)
        self.assertEqual(subtotal, Decimal('180.00'))
        self.assertEqual(len(order_items_data), 1)
        line = order_items_data[0]
        self.assertEqual(line['menu_item'], self.combo)
        self.assertEqual(line['unit_price'], Decimal('180.00'))
        self.assertIsNotNone(line['components_snapshot'])
        self.assertEqual(len(line['components_snapshot']), 2)
        self.assertEqual(line['components_snapshot'][0]['name'], 'Burger')
