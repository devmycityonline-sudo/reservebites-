from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from menu.models import MenuCategory, MenuItem
from rb.models import Branch, FoodCategory, Restaurant
from rb.tax_models import TaxCategory, TaxCategoryVersion
from rb.tax_resolution import get_platform_default_tax_category

User = get_user_model()

SAMPLE_CSV_HEADER = (
    'category,item_name,price,description,food_type,image_url,available,'
    'discount_percent,featured,prep_time_minutes,calories,tags'
)


def make_csv(*rows):
    lines = [SAMPLE_CSV_HEADER, *rows]
    return '\n'.join(lines).encode('utf-8')


def _seed_tax_category(*, name, applies_to, cgst, sgst, igst, hsn='996331'):
    cat = TaxCategory.objects.create(
        name=name,
        hsn_sac_code=hsn,
        applies_to=applies_to,
        is_active=True,
    )
    TaxCategoryVersion.objects.create(
        tax_category=cat,
        cgst_percent=Decimal(cgst),
        sgst_percent=Decimal(sgst),
        igst_percent=Decimal(igst),
        cess_percent=Decimal('0'),
        effective_from=timezone.now(),
    )
    return cat


class MenuItemImportTests(APITestCase):
    def setUp(self):
        self.owner = User.objects.create_user(
            username='owner@example.com',
            email='owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.other_owner = User.objects.create_user(
            username='other@example.com',
            email='other@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.restaurant = Restaurant.objects.create(
            owner=self.owner,
            name='Test Place',
            approval_status=Restaurant.ApprovalStatus.APPROVED,
            is_active=True,
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='main-branch',
            city='Ahmedabad',
            is_active=True,
            is_primary=True,
        )
        self.food_tax = _seed_tax_category(
            name='Import Test Food 5%',
            applies_to=TaxCategory.AppliesTo.FOOD,
            cgst='2.50',
            sgst='2.50',
            igst='5.00',
        )
        self.beverage_tax = _seed_tax_category(
            name='Import Test Beverage 18%',
            applies_to=TaxCategory.AppliesTo.BEVERAGE,
            cgst='9.00',
            sgst='9.00',
            igst='18.00',
            hsn='2202',
        )
        from rb.tax_models import PlatformTaxSetting

        PlatformTaxSetting.objects.update_or_create(
            pk=1,
            defaults={'default_tax_category': self.food_tax},
        )
        self.import_url = f'/api/menu/branches/{self.branch.id}/items/import/'
        self.client.force_authenticate(user=self.owner)

    def _post_csv(self, content: bytes, filename='menu.csv'):
        uploaded = SimpleUploadedFile(filename, content, content_type='text/csv')
        return self.client.post(self.import_url, {'file': uploaded}, format='multipart')

    def _platform_default_tax_id(self) -> int:
        platform_tax = get_platform_default_tax_category()
        self.assertIsNotNone(platform_tax, 'PlatformTaxSetting seed required for import tests')
        return platform_tax.id

    def test_happy_path_creates_categories_and_items(self):
        csv_bytes = make_csv(
            'Starters,Paneer Tikka,249,Smoky cottage cheese,veg,,yes,0,no,20,320,spicy',
            'Beverages,Masala Chai,49,,veg,,yes,0,no,,,',
        )

        response = self._post_csv(csv_bytes)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['success'])
        data = response.data['data']
        self.assertEqual(data['imported'], 2)
        self.assertEqual(data['failed'], 0)
        self.assertEqual(data['categories_created'], 2)
        self.assertEqual(MenuItem.objects.filter(branch=self.branch).count(), 2)

        paneer = MenuItem.objects.get(branch=self.branch, name='Paneer Tikka')
        self.assertEqual(paneer.base_price, 249)
        self.assertEqual(paneer.food_type, MenuItem.FoodType.VEG)
        self.assertEqual(paneer.tags, ['spicy'])
        self.assertEqual(paneer.prep_time_minutes, 20)
        self.assertEqual(paneer.calories, 320)
        self.assertEqual(paneer.tax_category_id, self._platform_default_tax_id())
        self.assertTrue(paneer.tax_category_locked)

    def test_import_inherits_food_category_default_tax(self):
        FoodCategory.objects.create(
            name='Pizza',
            default_tax_category=self.beverage_tax,
        )
        csv_bytes = make_csv(
            'Pizza,Margherita,199,Classic cheese pizza,veg,,yes,0,no,15,400,classic',
        )
        response = self._post_csv(csv_bytes)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        item = MenuItem.objects.get(branch=self.branch, name='Margherita')
        self.assertEqual(item.tax_category_id, self.beverage_tax.id)
        self.assertTrue(item.tax_category_locked)

    def test_import_fails_row_when_no_tax_category_resolvable(self):
        TaxCategory.objects.filter(pk=self.food_tax.id).update(is_active=False)
        csv_bytes = make_csv('Starters,Orphan Item,99,,veg,,yes,0,no,,,')
        response = self._post_csv(csv_bytes)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.data['data']
        self.assertEqual(data['imported'], 0)
        self.assertEqual(data['failed'], 1)
        self.assertEqual(data['errors'][0]['field'], 'tax_category')
        self.assertIn('tax category', data['errors'][0]['message'].lower())
        self.assertEqual(MenuItem.objects.filter(branch=self.branch).count(), 0)

    def test_partial_import_reports_bad_row(self):
        csv_bytes = make_csv(
            'Starters,Paneer Tikka,249,Smoky cottage cheese,veg,,yes,0,no,20,320,spicy',
            'Bad Row,,not-a-price,invalid,veg,,yes,0,no,,,',
        )

        response = self._post_csv(csv_bytes)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.data['data']
        self.assertEqual(data['imported'], 1)
        self.assertEqual(data['failed'], 1)
        self.assertEqual(len(data['errors']), 1)
        self.assertEqual(data['errors'][0]['row'], 3)
        self.assertIn('item_name', data['errors'][0]['message'].lower())
        self.assertEqual(MenuItem.objects.filter(branch=self.branch).count(), 1)

    def test_bad_file_missing_required_columns(self):
        response = self._post_csv(b'category,description\nStarters,Yum\n')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(response.data['success'])
        self.assertIn('item_name', response.data['error'])
        self.assertEqual(MenuItem.objects.filter(branch=self.branch).count(), 0)

    def test_platform_category_linking(self):
        FoodCategory.objects.create(name='Pizza', default_tax_category=self.food_tax)

        csv_bytes = make_csv(
            'Pizza,Margherita,199,Classic cheese pizza,veg,,yes,0,no,15,400,classic',
        )

        response = self._post_csv(csv_bytes)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.data['data']
        self.assertEqual(data['imported'], 1)
        self.assertEqual(data['categories_created'], 1)

        category = MenuCategory.objects.get(branch=self.branch, name='Pizza')
        self.assertIsNotNone(category.food_category_id)
        self.assertEqual(category.food_category.name, 'Pizza')

        item = MenuItem.objects.get(branch=self.branch, name='Margherita')
        self.assertEqual(item.category_id, category.id)
        self.assertEqual(item.tax_category_id, self.food_tax.id)

    def test_existing_branch_category_is_reused(self):
        category = MenuCategory.objects.create(
            branch=self.branch,
            name='Starters',
            is_active=True,
        )
        csv_bytes = make_csv('Starters,Soup,99,Hot soup,veg,,yes,0,no,,,')

        response = self._post_csv(csv_bytes)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.data['data']
        self.assertEqual(data['imported'], 1)
        self.assertEqual(data['categories_created'], 0)
        self.assertEqual(MenuCategory.objects.filter(branch=self.branch).count(), 1)

        item = MenuItem.objects.get(branch=self.branch, name='Soup')
        self.assertEqual(item.category_id, category.id)
        self.assertEqual(item.tax_category_id, self._platform_default_tax_id())

    def test_non_owner_is_forbidden(self):
        self.client.force_authenticate(user=self.other_owner)
        csv_bytes = make_csv('Starters,Paneer Tikka,249,,veg,,yes,0,no,,,')
        response = self._post_csv(csv_bytes)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)


