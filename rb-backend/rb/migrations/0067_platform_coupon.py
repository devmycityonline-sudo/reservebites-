from decimal import Decimal

from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0066_marketing_experiments'),
    ]

    operations = [
        migrations.CreateModel(
            name='PlatformCoupon',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('code', models.CharField(max_length=50, unique=True)),
                (
                    'discount_type',
                    models.CharField(
                        choices=[
                            ('percent', 'Percentage'),
                            ('flat', 'Flat amount'),
                            ('free_delivery', 'Free delivery'),
                        ],
                        default='percent',
                        max_length=20,
                    ),
                ),
                ('discount_value', models.DecimalField(decimal_places=2, default=Decimal('0.00'), max_digits=10)),
                ('max_discount', models.DecimalField(blank=True, decimal_places=2, max_digits=10, null=True)),
                ('min_order_amount', models.DecimalField(decimal_places=2, default=Decimal('0.00'), max_digits=10)),
                ('valid_from', models.DateTimeField()),
                ('valid_until', models.DateTimeField(blank=True, null=True)),
                ('usage_limit', models.PositiveIntegerField(blank=True, null=True)),
                ('usage_count', models.PositiveIntegerField(default=0)),
                ('is_active', models.BooleanField(default=True)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                (
                    'restaurant',
                    models.ForeignKey(
                        blank=True,
                        help_text='Null = platform-wide coupon.',
                        null=True,
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name='platform_coupons',
                        to='rb.restaurant',
                    ),
                ),
            ],
            options={
                'db_table': 'platform_coupons',
                'ordering': ['-created_at'],
            },
        ),
    ]
