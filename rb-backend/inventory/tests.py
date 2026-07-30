import uuid
from concurrent.futures import ThreadPoolExecutor
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.db import connection, transaction
from django.test import TransactionTestCase
from rest_framework import status
from rest_framework.test import APITestCase

from inventory.models import (
    BranchStock,
    GRN,
    InventoryItem,
    LowStockAlert,
    MenuItemIngredient,
    PurchaseOrder,
    StockTransaction,
    StockTransfer,
    Vendor,
)
from inventory.services import (
    InsufficientStockError,
    approve_stock_transfer,
    check_and_create_low_stock_alert,
    check_menu_item_stock,
    create_stock_transfer,
    deduct_stock_for_order,
    receive_stock_transfer,
    reverse_stock_for_order,
    send_stock_transfer,
)
from menu.models import MenuCategory, MenuItem
from rb.models import Branch, Restaurant, RestaurantStaff, Table, User
from rb.order_amend_services import amend_pos_order
from rb.order_models import Order, OrderItem
from rb.pos_services import build_pos_line_items, cancel_pos_order, create_pos_order, recall_pos_order
from rb.test_utils.tax_fixtures import create_menu_item_with_tax

UserModel = get_user_model()


class InventoryTestMixin:
    def setUpInventory(self):
        self.owner = UserModel.objects.create_user(
            username='inv-owner',
            email='inv-owner@example.com',
            password='pass12345',
            role=User.Role.RESTAURANT_OWNER,
            full_name='Inventory Owner',
        )
        self.customer = UserModel.objects.create_user(
            username='inv-customer',
            email='inv-customer@example.com',
            password='pass12345',
            role=User.Role.CUSTOMER,
            full_name='Inventory Customer',
        )
        self.restaurant = Restaurant.objects.create(
            name='Inventory Place',
            slug='inventory-place',
            owner=self.owner,
            is_active=True,
        )
        self.branch = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='inv-branch',
            name='Main',
            is_active=True,
            is_primary=True,
            accepts_takeaway=True,
        )
        self.branch_b = Branch.objects.create(
            restaurant=self.restaurant,
            branch_code='inv-branch-b',
            name='Second',
            is_active=True,
            accepts_takeaway=True,
        )
        category = MenuCategory.objects.create(branch=self.branch, name='Mains')
        self.menu_item = create_menu_item_with_tax(
            category=category,
            branch=self.branch,
            name='Test Burger',
            base_price=Decimal('100.00'),
            is_available=True,
            is_active=True,
        )
        self.menu_item_no_bom = create_menu_item_with_tax(
            category=category,
            branch=self.branch,
            name='Plain Water',
            base_price=Decimal('20.00'),
            is_available=True,
            is_active=True,
        )
        self.inventory_item = InventoryItem.objects.create(
            restaurant=self.restaurant,
            name='Beef Patty',
            unit=InventoryItem.Unit.PIECE,
            reorder_qty=Decimal('2'),
            cost_per_unit=Decimal('50'),
        )
        self.branch_stock = BranchStock.objects.get(
            branch=self.branch,
            inventory_item=self.inventory_item,
        )
        self.branch_stock.current_qty = Decimal('10')
        self.branch_stock.save(update_fields=['current_qty'])

        self.branch_b_stock = BranchStock.objects.get(
            branch=self.branch_b,
            inventory_item=self.inventory_item,
        )
        self.branch_b_stock.current_qty = Decimal('10')
        self.branch_b_stock.save(update_fields=['current_qty'])

        MenuItemIngredient.objects.create(
            menu_item=self.menu_item,
            inventory_item=self.inventory_item,
            quantity_used=Decimal('1'),
        )
        self.table = Table.objects.create(
            branch=self.branch,
            table_number='T1',
            capacity=4,
            is_active=True,
        )
        self.table2 = Table.objects.create(
            branch=self.branch,
            table_number='T2',
            capacity=4,
            is_active=True,
        )

    def _branch_qty(self, branch=None):
        branch = branch or self.branch
        return BranchStock.objects.get(
            branch=branch,
            inventory_item=self.inventory_item,
        ).current_qty

    def _pos_items_payload(self, menu_item=None, quantity=1):
        menu_item = menu_item or self.menu_item
        return [
            {
                'menu_item_id': menu_item.id,
                'quantity': quantity,
                'addon_ids': [],
            }
        ]

    def _create_pos_order(self, **kwargs):
        line_items = build_pos_line_items(self.branch.id, self._pos_items_payload(**kwargs))
        return create_pos_order(
            user=self.owner,
            branch=self.branch,
            service_type=kwargs.get('service_type', Order.ServiceType.DINE_IN),
            line_items=line_items,
            idempotency_key=str(uuid.uuid4()),
            table_number=kwargs.get('table_number', 'T1'),
        )