class MenuItemCategoryMoveTaxRemapTests(APITestCase):
    def setUp(self):
        self.owner = User.objects.create_user(
            username='move-owner@example.com',
            email='move-owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.restaurant = Restaurant.objects.create(
            owner=self.owner,
            name='Move Place',
            approval_status=Restaurant.ApprovalStatus.APPROVED,
            is_active=True,
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='move-main',
            city='Ahmedabad',
            is_active=True,
            is_primary=True,
        )
        self.food_tax = _seed_tax_category(
            name='Move Food 5%',
            applies_to=TaxCategory.AppliesTo.FOOD,
            cgst='2.50',
            sgst='2.50',
            igst='5.00',
        )
        self.beverage_tax = _seed_tax_category(
            name='Move Beverage 18%',
            applies_to=TaxCategory.AppliesTo.BEVERAGE,
            cgst='9.00',
            sgst='9.00',
            igst='18.00',
            hsn='2202',
        )
        food_fc = FoodCategory.objects.create(
            name='Mains',
            default_tax_category=self.food_tax,
        )
        drink_fc = FoodCategory.objects.create(
            name='Drinks',
            default_tax_category=self.beverage_tax,
        )
        self.mains = MenuCategory.objects.create(
            branch=self.branch,
            name='Mains',
            food_category=food_fc,
            is_active=True,
        )
        self.drinks = MenuCategory.objects.create(
            branch=self.branch,
            name='Drinks',
            food_category=drink_fc,
            is_active=True,
        )
        self.item = MenuItem.objects.create(
            branch=self.branch,
            category=self.mains,
            name='Thali',
            base_price=Decimal('199.00'),
            tax_category=self.food_tax,
            tax_category_locked=True,
        )
        self.client.force_authenticate(user=self.owner)
        self.detail_url = f'/api/menu/branches/{self.branch.id}/items/{self.item.id}/'

    def test_locked_item_remaps_tax_on_category_move(self):
        response = self.client.patch(
            self.detail_url,
            {'category': self.drinks.id},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.item.refresh_from_db()
        self.assertEqual(self.item.category_id, self.drinks.id)
        self.assertEqual(self.item.tax_category_id, self.beverage_tax.id)
        self.assertTrue(self.item.tax_category_locked)

    def test_unlocked_item_keeps_custom_tax_on_category_move(self):
        self.item.tax_category_locked = False
        self.item.tax_category = self.food_tax
        self.item.save(update_fields=['tax_category_locked', 'tax_category', 'updated_at'])

        response = self.client.patch(
            self.detail_url,
            {'category': self.drinks.id},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.item.refresh_from_db()
        self.assertEqual(self.item.category_id, self.drinks.id)
        self.assertEqual(self.item.tax_category_id, self.food_tax.id)
        self.assertFalse(self.item.tax_category_locked)
