from decimal import Decimal

from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APIClient, APIRequestFactory, APITestCase, force_authenticate
from rest_framework_simplejwt.tokens import RefreshToken

from rb.device_provisioning_models import (
    BillingAdjustmentLog,
    BranchDeviceAllocation,
    SuperadminPricingConfig,
)
from rb.device_provisioning_services import (
    compute_branch_monthly_device_cost,
    get_branch_device_quantities,
    provision_new_branch,
    sync_branch_device_allocations,
)
from rb.device_provisioning_views import AdminDeviceAllocationsListView
from rb.models import Branch, Restaurant, User

UserModel = get_user_model()


def _allocations_payload_for_restaurant(response_data, restaurant_id):
    for row in response_data:
        if row['restaurant_id'] == restaurant_id:
            return row
    return None


class DeviceProvisioningLiveCostTests(APITestCase):
    def setUp(self):
        self.pricing = SuperadminPricingConfig.get_solo()
        self.pricing.per_outlet_price = Decimal('2000.00')
        self.pricing.kiosk_addon_price = Decimal('500.00')
        self.pricing.pos_addon_price = Decimal('400.00')
        self.pricing.kds_addon_price = Decimal('300.00')
        self.pricing.is_configured = True
        self.pricing.save()

        self.owner = UserModel.objects.create_user(
            username='pricing-owner',
            email='pricing-owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
            full_name='Pricing Owner',
        )
        self.restaurant = Restaurant.objects.create(
            name='Pricing Test Rest',
            slug='pricing-test-rest',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
        )
        self.branch_low_kds = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='pricing-branch-a',
            name='Branch A',
            city='Pune',
            is_active=True,
            is_primary=True,
        )
        self.branch_high_kds = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='pricing-branch-b',
            name='Branch B',
            city='Pune',
            is_active=True,
        )
        provision_new_branch(self.branch_low_kds, log_adjustments=False)
        provision_new_branch(self.branch_high_kds, kds_qty=3, log_adjustments=False)

        self.superadmin = UserModel.objects.create_user(
            username='pricing-sa',
            email='pricing-sa@example.com',
            password='pass12345',
            role=User.Role.SUPER_ADMIN,
            full_name='Super Admin',
        )
        self.factory = APIRequestFactory()

    def _fetch_allocations(self):
        request = self.factory.get('/api/admin/device-allocations/')
        force_authenticate(request, user=self.superadmin)
        response = AdminDeviceAllocationsListView.as_view()(request)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        return response.data['data']

    def test_dashboard_cost_recomputes_when_kds_addon_price_changes(self):
        rows = self._fetch_allocations()
        restaurant_row = _allocations_payload_for_restaurant(rows, self.restaurant.id)
        self.assertIsNotNone(restaurant_row)

        by_name = {b['branch_name']: b for b in restaurant_row['branches']}
        self.assertEqual(Decimal(by_name['Branch A']['monthly_cost']), Decimal('2000.00'))
        self.assertEqual(Decimal(by_name['Branch B']['monthly_cost']), Decimal('2600.00'))
        self.assertEqual(restaurant_row['monthly_cost_total'], 4600.0)

        self.pricing.kds_addon_price = Decimal('500.00')
        self.pricing.save()

        rows_after = self._fetch_allocations()
        restaurant_after = _allocations_payload_for_restaurant(rows_after, self.restaurant.id)
        by_name_after = {b['branch_name']: b for b in restaurant_after['branches']}

        self.assertEqual(Decimal(by_name_after['Branch A']['monthly_cost']), Decimal('2000.00'))
        self.assertEqual(Decimal(by_name_after['Branch B']['monthly_cost']), Decimal('3000.00'))
        self.assertEqual(Decimal(by_name_after['Branch B']['extra_kds_cost']), Decimal('1000.00'))
        self.assertEqual(restaurant_after['monthly_cost_total'], 5000.0)

    def test_compute_matches_breakdown_helper(self):
        quantities = get_branch_device_quantities(self.branch_high_kds)
        cost = compute_branch_monthly_device_cost(quantities, self.pricing)
        self.assertEqual(cost, Decimal('2600.00'))


