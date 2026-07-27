"""Lower-severity GST engine hygiene: ordering, amend, TZ, concurrency, locks, audit."""

from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.test import TestCase, TransactionTestCase
from django.utils import timezone
from rest_framework.test import APIClient

from menu.models import MenuCategory, MenuItem, MenuItemVariant
from rb.models import Branch, Restaurant, User
from rb.order_amend_services import amend_pos_order
from rb.order_models import Order, OrderItem
from rb.platform_models import PlatformSettings
from rb.tax_engine import (
    TaxableLineInput,
    allocate_next_invoice_number,
    compute_order_tax,
    get_active_tax_version,
)
from rb.tax_models import TaxCategory, TaxCategoryAuditLog, TaxCategoryVersion
from rb.tax_services import compute_and_apply_order_tax

UserModel = get_user_model()
IST = ZoneInfo('Asia/Kolkata')


class DiscountAllocationOrderIndependenceTests(TestCase):
    def setUp(self):
        self.now = timezone.now()
        self.food = TaxCategory.objects.create(
            name='Food Hyg',
            hsn_sac_code='996331',
            applies_to='food',
            is_active=True,
        )
        TaxCategoryVersion.objects.create(
            tax_category=self.food,
            cgst_percent=Decimal('2.50'),
            sgst_percent=Decimal('2.50'),
            igst_percent=Decimal('5.00'),
            cess_percent=Decimal('0'),
            effective_from=self.now - timedelta(days=1),
        )

    def test_discount_shares_identical_regardless_of_line_order(self):
        amounts = {
            'a': Decimal('10.00'),
            'b': Decimal('20.00'),
            'c': Decimal('30.00'),
            'd': Decimal('40.00'),
        }
        discount = Decimal('17.00')

        def shares_for(order_keys):
            lines = [
                TaxableLineInput(
                    key=k,
                    description=k,
                    tax_category_id=self.food.id,
                    amount=amounts[k],
                )
                for k in order_keys
            ]
            result = compute_order_tax(
                lines=lines,
                restaurant_funded_discount=discount,
                as_of=self.now,
                branch_state='KA',
                customer_state='KA',
            )
            return {
                line.key: (line.restaurant_discount_share, line.taxable_value)
                for line in result.lines
                if not line.is_fee
            }

        baseline = shares_for(['a', 'b', 'c', 'd'])
        for perm in (
            ['d', 'c', 'b', 'a'],
            ['b', 'd', 'a', 'c'],
            ['c', 'a', 'd', 'b'],
        ):
            self.assertEqual(shares_for(perm), baseline)


class IstEffectiveFromBoundaryTests(TestCase):
    def test_ist_midnight_boundary_uses_correct_version(self):
        cat = TaxCategory.objects.create(
            name='IST Food',
            hsn_sac_code='996331',
            applies_to='food',
            is_active=True,
        )
        # "Today" and "tomorrow" relative to a fixed IST calendar day
        today_ist = datetime(2026, 7, 20, tzinfo=IST)
        tomorrow_midnight_ist = datetime(2026, 7, 21, 0, 0, 0, tzinfo=IST)

        TaxCategoryVersion.objects.create(
            tax_category=cat,
            cgst_percent=Decimal('2.50'),
            sgst_percent=Decimal('2.50'),
            igst_percent=Decimal('5.00'),
            cess_percent=Decimal('0'),
            effective_from=today_ist - timedelta(days=30),
            effective_to=tomorrow_midnight_ist,
        )
        v_new = TaxCategoryVersion.objects.create(
            tax_category=cat,
            cgst_percent=Decimal('6.00'),
            sgst_percent=Decimal('6.00'),
            igst_percent=Decimal('12.00'),
            cess_percent=Decimal('0'),
            effective_from=tomorrow_midnight_ist,
            effective_to=None,
        )

        before = datetime(2026, 7, 20, 23, 30, 0, tzinfo=IST)
        after = datetime(2026, 7, 21, 0, 30, 0, tzinfo=IST)
        lines = [
            TaxableLineInput(
                key='1',
                description='Thali',
                tax_category_id=cat.id,
                amount=Decimal('100.00'),
            )
        ]

        early = compute_order_tax(
            lines=lines, as_of=before, branch_state='KA', customer_state='KA'
        )
        late = compute_order_tax(
            lines=lines, as_of=after, branch_state='KA', customer_state='KA'
        )
        self.assertEqual(early.tax_amount, Decimal('5.00'))
        self.assertEqual(late.tax_amount, Decimal('12.00'))
        self.assertNotEqual(early.lines[0].tax_version_id, v_new.id)
        self.assertEqual(late.lines[0].tax_version_id, v_new.id)
        self.assertEqual(get_active_tax_version(cat.id, as_of=before).id, early.lines[0].tax_version_id)
        self.assertEqual(get_active_tax_version(cat.id, as_of=after).id, v_new.id)


