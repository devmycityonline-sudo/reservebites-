from decimal import Decimal

from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0050_branch_delivery_fee_and_bill_payments'),
    ]

    operations = [
        migrations.AddField(
            model_name='order',
            name='is_split',
            field=models.BooleanField(default=False),
        ),
        migrations.AddField(
            model_name='orderitem',
            name='item_status',
            field=models.CharField(
                choices=[('active', 'Active'), ('cancelled', 'Cancelled')],
                default='active',
                max_length=20,
            ),
        ),
        migrations.AddField(
            model_name='orderitem',
            name='removed_at',
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AlterField(
            model_name='bill',
            name='status',
            field=models.CharField(
                choices=[
                    ('unpaid', 'Unpaid'),
                    ('paid', 'Paid'),
                    ('cancelled', 'Cancelled'),
                    ('voided', 'Voided'),
                ],
                default='unpaid',
                max_length=20,
            ),
        ),
        migrations.CreateModel(
            name='OrderAmendment',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('amend_number', models.PositiveIntegerField(default=1)),
                ('added_items', models.JSONField(default=list)),
                ('removed_items', models.JSONField(default=list)),
                ('note', models.CharField(blank=True, default='', max_length=255)),
                ('amended_at', models.DateTimeField(auto_now_add=True)),
                ('amended_by', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='order_amendments', to='rb.user')),
                ('order', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='amendments', to='rb.order')),
            ],
            options={
                'db_table': 'order_amendments',
                'ordering': ['amended_at'],
            },
        ),
        migrations.CreateModel(
            name='OrderItemAmendment',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('quantity_removed', models.PositiveIntegerField()),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('order_amendment', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='item_reductions', to='rb.orderamendment')),
                ('order_item', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='amendment_logs', to='rb.orderitem')),
            ],
            options={
                'db_table': 'order_item_amendments',
            },
        ),
        migrations.CreateModel(
            name='SplitBill',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('split_index', models.PositiveIntegerField()),
                ('label', models.CharField(blank=True, default='', max_length=50)),
                ('item_allocations', models.JSONField(default=list)),
                ('subtotal', models.DecimalField(decimal_places=2, max_digits=10)),
                ('service_charge_amount', models.DecimalField(decimal_places=2, default=Decimal('0.00'), max_digits=10)),
                ('gst_amount', models.DecimalField(decimal_places=2, default=Decimal('0.00'), max_digits=10)),
                ('delivery_fee', models.DecimalField(decimal_places=2, default=Decimal('0.00'), max_digits=10)),
                ('discount_amount', models.DecimalField(decimal_places=2, default=Decimal('0.00'), max_digits=10)),
                ('total', models.DecimalField(decimal_places=2, max_digits=10)),
                ('amount_paid', models.DecimalField(decimal_places=2, default=Decimal('0.00'), max_digits=10)),
                ('status', models.CharField(choices=[('unpaid', 'Unpaid'), ('paid', 'Paid'), ('cancelled', 'Cancelled')], default='unpaid', max_length=20)),
                ('paid_at', models.DateTimeField(blank=True, null=True)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('parent_order', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='split_bills', to='rb.order')),
            ],
            options={
                'db_table': 'split_bills',
                'ordering': ['split_index'],
            },
        ),
        migrations.AddConstraint(
            model_name='splitbill',
            constraint=models.UniqueConstraint(fields=('parent_order', 'split_index'), name='unique_split_index_per_order'),
        ),
        migrations.CreateModel(
            name='SplitBillPayment',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('amount', models.DecimalField(decimal_places=2, max_digits=10)),
                ('method', models.CharField(choices=[('cash', 'Cash'), ('card', 'Card'), ('upi', 'UPI'), ('wallet', 'Wallet')], max_length=30)),
                ('reference_number', models.CharField(blank=True, default='', max_length=100)),
                ('recorded_at', models.DateTimeField(auto_now_add=True)),
                ('recorded_by', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='recorded_split_bill_payments', to='rb.user')),
                ('split_bill', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='payments', to='rb.splitbill')),
            ],
            options={
                'db_table': 'split_bill_payments',
                'ordering': ['recorded_at'],
            },
        ),
    ]