class DeviceQuantityUpdateFlowTests(APITestCase):
    def setUp(self):
        self.pricing = SuperadminPricingConfig.get_solo()
        self.pricing.per_outlet_price = Decimal('2000.00')
        self.pricing.kiosk_addon_price = Decimal('500.00')
        self.pricing.pos_addon_price = Decimal('400.00')
        self.pricing.kds_addon_price = Decimal('300.00')
        self.pricing.is_configured = True
        self.pricing.save()

        self.owner = UserModel.objects.create_user(
            username='qty-owner',
            email='qty-owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
            full_name='Qty Owner',
        )
        self.restaurant = Restaurant.objects.create(
            name='Qty Test Rest',
            slug='qty-test-rest',
            owner=self.owner,
            is_active=True,
            approval_status='approved',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='qty-branch',
            name='Main',
            city='Pune',
            is_active=True,
            is_primary=True,
        )
        provision_new_branch(self.branch, log_adjustments=False)

        self.superadmin = UserModel.objects.create_user(
            username='qty-sa',
            email='qty-sa@example.com',
            password='pass12345',
            role=User.Role.SUPER_ADMIN,
            full_name='Super Admin',
        )
        self.factory = APIRequestFactory()

        token = RefreshToken.for_user(self.owner)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token.access_token}')

    def _fetch_allocations(self):
        request = self.factory.get('/api/admin/device-allocations/')
        force_authenticate(request, user=self.superadmin)
        response = AdminDeviceAllocationsListView.as_view()(request)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        return response.data['data']

    def test_multi_device_update_creates_separate_billing_logs(self):
        sync_branch_device_allocations(
            self.branch,
            kiosk_qty=2,
            pos_qty=1,
            kds_qty=3,
            log_adjustments=True,
        )

        logs = list(
            BillingAdjustmentLog.objects.filter(branch=self.branch).order_by('id')
        )
        self.assertEqual(len(logs), 2)

        kiosk_log = next(l for l in logs if 'kiosk' in l.notes)
        kds_log = next(l for l in logs if 'kds' in l.notes)

        self.assertEqual(kiosk_log.reason, BillingAdjustmentLog.Reason.DEVICE_INCREASE)
        self.assertEqual(kiosk_log.delta_monthly_amount, Decimal('500.00'))

        self.assertEqual(kds_log.reason, BillingAdjustmentLog.Reason.DEVICE_INCREASE)
        self.assertEqual(kds_log.delta_monthly_amount, Decimal('600.00'))

        quantities = get_branch_device_quantities(self.branch)
        self.assertEqual(quantities['kiosk'], 2)
        self.assertEqual(quantities['kds'], 3)

    def test_owner_patch_updates_qty_cost_and_logs(self):
        response = self.client.patch(
            f'/api/restaurants/my/{self.restaurant.id}/branches/{self.branch.id}/',
            {'kds_qty': 3},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)

        data = response.data['data']
        self.assertEqual(data['kds_qty'], 3)
        self.assertEqual(Decimal(data['monthly_device_cost']), Decimal('2600.00'))

        kds_row = BranchDeviceAllocation.objects.get(
            branch=self.branch,
            device_type=BranchDeviceAllocation.DeviceType.KDS,
        )
        self.assertEqual(kds_row.quantity, 3)

        log = BillingAdjustmentLog.objects.filter(
            branch=self.branch,
            reason=BillingAdjustmentLog.Reason.DEVICE_INCREASE,
        ).latest('applied_at')
        self.assertEqual(log.delta_monthly_amount, Decimal('600.00'))

        rows = self._fetch_allocations()
        restaurant_row = _allocations_payload_for_restaurant(rows, self.restaurant.id)
        branch_row = restaurant_row['branches'][0]
        self.assertEqual(branch_row['kds_qty'], 3)
        self.assertEqual(Decimal(branch_row['monthly_cost']), Decimal('2600.00'))