class AmendTaxCategoryReResolveTests(TestCase):
    def setUp(self):
        self.now = timezone.now()
        self.owner = UserModel.objects.create_user(
            username='amend-tax-owner',
            email='amend-tax-owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
            full_name='Owner',
        )
        self.restaurant = Restaurant.objects.create(
            name='Amend Tax Rest',
            slug='amend-tax-rest',
            owner=self.owner,
            is_active=True,
            approval_status=Restaurant.ApprovalStatus.APPROVED,
            gst_number='29AAAAA0000A1Z5',
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='amend-tax-main',
            is_active=True,
            state='Karnataka',
        )
        self.cat_old = TaxCategory.objects.create(
            name='Old 5%',
            hsn_sac_code='996331',
            applies_to='food',
            is_active=True,
        )
        self.cat_new = TaxCategory.objects.create(
            name='New 12%',
            hsn_sac_code='996331',
            applies_to='food',
            is_active=True,
        )
        TaxCategoryVersion.objects.create(
            tax_category=self.cat_old,
            cgst_percent=Decimal('2.50'),
            sgst_percent=Decimal('2.50'),
            igst_percent=Decimal('5.00'),
            cess_percent=Decimal('0'),
            effective_from=self.now - timedelta(days=1),
        )
        TaxCategoryVersion.objects.create(
            tax_category=self.cat_new,
            cgst_percent=Decimal('6.00'),
            sgst_percent=Decimal('6.00'),
            igst_percent=Decimal('12.00'),
            cess_percent=Decimal('0'),
            effective_from=self.now - timedelta(days=1),
        )
        self.category = MenuCategory.objects.create(branch=self.branch, name='Mains')
        self.menu_item = MenuItem.objects.create(
            category=self.category,
            branch=self.branch,
            name='Thali',
            base_price=Decimal('100.00'),
            tax_category=self.cat_old,
            tax_category_locked=False,
            is_active=True,
        )

    def test_amend_uses_current_menu_tax_category_cancelled_keeps_snapshot(self):
        from rb.takeaway_services import apply_line_tax_snapshots

        order = Order.objects.create(
            order_number='RB-AMEND-TAX-1',
            user=self.owner,
            restaurant=self.restaurant,
            branch=self.branch,
            service_type=Order.ServiceType.DINE_IN,
            order_source=Order.OrderSource.POS,
            status=Order.Status.CONFIRMED,
            subtotal=Decimal('100.00'),
            tax_amount=Decimal('0'),
            total_amount=Decimal('100.00'),
        )
        item = OrderItem.objects.create(
            order=order,
            menu_item=self.menu_item,
            menu_item_name=self.menu_item.name,
            quantity=1,
            unit_price=Decimal('100.00'),
            item_total=Decimal('100.00'),
        )
        line_dicts = [
            {
                'menu_item': self.menu_item,
                'variant': None,
                'menu_item_name': self.menu_item.name,
                'item_total': item.item_total,
                'quantity': item.quantity,
            }
        ]
        tax_result = compute_and_apply_order_tax(
            order=order,
            line_dicts=line_dicts,
            assign_invoice=False,
        )
        apply_line_tax_snapshots([item], tax_result)
        item.refresh_from_db()
        self.assertEqual(item.tax_category_id, self.cat_old.id)
        old_snapshot_category = item.tax_category_id
        old_snapshot_tax = item.tax_amount

        # Admin remaps category between cart-build and amend
        self.menu_item.tax_category = self.cat_new
        self.menu_item.save(update_fields=['tax_category'])

        # Cancel original line (keeps pre-amend snapshot) and add a fresh active line
        result = amend_pos_order(
            order=order,
            user=self.owner,
            add_items=[{'menu_item_id': self.menu_item.id, 'quantity': 1}],
            remove_items=[{'order_item_id': item.id, 'quantity': 1}],
        )
        order = result['order']
        cancelled = OrderItem.objects.get(pk=item.pk)
        active = (
            OrderItem.objects.filter(order=order, item_status=OrderItem.ItemStatus.ACTIVE)
            .order_by('id')
            .first()
        )

        self.assertEqual(cancelled.item_status, OrderItem.ItemStatus.CANCELLED)
        self.assertEqual(cancelled.tax_category_id, old_snapshot_category)
        self.assertEqual(cancelled.tax_amount, old_snapshot_tax)
        self.assertEqual(active.tax_category_id, self.cat_new.id)
        self.assertEqual(active.tax_amount, Decimal('12.00'))


