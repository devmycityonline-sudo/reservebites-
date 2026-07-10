from decimal import Decimal

from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion


def seed_branch_stock_and_backfill(apps, schema_editor):
    """
    For each existing InventoryItem, create BranchStock rows for every active branch.
    Full legacy current_qty is assigned to the primary branch (or first active branch);
    all other branches start at zero — true per-branch splits are unknown from single-pool data.
    """
    InventoryItem = apps.get_model('inventory', 'InventoryItem')
    BranchStock = apps.get_model('inventory', 'BranchStock')
    Branch = apps.get_model('rb', 'Branch')
    StockTransaction = apps.get_model('inventory', 'StockTransaction')
    LowStockAlert = apps.get_model('inventory', 'LowStockAlert')
    PurchaseRequest = apps.get_model('inventory', 'PurchaseRequest')

    for item in InventoryItem.objects.all().iterator():
        branches = list(
            Branch.objects.filter(restaurant_id=item.restaurant_id, is_active=True).order_by(
                '-is_primary', 'id'
            )
        )
        if not branches:
            continue
        primary_id = branches[0].id
        for branch in branches:
            qty = item.current_qty if branch.id == primary_id else Decimal('0')
            BranchStock.objects.get_or_create(
                branch_id=branch.id,
                inventory_item_id=item.id,
                defaults={'current_qty': qty},
            )

    for tx in StockTransaction.objects.filter(branch__isnull=True).select_related('inventory_item').iterator():
        branch = (
            Branch.objects.filter(
                restaurant_id=tx.inventory_item.restaurant_id,
                is_active=True,
            )
            .order_by('-is_primary', 'id')
            .first()
        )
        if branch:
            tx.branch_id = branch.id
            tx.save(update_fields=['branch_id'])

    for alert in LowStockAlert.objects.filter(branch__isnull=True).select_related('inventory_item').iterator():
        branch = (
            Branch.objects.filter(
                restaurant_id=alert.restaurant_id,
                is_active=True,
            )
            .order_by('-is_primary', 'id')
            .first()
        )
        if branch:
            alert.branch_id = branch.id
            alert.save(update_fields=['branch_id'])

    for pr in PurchaseRequest.objects.filter(branch__isnull=True).select_related('inventory_item').iterator():
        branch = (
            Branch.objects.filter(
                restaurant_id=pr.restaurant_id,
                is_active=True,
            )
            .order_by('-is_primary', 'id')
            .first()
        )
        if branch:
            pr.branch_id = branch.id
            pr.save(update_fields=['branch_id'])


