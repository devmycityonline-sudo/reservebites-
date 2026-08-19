from decimal import Decimal
from datetime import timedelta

from django.test import TestCase
from django.utils import timezone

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

    def test_amend_add_combo_persists_snapshot(self):
        order = self._create_confirmed_pos_order()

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

    def test_amend_remove_combo(self):
        order = self._create_confirmed_pos_order(combo_quantity=2)
        line = order.items.get()

        amend_pos_order(
            order=order,
            user=self.owner,
            remove_items=[{'order_item_id': line.id, 'quantity': 2}],
        )
        line.refresh_from_db()
        self.assertEqual(line.item_status, OrderItem.ItemStatus.CANCELLED)

    def test_amend_reduce_combo_quantity(self):
        order = self._create_confirmed_pos_order(combo_quantity=3)
        line = order.items.get()
        original_snapshot = list(line.components_snapshot)

        amend_pos_order(
            order=order,
            user=self.owner,
            remove_items=[{'order_item_id': line.id, 'quantity': 1}],
        )
        line.refresh_from_db()
        self.assertEqual(line.quantity, 2)
        self.assertEqual(line.item_status, OrderItem.ItemStatus.ACTIVE)
        for original, updated in zip(original_snapshot, line.components_snapshot):
            self.assertEqual(original['name'], updated['name'])
            self.assertEqual(original['unit_price'], updated['unit_price'])
            self.assertEqual(original['quantity'], updated['quantity'])
        self.assertIn('tax_amount', line.components_snapshot[0])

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