class VariantTaxCategoryLockTests(TestCase):
    def setUp(self):
        self.owner = UserModel.objects.create_user(
            username='var-lock-owner',
            email='var-lock@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
            full_name='Owner',
        )
        self.restaurant = Restaurant.objects.create(
            name='Var Lock Rest',
            slug='var-lock-rest',
            owner=self.owner,
            is_active=True,
            approval_status=Restaurant.ApprovalStatus.APPROVED,
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='var-lock-main',
            is_active=True,
        )
        self.cat = TaxCategory.objects.create(
            name='Var Cat',
            hsn_sac_code='996331',
            applies_to='food',
            is_active=True,
        )
        self.category = MenuCategory.objects.create(branch=self.branch, name='Mains')
        self.menu_item = MenuItem.objects.create(
            category=self.category,
            branch=self.branch,
            name='Pizza',
            base_price=Decimal('200.00'),
            tax_category=self.cat,
            tax_category_locked=True,
            is_active=True,
        )

    def test_variant_cannot_set_tax_category_when_parent_locked(self):
        variant = MenuItemVariant(
            item=self.menu_item,
            name='Large',
            price=Decimal('250.00'),
            tax_category=self.cat,
        )
        with self.assertRaises(ValidationError):
            variant.save()

        from menu.serializers import MenuItemVariantSerializer

        ser = MenuItemVariantSerializer(
            data={
                'name': 'Large',
                'price': '250.00',
                'tax_category': self.cat.id,
            },
            context={'item': self.menu_item},
        )
        self.assertFalse(ser.is_valid())
        self.assertIn('tax_category', ser.errors)


class PlatformSettingsAuditTests(TestCase):
    def setUp(self):
        self.admin = UserModel.objects.create_user(
            username='tax-admin',
            email='tax-admin@example.com',
            password='pass12345',
            role=User.Role.SUPER_ADMIN,
            full_name='Tax Admin',
        )
        settings_obj = PlatformSettings.get_solo()
        settings_obj.platform_gstin = '27AAAAA0000A1Z5'
        settings_obj.platform_state = 'Maharashtra'
        settings_obj.save()
        TaxCategoryAuditLog.objects.all().delete()

    def test_platform_state_change_writes_one_audit_row(self):
        client = APIClient()
        client.force_authenticate(user=self.admin)
        response = client.patch(
            '/api/admin/platform-gstin/',
            {'platform_state': 'Karnataka'},
            format='json',
        )
        self.assertEqual(response.status_code, 200)
        logs = TaxCategoryAuditLog.objects.filter(
            action=TaxCategoryAuditLog.Action.PLATFORM_SETTINGS_UPDATE
        )
        self.assertEqual(logs.count(), 1)
        log = logs.get()
        self.assertEqual(log.old_value['platform_state'], 'Maharashtra')
        self.assertEqual(log.new_value['platform_state'], 'Karnataka')
        self.assertEqual(log.old_value['platform_gstin'], '27AAAAA0000A1Z5')
        self.assertEqual(log.new_value['platform_gstin'], '27AAAAA0000A1Z5')
        self.assertEqual(log.admin_id, self.admin.id)

        # No-op patch must not write another audit row
        response2 = client.patch(
            '/api/admin/platform-gstin/',
            {'platform_state': 'Karnataka'},
            format='json',
        )
        self.assertEqual(response2.status_code, 200)
        self.assertEqual(
            TaxCategoryAuditLog.objects.filter(
                action=TaxCategoryAuditLog.Action.PLATFORM_SETTINGS_UPDATE
            ).count(),
            1,
        )


class InvoiceNumberConcurrencyTests(TransactionTestCase):
    reset_sequences = True

    def setUp(self):
        self.owner = UserModel.objects.create_user(
            username='inv-conc-owner',
            email='inv-conc@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
            full_name='Owner',
        )
        self.restaurant = Restaurant.objects.create(
            name='Inv Conc Rest',
            slug='inv-conc-rest',
            owner=self.owner,
            is_active=True,
            approval_status=Restaurant.ApprovalStatus.APPROVED,
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            name='Main',
            branch_code='inv-conc-main',
            is_active=True,
        )

    def _allocate_one(self):
        from django.db import close_old_connections

        close_old_connections()
        return allocate_next_invoice_number(self.branch)

    def test_concurrent_invoice_numbers_unique_and_gapless(self):
        n = 12
        with ThreadPoolExecutor(max_workers=8) as executor:
            futures = [executor.submit(self._allocate_one) for _ in range(n)]
            numbers = [f.result() for f in as_completed(futures)]

        self.assertEqual(len(numbers), n)
        self.assertEqual(len(set(numbers)), n)
        seqs = sorted(int(num.rsplit('/', 1)[-1]) for num in numbers)
        self.assertEqual(seqs, list(range(1, n + 1)))
