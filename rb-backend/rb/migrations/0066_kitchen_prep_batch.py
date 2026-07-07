# Generated manually for KitchenPrepBatch aggregation

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('menu', '0001_initial'),
        ('rb', '0065_rename_loyalty_txn_user_type_idx_loyalty_tra_user_id_3de796_idx_and_more'),
    ]

    operations = [
        migrations.CreateModel(
            name='KitchenPrepBatch',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('addons_snapshot_hash', models.CharField(db_index=True, max_length=64)),
                ('special_instructions_normalized', models.CharField(blank=True, default='', max_length=500)),
                (
                    'status',
                    models.CharField(
                        choices=[
                            ('open', 'Open'),
                            ('preparing', 'Preparing'),
                            ('ready', 'Ready'),
                            ('closed', 'Closed'),
                        ],
                        default='open',
                        max_length=20,
                    ),
                ),
                ('started_at', models.DateTimeField(blank=True, null=True)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                (
                    'branch',
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name='kitchen_prep_batches',
                        to='rb.branch',
                    ),
                ),
                (
                    'menu_item',
                    models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, to='menu.menuitem'),
                ),
                (
                    'variant',
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        to='menu.menuitemvariant',
                    ),
                ),
            ],
            options={
                'db_table': 'kitchen_prep_batches',
            },
        ),
        migrations.AddField(
            model_name='orderitem',
            name='prep_batch',
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name='order_items',
                to='rb.kitchenprepbatch',
            ),
        ),
        migrations.AddIndex(
            model_name='kitchenprepbatch',
            index=models.Index(fields=['branch', 'status'], name='kitchen_pre_branch__a8f3c2_idx'),
        ),
        migrations.AddIndex(
            model_name='kitchenprepbatch',
            index=models.Index(
                fields=[
                    'branch',
                    'menu_item',
                    'variant',
                    'addons_snapshot_hash',
                    'special_instructions_normalized',
                    'status',
                ],
                name='kitchen_pre_branch__f4e1b9_idx',
            ),
        ),
    ]
