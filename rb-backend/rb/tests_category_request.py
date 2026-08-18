"""Category request workflow — owner submit, super-admin approve/reject."""

from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from menu.models import MenuCategory
from rb.models import Branch, CategoryRequest, FoodCategory, Notification, Restaurant
from rb.tax_models import TaxCategory

User = get_user_model()


class CategoryRequestFlowTests(APITestCase):
    def setUp(self):
        self.owner = User.objects.create_user(
            username='catreq-owner@example.com',
            email='catreq-owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.other_owner = User.objects.create_user(
            username='catreq-other@example.com',
            email='catreq-other@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
        )
        self.super_admin = User.objects.create_user(
            username='catreq-admin@example.com',
            email='catreq-admin@example.com',
            password='pass12345',
            role=User.Role.SUPER_ADMIN,
        )
        self.restaurant = Restaurant.objects.create(
            owner=self.owner,
            name='Category Request Place',
            approval_status=Restaurant.ApprovalStatus.APPROVED,
            is_active=True,
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main Branch',
            branch_code='catreq-main',
            city='Ahmedabad',
            is_active=True,
            is_primary=True,
        )
        self.tax_category = TaxCategory.objects.create(
            name='Category Request Food Tax',
            hsn_sac_code='996331',
            applies_to='food',
            is_active=True,
        )

    def _create_request(self, name='Regional Specials', hsn='1234'):
        self.client.force_authenticate(user=self.owner)
        return self.client.post(
            '/api/restaurant/category-requests/',
            {
                'requested_name': name,
                'requested_hsn': hsn,
                'branch_id': self.branch.id,
            },
            format='json',
        )

    def test_owner_can_create_request(self):
        response = self._create_request()
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['requested_name'], 'Regional Specials')
        self.assertEqual(response.data['status'], 'pending')
        self.assertTrue(
            CategoryRequest.objects.filter(
                branch=self.branch,
                requested_name__iexact='Regional Specials',
                status=CategoryRequest.Status.PENDING,
            ).exists()
        )
        self.assertTrue(
            Notification.objects.filter(
                user=self.super_admin,
                type=Notification.NotificationType.NEW_CATEGORY_REQUEST,
            ).exists()
        )

    def test_duplicate_pending_request_from_same_branch_is_rejected(self):
        first = self._create_request()
        self.assertEqual(first.status_code, status.HTTP_201_CREATED)
        duplicate = self._create_request()
        self.assertEqual(duplicate.status_code, status.HTTP_400_BAD_REQUEST)

    def test_approve_creates_food_category_and_menu_category(self):
        create_response = self._create_request(name='Coastal Curry')
        request_id = create_response.data['id']

        self.client.force_authenticate(user=self.super_admin)
        approve_response = self.client.post(
            f'/api/admin/category-requests/{request_id}/approve/',
            {'tax_category_id': self.tax_category.id},
            format='json',
        )
        self.assertEqual(approve_response.status_code, status.HTTP_200_OK)
        self.assertEqual(approve_response.data['status'], 'approved')

        food_category = FoodCategory.objects.get(name__iexact='Coastal Curry')
        self.assertEqual(food_category.default_tax_category_id, self.tax_category.id)
        menu_category = MenuCategory.objects.get(branch=self.branch, food_category=food_category)
        self.assertTrue(menu_category.is_active)

        category_request = CategoryRequest.objects.get(pk=request_id)
        self.assertEqual(category_request.resulting_food_category_id, food_category.id)
        self.assertTrue(
            Notification.objects.filter(
                user=self.owner,
                type=Notification.NotificationType.CATEGORY_REQUEST_APPROVED,
            ).exists()
        )

    def test_approve_reuses_existing_food_category_without_duplicate(self):
        existing = FoodCategory.objects.create(name='Existing Platform Category')
        create_response = self._create_request(name='existing platform category')
        request_id = create_response.data['id']

        self.client.force_authenticate(user=self.super_admin)
        approve_response = self.client.post(
            f'/api/admin/category-requests/{request_id}/approve/',
            {},
            format='json',
        )
        self.assertEqual(approve_response.status_code, status.HTTP_200_OK)
        self.assertEqual(FoodCategory.objects.filter(name__iexact='Existing Platform Category').count(), 1)
        self.assertTrue(
            MenuCategory.objects.filter(branch=self.branch, food_category=existing).exists()
        )

    def test_reject_requires_note_and_does_not_create_food_category(self):
        create_response = self._create_request(name='Will Be Rejected')
        request_id = create_response.data['id']

        self.client.force_authenticate(user=self.super_admin)
        missing_note = self.client.post(
            f'/api/admin/category-requests/{request_id}/reject/',
            {'admin_note': '   '},
            format='json',
        )
        self.assertEqual(missing_note.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(FoodCategory.objects.filter(name__iexact='Will Be Rejected').exists())

        reject_response = self.client.post(
            f'/api/admin/category-requests/{request_id}/reject/',
            {'admin_note': 'Not a standard platform category yet.'},
            format='json',
        )
        self.assertEqual(reject_response.status_code, status.HTTP_200_OK)
        self.assertEqual(reject_response.data['status'], 'rejected')
        self.assertFalse(FoodCategory.objects.filter(name__iexact='Will Be Rejected').exists())
        self.assertTrue(
            Notification.objects.filter(
                user=self.owner,
                type=Notification.NotificationType.CATEGORY_REQUEST_REJECTED,
            ).exists()
        )

    def test_owner_sees_status_in_branch_request_list(self):
        create_response = self._create_request(name='Owner Visible Request')
        request_id = create_response.data['id']

        self.client.force_authenticate(user=self.super_admin)
        self.client.post(
            f'/api/admin/category-requests/{request_id}/reject/',
            {'admin_note': 'Duplicate of an existing category.'},
            format='json',
        )

        self.client.force_authenticate(user=self.owner)
        list_response = self.client.get(
            '/api/restaurant/category-requests/',
            {'branch_id': self.branch.id},
        )
        self.assertEqual(list_response.status_code, status.HTTP_200_OK)
        row = next(item for item in list_response.data if item['id'] == request_id)
        self.assertEqual(row['status'], 'rejected')
        self.assertEqual(row['admin_note'], 'Duplicate of an existing category.')

    def test_non_super_admin_cannot_approve_or_reject(self):
        create_response = self._create_request(name='Protected Request')
        request_id = create_response.data['id']

        self.client.force_authenticate(user=self.owner)
        approve_response = self.client.post(
            f'/api/admin/category-requests/{request_id}/approve/',
            {},
            format='json',
        )
        reject_response = self.client.post(
            f'/api/admin/category-requests/{request_id}/reject/',
            {'admin_note': 'Should not work'},
            format='json',
        )
        self.assertEqual(approve_response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(reject_response.status_code, status.HTTP_403_FORBIDDEN)