class InventoryDeductionTests(InventoryTestMixin, APITestCase):
    def setUp(self):
        self.setUpInventory()

    def test_pos_dine_in_deducts_on_kitchen_send(self):
        order = self._create_pos_order()
        self.assertEqual(order.status, Order.Status.PENDING)
        self.assertEqual(self._branch_qty(), Decimal('9'))
        self.assertTrue(
            StockTransaction.objects.filter(
                reference_order=order,
                transaction_type=StockTransaction.Type.OUT,
                branch=self.branch,
            ).exists()
        )

    def test_takeaway_auto_accept_deducts(self):
        order = Order.objects.create(
            order_number='TKW-001',
            user=self.customer,
            restaurant=self.restaurant,
            branch=self.branch,
            service_type=Order.ServiceType.TAKEAWAY,
            status=Order.Status.ACCEPTED,
            subtotal=Decimal('100'),
            tax_amount=Decimal('5'),
            total_amount=Decimal('105'),
            idempotency_key=str(uuid.uuid4()),
            version=0,
        )
        OrderItem.objects.create(
            order=order,
            menu_item=self.menu_item,
            menu_item_name=self.menu_item.name,
            quantity=2,
            unit_price=Decimal('100'),
            item_total=Decimal('200'),
        )
        deduct_stock_for_order(order)
        self.assertEqual(self._branch_qty(), Decimal('8'))

    def test_branch_a_deduction_does_not_affect_branch_b(self):
        order = self._create_pos_order()
        self.assertEqual(self._branch_qty(self.branch), Decimal('9'))
        self.assertEqual(self._branch_qty(self.branch_b), Decimal('10'))

    def test_kds_preparing_does_not_double_deduct(self):
        order = Order.objects.create(
            order_number='TKW-002',
            user=self.customer,
            restaurant=self.restaurant,
            branch=self.branch,
            service_type=Order.ServiceType.TAKEAWAY,
            status=Order.Status.ACCEPTED,
            subtotal=Decimal('100'),
            tax_amount=Decimal('5'),
            total_amount=Decimal('105'),
            idempotency_key=str(uuid.uuid4()),
            version=0,
        )
        OrderItem.objects.create(
            order=order,
            menu_item=self.menu_item,
            menu_item_name=self.menu_item.name,
            quantity=1,
            unit_price=Decimal('100'),
            item_total=Decimal('100'),
        )
        deduct_stock_for_order(order)
        order.status = Order.Status.PREPARING
        order.save(update_fields=['status', 'updated_at'])
        self.assertEqual(self._branch_qty(), Decimal('9'))
        self.assertEqual(
            StockTransaction.objects.filter(
                reference_order=order,
                transaction_type=StockTransaction.Type.OUT,
            ).count(),
            1,
        )

    def test_pos_amend_deducts_only_new_lines(self):
        order = self._create_pos_order()
        self.assertEqual(self._branch_qty(), Decimal('9'))

        result = amend_pos_order(
            order=order,
            user=self.owner,
            add_items=self._pos_items_payload(quantity=2),
        )
        self.assertEqual(self._branch_qty(), Decimal('7'))
        self.assertEqual(result['amend_number'], 1)

    def test_cancel_restores_stock_via_reversal(self):
        order = self._create_pos_order()
        self.assertEqual(self._branch_qty(), Decimal('9'))

        cancel_pos_order(order=order, user=self.owner, reason='Customer left')
        self.assertEqual(self._branch_qty(), Decimal('10'))
        self.assertTrue(
            StockTransaction.objects.filter(
                reference_order=order,
                transaction_type=StockTransaction.Type.REVERSAL,
                branch=self.branch,
            ).exists()
        )

    def test_allow_negative_permits_oversell(self):
        self.branch_stock.current_qty = Decimal('0')
        self.branch_stock.save(update_fields=['current_qty'])
        self.inventory_item.allow_negative = True
        self.inventory_item.save(update_fields=['allow_negative'])
        order = self._create_pos_order(quantity=1)
        self.assertEqual(self._branch_qty(), Decimal('-1'))
        self.assertIsNotNone(order.pk)

    def test_sale_time_stock_check_blocks_out_of_stock(self):
        self.branch_stock.current_qty = Decimal('0')
        self.branch_stock.save(update_fields=['current_qty'])
        with self.assertRaises(ValueError) as ctx:
            build_pos_line_items(self.branch.id, self._pos_items_payload())
        self.assertIn('unavailable_items', ctx.exception.args[0])

    def test_sale_time_stock_check_ignores_items_without_bom(self):
        self.branch_stock.current_qty = Decimal('0')
        self.branch_stock.save(update_fields=['current_qty'])
        line_items = build_pos_line_items(
            self.branch.id,
            self._pos_items_payload(menu_item=self.menu_item_no_bom),
        )
        self.assertEqual(len(line_items), 1)

    def test_check_menu_item_stock_returns_none_without_bom(self):
        self.assertIsNone(check_menu_item_stock(self.menu_item_no_bom, 5, branch_id=self.branch.id))

    def test_held_pos_order_does_not_deduct_until_recalled(self):
        line_items = build_pos_line_items(self.branch.id, self._pos_items_payload())
        order = create_pos_order(
            user=self.owner,
            branch=self.branch,
            service_type=Order.ServiceType.DINE_IN,
            line_items=line_items,
            idempotency_key=str(uuid.uuid4()),
            table_number='T2',
            hold_on_create=True,
        )
        self.assertEqual(self._branch_qty(), Decimal('10'))

        recall_pos_order(order=order, user=self.owner)
        self.assertEqual(self._branch_qty(), Decimal('9'))

    def test_low_stock_alert_is_branch_scoped(self):
        self.branch_stock.current_qty = Decimal('1')
        self.branch_stock.save(update_fields=['current_qty'])
        check_and_create_low_stock_alert(self.branch_stock)
        self.assertTrue(
            LowStockAlert.objects.filter(
                inventory_item=self.inventory_item,
                branch=self.branch,
                is_resolved=False,
            ).exists()
        )
        self.assertFalse(
            LowStockAlert.objects.filter(
                inventory_item=self.inventory_item,
                branch=self.branch_b,
                is_resolved=False,
            ).exists()
        )


