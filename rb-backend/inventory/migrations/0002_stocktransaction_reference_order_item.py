from django.db import migrations, models
import django.db.models.deletion


def backfill_reference_order_item(apps, schema_editor):
    StockTransaction = apps.get_model('inventory', 'StockTransaction')
    OrderItem = apps.get_model('rb', 'OrderItem')
    MenuItemIngredient = apps.get_model('inventory', 'MenuItemIngredient')

    for tx in StockTransaction.objects.filter(
        reference_order_item__isnull=True,
        reference_order_id__isnull=False,
    ):
        order_id = tx.reference_order_id
        inv_id = tx.inventory_item_id
        for order_item in OrderItem.objects.filter(order_id=order_id):
            menu_item_ids = []
            if order_item.menu_item_id:
                menu_item_ids.append(order_item.menu_item_id)
            snapshot = order_item.components_snapshot or []
            for row in snapshot:
                component_id = row.get('menu_item_id')
                if component_id:
                    menu_item_ids.append(component_id)
            if not menu_item_ids:
                continue
            if MenuItemIngredient.objects.filter(
                menu_item_id__in=menu_item_ids,
                inventory_item_id=inv_id,
            ).exists():
                tx.reference_order_item_id = order_item.id
                tx.save(update_fields=['reference_order_item_id'])
                break


class Migration(migrations.Migration):

    dependencies = [
        ('inventory', '0001_initial'),
        ('rb', '0075_orderitem_components_snapshot'),
    ]

    operations = [
        migrations.AddField(
            model_name='stocktransaction',
            name='reference_order_item',
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name='stock_transactions',
                to='rb.orderitem',
            ),
        ),
        migrations.RunPython(backfill_reference_order_item, migrations.RunPython.noop),
    ]
