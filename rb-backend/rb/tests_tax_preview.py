"""Display/preview GST must match compute_order_tax / compute_takeaway_totals."""

from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from menu.models import MenuCategory, MenuItem
from rb.kiosk_auth import generate_qr_secret, issue_kiosk_token
from rb.models import Branch, Kiosk, Restaurant, User
from rb.order_models import Cart, CartItem, DriveThroughSettings
from rb.takeaway_services import compute_takeaway_line_item, compute_takeaway_totals
from rb.tax_engine import compute_order_tax
from rb.tax_models import TaxCategory, TaxCategoryVersion
from rb.tax_preview_services import resolve_preview_line_dicts
from rb.tax_services import build_tax_lines_from_order_item_dicts

UserModel = get_user_model()


class TaxPreviewSurfacesTests(APITestCase):
    def setUp(self):
        self.now = timezone.now()
        self.owner = UserModel.objects.create_user(
            username='preview-owner',
            email='preview-owner@test.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.customer = UserModel.objects.create_user(
            username='preview-customer',
            email='preview-customer@test.com',
            password='pass12345',
            role=User.Role.CUSTOMER,
        )
        self.restaurant = Restaurant.objects.create(
            owner=self.owner,
            name='Preview Kitchen',
            slug='preview-kitchen',
            is_active=True,
            approval_status=Restaurant.ApprovalStatus.APPROVED,
            gst_number='29AAAAA0000A1Z5',
            state='Karnataka',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='preview-main',
            is_active=True,
            is_primary=True,
            state='Karnataka',
        )
        DriveThroughSettings.objects.create(
            branch=self.branch,
            is_enabled=True,
            lane_fee=Decimal('10.00'),
            platform_fee=Decimal('5.00'),
        )
        self.food = TaxCategory.objects.create(
            name='Food 5%',
            hsn_sac_code='996331',
            applies_to='food',
            is_active=True,
        )
        self.drink = TaxCategory.objects.create(
            name='Drink 18%',
            hsn_sac_code='2202',
            applies_to='beverage',
            is_active=True,
        )
        self.delivery_cat = TaxCategory.objects.create(
            name='Delivery',
            hsn_sac_code='996511',
            applies_to='delivery',
            is_active=True,
            is_system=True,
        )
        self.platform_cat = TaxCategory.objects.create(
            name='Platform',
            hsn_sac_code='998599',
            applies_to='platform',
            is_active=True,
            is_system=True,
        )
        for cat, cgst, sgst, igst in (
            (self.food, '2.50', '2.50', '5.00'),
            (self.drink, '9.00', '9.00', '18.00'),
            (self.delivery_cat, '9.00', '9.00', '18.00'),
            (self.platform_cat, '9.00', '9.00', '18.00'),
        ):
            TaxCategoryVersion.objects.create(
                tax_category=cat,
                cgst_percent=Decimal(cgst),
                sgst_percent=Decimal(sgst),
                igst_percent=Decimal(igst),
                cess_percent=Decimal('0'),
                effective_from=self.now - timedelta(days=1),
            )
        category = MenuCategory.objects.create(branch=self.branch, name='Mains')
        self.item_food = MenuItem.objects.create(
            category=category,
            branch=self.branch,
            name='Thali',
            base_price=Decimal('200.00'),
            tax_category=self.food,
            tax_category_locked=True,
            is_active=True,
            is_available=True,
        )
        self.item_drink = MenuItem.objects.create(
            category=category,
            branch=self.branch,
            name='Cola',
            base_price=Decimal('100.00'),
            tax_category=self.drink,
            tax_category_locked=True,
            is_active=True,
            is_available=True,
        )
        self.item_untaxed = MenuItem.objects.create(
            category=category,
            branch=self.branch,
            name='Broken Mapping',
            base_price=Decimal('50.00'),
            tax_category=None,
            tax_category_locked=False,
            is_active=True,
            is_available=True,
        )

        token = RefreshToken.for_user(self.customer)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')
        self.anon = APIClient()

    def test_cart_api_missing_tax_category_flags_unavailable(self):
        CartItem.objects.create(
            cart=Cart.objects.create(
                user=self.customer,
                branch=self.branch,
                service_type='takeaway',
            ),
            menu_item=self.item_untaxed,
            quantity=1,
            selected_addons=[],
        )
        response = self.client.get('/api/cart/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['tax_unavailable'])
        self.assertTrue(response.data['tax_error'])
        self.assertEqual(Decimal(response.data['tax_amount']), Decimal('0.00'))
        # Must not silently guess 5% of ₹50
        self.assertNotEqual(Decimal(response.data['tax_amount']), Decimal('2.50'))

    def test_cart_api_tax_matches_compute_order_tax(self):
        cart = Cart.objects.create(
            user=self.customer,
            branch=self.branch,
            service_type='takeaway',
        )
        CartItem.objects.create(
            cart=cart,
            menu_item=self.item_food,
            quantity=1,
            selected_addons=[],
        )
        CartItem.objects.create(
            cart=cart,
            menu_item=self.item_drink,
            quantity=1,
            selected_addons=[],
        )
        response = self.client.get('/api/cart/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertFalse(response.data['tax_unavailable'])

        line_dicts = [
            compute_takeaway_line_item(self.item_food, None, [], 1),
            compute_takeaway_line_item(self.item_drink, None, [], 1),
        ]
        engine = compute_order_tax(
            lines=build_tax_lines_from_order_item_dicts(line_dicts),
            branch_state=self.branch.state,
            restaurant_gstin=self.restaurant.gst_number,
        )
        self.assertEqual(Decimal(response.data['tax_amount']), engine.tax_amount)
        self.assertEqual(Decimal(response.data['total_amount']), engine.total_amount)

    def test_preview_endpoint_matches_compute_takeaway_totals(self):
        """Guest / kiosk / POS shaped payloads use the same engine as checkout."""
        items = [
            {'menu_item_id': self.item_food.id, 'quantity': 2, 'addon_ids': []},
            {'menu_item_id': self.item_drink.id, 'quantity': 1, 'addon_ids': []},
        ]
        response = self.anon.post(
            '/api/tax/preview/',
            {
                'branch_id': self.branch.id,
                'items': items,
                'discount_amount': '20.00',
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.data['data']
        self.assertFalse(data['tax_unavailable'])

        line_dicts = resolve_preview_line_dicts(branch_id=self.branch.id, items=items)
        _, tax_amount, total_amount, _ = compute_takeaway_totals(
            line_dicts,
            discount_amount=Decimal('20.00'),
            branch=self.branch,
        )
        self.assertEqual(Decimal(data['tax_amount']), tax_amount)
        self.assertEqual(Decimal(data['total_amount']), total_amount)

    def test_preview_drive_through_fees_match_engine(self):
        items = [{'menu_item_id': self.item_food.id, 'quantity': 1, 'addon_ids': []}]
        response = self.anon.post(
            '/api/tax/preview/',
            {
                'branch_id': self.branch.id,
                'items': items,
                'delivery_fee': '10.00',
                'platform_fee': '5.00',
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.data['data']
        line_dicts = resolve_preview_line_dicts(branch_id=self.branch.id, items=items)
        _, tax_amount, total_amount, _ = compute_takeaway_totals(
            line_dicts,
            delivery_fee=Decimal('10.00'),
            platform_fee=Decimal('5.00'),
            branch=self.branch,
        )
        self.assertEqual(Decimal(data['tax_amount']), tax_amount)
        self.assertEqual(Decimal(data['total_amount']), total_amount)

    def test_preview_accepts_kiosk_bearer_without_401(self):
        """Kiosk pages call tax preview with a device token in the same browser session."""
        kiosk = Kiosk.objects.create(
            branch=self.branch,
            name='Lobby Kiosk',
            pin='123456',
            qr_secret=generate_qr_secret(),
            status=Kiosk.Status.ACTIVE,
        )
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f'Bearer {issue_kiosk_token(kiosk)}')
        response = client.post(
            '/api/tax/preview/',
            {
                'branch_id': self.branch.id,
                'items': [{'menu_item_id': self.item_food.id, 'quantity': 1, 'addon_ids': []}],
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertFalse(response.data['data']['tax_unavailable'])

    def test_preview_missing_category_returns_flag_not_guess(self):
        response = self.anon.post(
            '/api/tax/preview/',
            {
                'branch_id': self.branch.id,
                'items': [{'menu_item_id': self.item_untaxed.id, 'quantity': 1}],
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.data['data']
        self.assertTrue(data['tax_unavailable'])
        self.assertTrue(data['tax_error'])
        self.assertEqual(Decimal(data['tax_amount']), Decimal('0.00'))