class InventoryConcurrencyTests(InventoryTestMixin, TransactionTestCase):
    def setUp(self):
        self.setUpInventory()
        self.branch_stock.current_qty = Decimal('1')
        self.branch_stock.save(update_fields=['current_qty'])

    def _deduct_one(self):
        order = Order.objects.create(
            order_number=f'CONC-{uuid.uuid4().hex[:6]}',
            user=self.customer,
            restaurant=self.restaurant,
            branch=self.branch,
            service_type=Order.ServiceType.TAKEAWAY,
            status=Order.Status.ACCEPTED,
            subtotal=Decimal('100'),
            tax_amount=Decimal('5'),
            total_amount=Decimal('105'),
            idempotency_key=str(uuid.uuid4()),
            version=0,
        )
        OrderItem.objects.create(
            order=order,
            menu_item=self.menu_item,
            menu_item_name=self.menu_item.name,
            quantity=1,
            unit_price=Decimal('100'),
            item_total=Decimal('100'),
        )
        try:
            deduct_stock_for_order(order)
            return 'ok'
        except InsufficientStockError:
            return 'fail'
        finally:
            connection.close()

    def test_concurrent_deductions_do_not_overdraw(self):
        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(lambda _: self._deduct_one(), range(2)))

        self.assertEqual(self._branch_qty(), Decimal('0'))
        self.assertEqual(results.count('ok'), 1)
        self.assertEqual(results.count('fail'), 1)

    def test_manual_reverse_restores_stock(self):
        order = Order.objects.create(
            order_number='REV-001',
            user=self.customer,
            restaurant=self.restaurant,
            branch=self.branch,
            service_type=Order.ServiceType.TAKEAWAY,
            status=Order.Status.ACCEPTED,
            subtotal=Decimal('100'),
            tax_amount=Decimal('5'),
            total_amount=Decimal('105'),
            idempotency_key=str(uuid.uuid4()),
            version=0,
        )
        OrderItem.objects.create(
            order=order,
            menu_item=self.menu_item,
            menu_item_name=self.menu_item.name,
            quantity=1,
            unit_price=Decimal('100'),
            item_total=Decimal('100'),
        )
        deduct_stock_for_order(order)
        self.assertEqual(self._branch_qty(), Decimal('0'))

        order.status = Order.Status.CANCELLED
        order.cancelled_by = self.owner
        with transaction.atomic():
            order.save(update_fields=['status', 'cancelled_by', 'updated_at'])
            reverse_stock_for_order(order, created_by_id=self.owner.id)

        self.assertEqual(self._branch_qty(), Decimal('1'))