def noop_reverse(apps, schema_editor):
    pass


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0001_initial'),
        ('inventory', '0002_inventory_allow_negative_reversal'),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name='BranchStock',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('current_qty', models.DecimalField(decimal_places=3, default=Decimal('0'), max_digits=10)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                (
                    'branch',
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name='branch_stocks',
                        to='rb.branch',
                    ),
                ),
                (
                    'inventory_item',
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name='branch_stocks',
                        to='inventory.inventoryitem',
                    ),
                ),
            ],
            options={
                'db_table': 'inventory_branch_stocks',
                'ordering': ['inventory_item__name'],
                'unique_together': {('branch', 'inventory_item')},
            },
        ),
        migrations.AddField(
            model_name='stocktransaction',
            name='branch',
            field=models.ForeignKey(
                null=True,
                blank=True,
                on_delete=django.db.models.deletion.PROTECT,
                related_name='stock_transactions',
                to='rb.branch',
            ),
        ),
        migrations.AddField(
            model_name='lowstockalert',
            name='branch',
            field=models.ForeignKey(
                null=True,
                blank=True,
                on_delete=django.db.models.deletion.CASCADE,
                related_name='low_stock_alerts',
                to='rb.branch',
            ),
        ),
        migrations.AddField(
            model_name='purchaserequest',
            name='branch',
            field=models.ForeignKey(
                null=True,
                blank=True,
                on_delete=django.db.models.deletion.CASCADE,
                related_name='purchase_requests',
                to='rb.branch',
            ),
        ),
        migrations.RunPython(seed_branch_stock_and_backfill, noop_reverse),
        migrations.AlterField(
            model_name='stocktransaction',
            name='branch',
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.PROTECT,
                related_name='stock_transactions',
                to='rb.branch',
            ),
        ),
        migrations.AlterField(
            model_name='lowstockalert',
            name='branch',
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.CASCADE,
                related_name='low_stock_alerts',
                to='rb.branch',
            ),
        ),
        migrations.AlterField(
            model_name='purchaserequest',
            name='branch',
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.CASCADE,
                related_name='purchase_requests',
                to='rb.branch',
            ),
        ),
        migrations.AlterUniqueTogether(
            name='lowstockalert',
            unique_together=set(),
        ),
        migrations.AddConstraint(
            model_name='lowstockalert',
            constraint=models.UniqueConstraint(
                condition=models.Q(('is_resolved', False)),
                fields=('inventory_item', 'branch'),
                name='unique_unresolved_low_stock_alert_per_branch',
            ),
        ),
        migrations.AlterField(
            model_name='stocktransaction',
            name='transaction_type',
            field=models.CharField(
                choices=[
                    ('IN', 'Stock In'),
                    ('OUT', 'Stock Out'),
                    ('WASTE', 'Wastage'),
                    ('ADJUST', 'Adjustment'),
                    ('REVERSAL', 'Reversal'),
                    ('TRANSFER_OUT', 'Transfer Out'),
                    ('TRANSFER_IN', 'Transfer In'),
                ],
                max_length=15,
            ),
        ),
        migrations.CreateModel(
            name='StockTransfer',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                (
                    'status',
                    models.CharField(
                        choices=[
                            ('requested', 'Requested'),
                            ('approved', 'Approved'),
                            ('rejected', 'Rejected'),
                            ('in_transit', 'In Transit'),
                            ('received', 'Received'),
                            ('cancelled', 'Cancelled'),
                        ],
                        default='requested',
                        max_length=20,
                    ),
                ),
                ('notes', models.TextField(blank=True, default='')),
                ('requested_at', models.DateTimeField(auto_now_add=True)),
                ('approved_at', models.DateTimeField(blank=True, null=True)),
                ('sent_at', models.DateTimeField(blank=True, null=True)),
                ('received_at', models.DateTimeField(blank=True, null=True)),
                (
                    'approved_by',
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name='stock_transfers_approved',
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
                (
                    'destination_branch',
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.PROTECT,
                        related_name='incoming_stock_transfers',
                        to='rb.branch',
                    ),
                ),
                (
                    'received_by',
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name='stock_transfers_received',
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
                (
                    'requested_by',
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.PROTECT,
                        related_name='stock_transfers_requested',
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
                (
                    'restaurant',
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name='stock_transfers',
                        to='rb.restaurant',
                    ),
                ),
                (
                    'source_branch',
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.PROTECT,
                        related_name='outgoing_stock_transfers',
                        to='rb.branch',
                    ),
                ),
            ],
            options={
                'db_table': 'stock_transfers',
                'ordering': ['-requested_at'],
            },
        ),
        migrations.CreateModel(
            name='StockTransferItem',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('quantity_requested', models.DecimalField(decimal_places=3, max_digits=10)),
                ('quantity_sent', models.DecimalField(blank=True, decimal_places=3, max_digits=10, null=True)),
                ('quantity_received', models.DecimalField(blank=True, decimal_places=3, max_digits=10, null=True)),
                (
                    'inventory_item',
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.PROTECT,
                        related_name='transfer_lines',
                        to='inventory.inventoryitem',
                    ),
                ),
                (
                    'transfer',
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name='lines',
                        to='inventory.stocktransfer',
                    ),
                ),
            ],
            options={
                'db_table': 'stock_transfer_items',
                'unique_together': {('transfer', 'inventory_item')},
            },
        ),
        migrations.AddField(
            model_name='stocktransaction',
            name='reference_transfer',
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name='stock_transactions',
                to='inventory.stocktransfer',
            ),
        ),
    ]
