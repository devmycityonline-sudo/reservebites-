from django.db import migrations, models
import django.db.models.deletion
from django.conf import settings


class Migration(migrations.Migration):

    dependencies = [
        ('inventory', '0003_branch_stock_and_transfers'),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
        ('rb', '0078_branch_is_warehouse'),
    ]

    operations = [
        migrations.CreateModel(
            name='StockAudit',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('status', models.CharField(choices=[('draft', 'Draft'), ('in_progress', 'In Progress'), ('completed', 'Completed')], default='draft', max_length=20)),
                ('started_at', models.DateTimeField(auto_now_add=True)),
                ('completed_at', models.DateTimeField(blank=True, null=True)),
                ('branch', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='stock_audits', to='rb.branch')),
                ('initiated_by', models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name='stock_audits_initiated', to=settings.AUTH_USER_MODEL)),
                ('restaurant', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='stock_audits', to='rb.restaurant')),
            ],
            options={
                'db_table': 'stock_audits',
                'ordering': ['-started_at'],
            },
        ),
        migrations.CreateModel(
            name='StockAuditLine',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('system_qty', models.DecimalField(decimal_places=3, max_digits=10)),
                ('counted_qty', models.DecimalField(blank=True, decimal_places=3, max_digits=10, null=True)),
                ('notes', models.TextField(blank=True, default='')),
                ('audit', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='lines', to='inventory.stockaudit')),
                ('inventory_item', models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name='audit_lines', to='inventory.inventoryitem')),
            ],
            options={
                'db_table': 'stock_audit_lines',
                'ordering': ['inventory_item__name'],
                'unique_together': {('audit', 'inventory_item')},
            },
        ),
        migrations.AddField(
            model_name='stocktransaction',
            name='reference_audit',
            field=models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='stock_transactions', to='inventory.stockaudit'),
        ),
    ]