class StockTransferTests(InventoryTestMixin, APITestCase):
    def setUp(self):
        self.setUpInventory()
        self.client.force_authenticate(user=self.owner)

    def _create_transfer(self, qty=Decimal('5')):
        return create_stock_transfer(
            restaurant=self.restaurant,
            source_branch=self.branch_b,
            destination_branch=self.branch,
            lines=[{'inventory_item': self.inventory_item, 'quantity_requested': qty}],
            requested_by=self.owner,
        )

    def test_transfer_full_lifecycle_with_partial_send_and_variance(self):
        transfer = self._create_transfer(qty=Decimal('5'))
        approve_stock_transfer(transfer, self.owner)

        line = transfer.lines.first()
        send_stock_transfer(transfer, self.owner, {line.id: Decimal('3')})
        self.assertEqual(self._branch_qty(self.branch_b), Decimal('7'))
        self.assertEqual(self._branch_qty(self.branch), Decimal('10'))

        receive_stock_transfer(transfer, self.owner, {line.id: Decimal('2')})
        transfer.refresh_from_db()
        self.assertEqual(transfer.status, StockTransfer.Status.RECEIVED)
        self.assertEqual(self._branch_qty(self.branch), Decimal('12'))
        # Shortfall (sent 3 − received 2) returned to source
        self.assertEqual(self._branch_qty(self.branch_b), Decimal('8'))
        line.refresh_from_db()
        self.assertEqual(line.quantity_sent, Decimal('3'))
        self.assertEqual(line.quantity_received, Decimal('2'))
        # Residual transfer for unsent remainder (requested 5 − sent 3)
        residual = StockTransfer.objects.filter(
            notes__startswith=f'Residual from transfer #{transfer.pk}',
        ).first()
        self.assertIsNotNone(residual)
        self.assertEqual(residual.status, StockTransfer.Status.APPROVED)
        self.assertTrue(
            StockTransaction.objects.filter(
                reference_transfer=transfer,
                transaction_type=StockTransaction.Type.TRANSFER_OUT,
            ).exists()
        )
        self.assertTrue(
            StockTransaction.objects.filter(
                reference_transfer=transfer,
                transaction_type=StockTransaction.Type.TRANSFER_IN,
            ).exists()
        )

    def test_transfer_api_list_and_create(self):
        response = self.client.post(
            '/api/inventory/transfers/',
            {
                'restaurant_id': self.restaurant.id,
                'source_branch': self.branch_b.id,
                'destination_branch': self.branch.id,
                'notes': 'Need patties',
                'lines': [
                    {'inventory_item': self.inventory_item.id, 'quantity_requested': '4'},
                ],
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        transfer_id = response.data['data']['id']

        list_response = self.client.get(
            '/api/inventory/transfers/',
            {'restaurant_id': self.restaurant.id, 'branch_id': self.branch.id, 'direction': 'incoming'},
        )
        self.assertEqual(list_response.status_code, status.HTTP_200_OK)
        ids = [row['id'] for row in list_response.data['data']]
        self.assertIn(transfer_id, ids)


class InventoryBranchPermissionTests(InventoryTestMixin, APITestCase):
    def setUp(self):
        self.setUpInventory()
        self.staff_user = UserModel.objects.create_user(
            username='inv-staff-a',
            password='pass12345',
            role=User.Role.RESTAURANT_STAFF,
            full_name='Staff A',
        )
        RestaurantStaff.objects.create(
            user=self.staff_user,
            restaurant=self.restaurant,
            branch=self.branch,
            permissions={'inventory': True, 'pos': True},
            role=RestaurantStaff.StaffRole.MANAGER,
            is_active=True,
        )
        self.client.force_authenticate(user=self.staff_user)

    def test_staff_cannot_view_other_branch_stock(self):
        response = self.client.get(
            '/api/inventory/items/',
            {'restaurant_id': self.restaurant.id, 'branch_id': self.branch_b.id},
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_staff_can_view_own_branch_stock(self):
        response = self.client.get(
            '/api/inventory/items/',
            {'restaurant_id': self.restaurant.id, 'branch_id': self.branch.id},
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        payload = response.data['data'][0]
        self.assertEqual(Decimal(payload['current_qty']), Decimal('10'))

    def test_regular_staff_with_inventory_permission_can_view_branch_stock(self):
        waiter = UserModel.objects.create_user(
            username='inv-staff-waiter',
            password='pass12345',
            role=User.Role.RESTAURANT_STAFF,
            full_name='Waiter',
        )
        RestaurantStaff.objects.create(
            user=waiter,
            restaurant=self.restaurant,
            branch=self.branch,
            permissions={'inventory': True, 'tables': True},
            role=RestaurantStaff.StaffRole.STAFF,
            is_active=True,
        )
        self.client.force_authenticate(user=waiter)
        response = self.client.get(
            '/api/inventory/items/',
            {'restaurant_id': self.restaurant.id, 'branch_id': self.branch.id},
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)


class StockAuditTests(InventoryTestMixin, APITestCase):
    def setUp(self):
        self.setUpInventory()
        self.client.force_authenticate(user=self.owner)

    def test_start_audit_snapshots_branch_stock_without_mutating(self):
        before = self._branch_qty(self.branch)
        response = self.client.post(
            f'/api/inventory/audits/?restaurant_id={self.restaurant.id}&branch_id={self.branch.id}',
            {},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        audit_id = response.data['data']['id']
        self.assertEqual(self._branch_qty(self.branch), before)
        line = response.data['data']['lines'][0]
        self.assertEqual(Decimal(line['system_qty']), before)

        detail = self.client.get(
            f'/api/inventory/audits/{audit_id}/?restaurant_id={self.restaurant.id}',
        )
        self.assertEqual(detail.status_code, status.HTTP_200_OK)

    def test_complete_audit_creates_adjust_transactions_for_variance(self):
        start = self.client.post(
            f'/api/inventory/audits/?restaurant_id={self.restaurant.id}&branch_id={self.branch.id}',
            {},
            format='json',
        )
        audit_id = start.data['data']['id']
        item_id = self.inventory_item.id
        self.client.patch(
            f'/api/inventory/audits/{audit_id}/lines/?restaurant_id={self.restaurant.id}',
            {
                'lines': [
                    {'inventory_item_id': item_id, 'counted_qty': '8.000', 'notes': 'short'},
                ]
            },
            format='json',
        )
        complete = self.client.post(
            f'/api/inventory/audits/{audit_id}/complete/?restaurant_id={self.restaurant.id}',
            {},
            format='json',
        )
        self.assertEqual(complete.status_code, status.HTTP_200_OK)
        self.assertEqual(complete.data['data']['status'], 'completed')
        self.assertEqual(self._branch_qty(self.branch), Decimal('8'))
        adjust = StockTransaction.objects.filter(
            reference_audit_id=audit_id,
            transaction_type=StockTransaction.Type.ADJUST,
        ).first()
        self.assertIsNotNone(adjust)
        self.assertEqual(adjust.quantity, Decimal('-2'))
        self.assertEqual(adjust.notes, 'stock_audit_variance')

    def test_cannot_complete_audit_twice(self):
        start = self.client.post(
            f'/api/inventory/audits/?restaurant_id={self.restaurant.id}&branch_id={self.branch.id}',
            {},
            format='json',
        )
        audit_id = start.data['data']['id']
        for item in start.data['data']['lines']:
            self.client.patch(
                f'/api/inventory/audits/{audit_id}/lines/?restaurant_id={self.restaurant.id}',
                {
                    'lines': [
                        {
                            'inventory_item_id': item['inventory_item'],
                            'counted_qty': item['system_qty'],
                        }
                    ]
                },
                format='json',
            )
        self.client.post(
            f'/api/inventory/audits/{audit_id}/complete/?restaurant_id={self.restaurant.id}',
            {},
            format='json',
        )
        again = self.client.post(
            f'/api/inventory/audits/{audit_id}/complete/?restaurant_id={self.restaurant.id}',
            {},
            format='json',
        )
        self.assertEqual(again.status_code, status.HTTP_400_BAD_REQUEST)


class ProcurementTests(InventoryTestMixin, APITestCase):
    def setUp(self):
        self.setUpInventory()
        self.client.force_authenticate(user=self.owner)
        vendor_resp = self.client.post(
            f'/api/inventory/vendors/?restaurant_id={self.restaurant.id}',
            {'name': 'Fresh Farms', 'phone': '9999999999'},
            format='json',
        )
        self.vendor_id = vendor_resp.data['data']['id']
        self.client.post(
            f'/api/inventory/vendors/{self.vendor_id}/items/?restaurant_id={self.restaurant.id}',
            {
                'inventory_item': self.inventory_item.id,
                'rate': '45.00',
                'is_preferred': True,
            },
            format='json',
        )

    def _create_po(self, ordered_qty='20.000'):
        response = self.client.post(
            f'/api/inventory/purchase-orders/?restaurant_id={self.restaurant.id}',
            {
                'branch': self.branch.id,
                'vendor': self.vendor_id,
                'lines': [
                    {
                        'inventory_item': self.inventory_item.id,
                        'ordered_qty': ordered_qty,
                        'rate': '45.00',
                    }
                ],
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        return response.data['data']['id']

    def test_vendor_crud_and_po_creation(self):
        po_id = self._create_po()
        detail = self.client.get(
            f'/api/inventory/purchase-orders/{po_id}/?restaurant_id={self.restaurant.id}',
        )
        self.assertEqual(detail.status_code, status.HTTP_200_OK)
        self.assertEqual(detail.data['data']['status'], 'draft')

    def test_grn_creates_in_transactions_and_partial_po_status(self):
        before = self._branch_qty(self.branch)
        po_id = self._create_po('20.000')
        send = self.client.post(
            f'/api/inventory/purchase-orders/{po_id}/send/?restaurant_id={self.restaurant.id}',
            {},
            format='json',
        )
        self.assertEqual(send.status_code, status.HTTP_200_OK)
        po_line_id = send.data['data']['lines'][0]['id']

        grn = self.client.post(
            f'/api/inventory/grns/?restaurant_id={self.restaurant.id}&purchase_order_id={po_id}',
            {
                'lines': [
                    {'po_line_id': po_line_id, 'received_qty': '8.000', 'rejected_qty': '1.000'},
                ],
            },
            format='json',
        )
        self.assertEqual(grn.status_code, status.HTTP_201_CREATED)
        self.assertEqual(grn.data['data']['purchase_order']['status'], 'partially_received')
        self.assertEqual(self._branch_qty(self.branch), before + Decimal('8'))

        tx = StockTransaction.objects.filter(
            reference_grn_id=grn.data['data']['grn']['id'],
            transaction_type=StockTransaction.Type.IN,
        ).first()
        self.assertIsNotNone(tx)
        self.assertEqual(tx.quantity, Decimal('8'))

    def test_full_grn_marks_po_received(self):
        po_id = self._create_po('5.000')
        self.client.post(
            f'/api/inventory/purchase-orders/{po_id}/send/?restaurant_id={self.restaurant.id}',
            {},
            format='json',
        )
        po = self.client.get(
            f'/api/inventory/purchase-orders/{po_id}/?restaurant_id={self.restaurant.id}',
        ).data['data']
        po_line_id = po['lines'][0]['id']
        grn = self.client.post(
            f'/api/inventory/grns/?restaurant_id={self.restaurant.id}&purchase_order_id={po_id}',
            {'lines': [{'po_line_id': po_line_id, 'received_qty': '5.000'}]},
            format='json',
        )
        self.assertEqual(grn.status_code, status.HTTP_201_CREATED)
        self.assertEqual(grn.data['data']['purchase_order']['status'], 'received')

    def test_variance_report_lists_ordered_received_rejected(self):
        po_id = self._create_po('10.000')
        self.client.post(
            f'/api/inventory/purchase-orders/{po_id}/send/?restaurant_id={self.restaurant.id}',
            {},
            format='json',
        )
        po_line_id = self.client.get(
            f'/api/inventory/purchase-orders/{po_id}/?restaurant_id={self.restaurant.id}',
        ).data['data']['lines'][0]['id']
        self.client.post(
            f'/api/inventory/grns/?restaurant_id={self.restaurant.id}&purchase_order_id={po_id}',
            {
                'lines': [
                    {'po_line_id': po_line_id, 'received_qty': '6.000', 'rejected_qty': '2.000'},
                ],
            },
            format='json',
        )
        report = self.client.get(
            f'/api/inventory/purchase-orders/variance-report/?restaurant_id={self.restaurant.id}&branch_id={self.branch.id}',
        )
        self.assertEqual(report.status_code, status.HTTP_200_OK)
        row = next(r for r in report.data['data'] if r['purchase_order_id'] == po_id)
        line = row['lines'][0]
        self.assertEqual(Decimal(line['ordered_qty']), Decimal('10'))
        self.assertEqual(Decimal(line['grn_received_qty']), Decimal('6'))
        self.assertEqual(Decimal(line['grn_rejected_qty']), Decimal('2'))
