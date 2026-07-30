from decimal import Decimal
from datetime import timedelta

from django.test import TestCase
from django.utils import timezone

from inventory.models import (
    BranchStock,
    InventoryCategory,
    InventoryItem,
    MenuItemIngredient,
    StockTransaction,
)
from inventory.services import deduct_stock_for_order
from menu.combo_services import build_order_components_snapshot
from menu.tests_combo import ComboMenuTestMixin
from rb.kds_aggregation_service import assign_items_to_open_batch, get_active_aggregate_groups
from rb.order_amend_services import _format_kot_line, amend_pos_order
from rb.order_models import Order, OrderItem
from rb.pos_services import build_pos_line_items
from rb.tax_models import TaxCategory, TaxCategoryVersion


class ComboOrderAmendTests(ComboMenuTestMixin, TestCase):
    def setUp(self):
        self.setUpBranchMenu()
        self.combo = self._create_combo()
        food_tax = TaxCategory.objects.create(
            name='Combo Food 5%',
            hsn_sac_code='996331',
            applies_to='food',
            is_active=True,
        )
        TaxCategoryVersion.objects.create(
            tax_category=food_tax,
            cgst_percent=Decimal('2.50'),
            sgst_percent=Decimal('2.50'),
            igst_percent=Decimal('5.00'),
            cess_percent=Decimal('0'),
            effective_from=timezone.now() - timedelta(days=1),
        )
        for item in (self.burger, self.fries, self.combo):
            item.tax_category = food_tax
            item.tax_category_locked = True
            item.save(update_fields=['tax_category', 'tax_category_locked'])

        inv_category = InventoryCategory.objects.create(restaurant=self.restaurant, name='Pantry')
        self.patty_stock = InventoryItem.objects.create(
            restaurant=self.restaurant,
            category=inv_category,
            name='Patty',
            unit=InventoryItem.Unit.PIECE,
            current_qty=Decimal('20'),
            reorder_qty=Decimal('2'),
            cost_per_unit=Decimal('10'),
        )
        self.patty_branch_stock = BranchStock.objects.get(
            branch=self.branch,
            inventory_item=self.patty_stock,
        )
        self.patty_branch_stock.current_qty = Decimal('20')
        self.patty_branch_stock.save(update_fields=['current_qty'])
        MenuItemIngredient.objects.create(
            menu_item=self.burger,
            inventory_item=self.patty_stock,
            quantity_used=Decimal('1'),
        )

    def _create_confirmed_pos_order(self, *, combo_quantity: int = 1) -> Order:
        order = Order.objects.create(
            order_number='RB-POS-0001',
            user=self.owner,
            restaurant=self.restaurant,
            branch=self.branch,
            service_type=Order.ServiceType.DINE_IN,
            order_source=Order.OrderSource.POS,
            status=Order.Status.CONFIRMED,
            subtotal=Decimal('180.00') * combo_quantity,
            tax_amount=Decimal('0'),
            total_amount=Decimal('180.00') * combo_quantity,
        )
        OrderItem.objects.create(
            order=order,
            menu_item=self.combo,
            menu_item_name=self.combo.name,
            quantity=combo_quantity,
            unit_price=Decimal('180.00'),
            item_total=Decimal('180.00') * combo_quantity,
            components_snapshot=build_order_components_snapshot(self.combo),
        )
        return order

    def test_amend_add_combo_persists_snapshot_and_deducts_inventory(self):
        order = self._create_confirmed_pos_order()
        deduct_stock_for_order(order)
        self.patty_branch_stock.refresh_from_db()
        self.assertEqual(self.patty_branch_stock.current_qty, Decimal('19'))

        result = amend_pos_order(
            order=order,
            user=self.owner,
            add_items=[{'menu_item_id': self.combo.id, 'quantity': 1}],
        )
        added_line = (
            result['order']
            .items.exclude(item_status=OrderItem.ItemStatus.CANCELLED)
            .order_by('-id')
            .first()
        )
        self.assertIsNotNone(added_line.components_snapshot)
        self.assertEqual(len(added_line.components_snapshot), 2)
        self.assertEqual(added_line.components_snapshot[0]['name'], 'Burger')

        kot_line = result['amend_kot_items']['added'][0]
        self.assertTrue(kot_line.get('is_combo'))
        self.assertEqual(len(kot_line['component_sub_lines']), 2)

        self.patty_branch_stock.refresh_from_db()
        self.assertEqual(self.patty_branch_stock.current_qty, Decimal('18'))

    def test_amend_add_combo_kds_groups_as_combo_tile(self):
        order = self._create_confirmed_pos_order()
        amend_pos_order(
            order=order,
            user=self.owner,
            add_items=[{'menu_item_id': self.combo.id, 'quantity': 1}],
        )
        assign_items_to_open_batch(branch_id=self.branch.id, order_id=order.id)
        tiles = get_active_aggregate_groups(branch_id=self.branch.id)
        combo_tiles = [tile for tile in tiles if tile.get('is_combo')]
        self.assertTrue(combo_tiles)
        self.assertEqual(len(combo_tiles[0]['component_sub_lines']), 2)

    def test_takeaway_order_item_serializer_includes_combo_sub_lines(self):
        from rb.takeaway_serializers import TakeawayOrderItemSerializer

        order = self._create_confirmed_pos_order()
        item = order.items.first()
        data = TakeawayOrderItemSerializer(item).data
        self.assertTrue(data['is_combo'])
        self.assertEqual(len(data['component_sub_lines']), 2)
        self.assertEqual(data['component_sub_lines'][0]['name'], 'Burger')

    def test_amend_remove_combo_reverses_inventory(self):
        order = self._create_confirmed_pos_order(combo_quantity=2)
        line = order.items.get()
        deduct_stock_for_order(order)
        self.patty_branch_stock.refresh_from_db()
        self.assertEqual(self.patty_branch_stock.current_qty, Decimal('18'))

        amend_pos_order(
            order=order,
            user=self.owner,
            remove_items=[{'order_item_id': line.id, 'quantity': 2}],
        )
        self.patty_branch_stock.refresh_from_db()
        self.assertEqual(self.patty_branch_stock.current_qty, Decimal('20'))
        line.refresh_from_db()
        self.assertEqual(line.item_status, OrderItem.ItemStatus.CANCELLED)

    def test_amend_reduce_combo_quantity_partial_restock(self):
        order = self._create_confirmed_pos_order(combo_quantity=3)
        line = order.items.get()
        original_snapshot = list(line.components_snapshot)
        deduct_stock_for_order(order)
        self.patty_branch_stock.refresh_from_db()
        self.assertEqual(self.patty_branch_stock.current_qty, Decimal('17'))

        amend_pos_order(
            order=order,
            user=self.owner,
            remove_items=[{'order_item_id': line.id, 'quantity': 1}],
        )
        line.refresh_from_db()
        self.assertEqual(line.quantity, 2)
        self.assertEqual(line.item_status, OrderItem.ItemStatus.ACTIVE)
        self.assertEqual(line.components_snapshot, original_snapshot)

        self.patty_branch_stock.refresh_from_db()
        self.assertEqual(self.patty_branch_stock.current_qty, Decimal('18'))

    def test_format_kot_line_includes_combo_sub_lines(self):
        order = self._create_confirmed_pos_order()
        line = order.items.get()
        kot = _format_kot_line(line, line.quantity)
        self.assertTrue(kot['is_combo'])
        self.assertEqual(kot['component_sub_lines'][0]['name'], 'Burger')

    def test_build_pos_line_items_includes_components_snapshot_for_combo(self):
        lines = build_pos_line_items(
            self.branch.id,
            [{'menu_item_id': self.combo.id, 'quantity': 1}],
        )
        self.assertEqual(len(lines), 1)
        self.assertIsNotNone(lines[0].get('components_snapshot'))
        self.assertEqual(len(lines[0]['components_snapshot']), 2)

    def test_amend_restock_creates_in_transactions_linked_to_order_item(self):
        # REVERSAL = undo prior OUT; Type.IN is fresh stock-in (procurement), not amend restock.
        order = self._create_confirmed_pos_order()
        line = order.items.get()
        deduct_stock_for_order(order)

        amend_pos_order(
            order=order,
            user=self.owner,
            remove_items=[{'order_item_id': line.id, 'quantity': 1}],
        )
        restock_tx = StockTransaction.objects.filter(
            reference_order_item=line,
            transaction_type=StockTransaction.Type.REVERSAL,
        )
        self.assertTrue(restock_tx.exists())
