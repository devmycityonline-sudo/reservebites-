# Generated migration for settlement module expansion

from decimal import Decimal

from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0040_restaurant_settlements'),
    ]

    operations = [
        migrations.AddField(
            model_name='restaurantsettlement',
            name='bank_account_snapshot',
            field=models.JSONField(blank=True, default=dict),
        ),
        migrations.AddField(
            model_name='restaurantsettlement',
            name='commission_rate',
            field=models.DecimalField(decimal_places=2, default=Decimal('15.00'), max_digits=5),
        ),
        migrations.AddField(
            model_name='restaurantsettlement',
            name='branch',
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name='settlements',
                to='rb.branch',
            ),
        ),
        migrations.AlterField(
            model_name='restaurantsettlement',
            name='status',
            field=models.CharField(
                choices=[
                    ('pending', 'Pending'),
                    ('processing', 'Processing'),
                    ('paid', 'Paid'),
                    ('failed', 'Failed'),
                    ('on_hold', 'On Hold'),
                    ('held', 'Held'),
                ],
                default='pending',
                max_length=20,
            ),
        ),
        migrations.CreateModel(
            name='PayoutBankDetail',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('account_holder_name', models.CharField(blank=True, default='', max_length=150)),
                ('account_number', models.CharField(blank=True, default='', max_length=30)),
                ('ifsc_code', models.CharField(blank=True, default='', max_length=11)),
                ('bank_name', models.CharField(blank=True, default='', max_length=150)),
                ('branch_name', models.CharField(blank=True, default='', max_length=150)),
                ('upi_id', models.CharField(blank=True, default='', max_length=100)),
                ('is_verified', models.BooleanField(default=False)),
                ('verified_at', models.DateTimeField(blank=True, null=True)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                (
                    'restaurant',
                    models.OneToOneField(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name='payout_bank_detail',
                        to='rb.restaurant',
                    ),
                ),
                (
                    'verified_by',
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name='verified_payout_banks',
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
            ],
            options={
                'db_table': 'payout_bank_details',
            },
        ),
        migrations.CreateModel(
            name='SettlementOrderLink',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                (
                    'order',
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name='settlement_links',
                        to='rb.order',
                    ),
                ),
                (
                    'settlement',
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name='order_links',
                        to='rb.restaurantsettlement',
                    ),
                ),
            ],
            options={
                'db_table': 'settlement_order_links',
                'unique_together': {('settlement', 'order')},
            },
        ),
    ]
