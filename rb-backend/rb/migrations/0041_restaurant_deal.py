# Generated manually for RestaurantDeal model

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0040_platform_models'),
    ]

    operations = [
        migrations.CreateModel(
            name='RestaurantDeal',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('title', models.CharField(max_length=200)),
                ('badge_text', models.CharField(max_length=20)),
                ('description', models.TextField(blank=True, default='')),
                ('discount_type', models.CharField(
                    choices=[('PERCENTAGE', 'Percentage'), ('FLAT', 'Flat Amount')],
                    default='PERCENTAGE',
                    max_length=20,
                )),
                ('discount_value', models.DecimalField(decimal_places=2, default=0, max_digits=10)),
                ('max_discount_cap', models.DecimalField(blank=True, decimal_places=2, max_digits=10, null=True)),
                ('min_order_value', models.DecimalField(decimal_places=2, default=0, max_digits=10)),
                ('applicable_service', models.CharField(
                    choices=[
                        ('all', 'All'),
                        ('delivery', 'Delivery'),
                        ('takeaway', 'Takeaway'),
                        ('dine_in', 'Dine-in'),
                        ('drive_through', 'Drive-through'),
                    ],
                    default='all',
                    max_length=20,
                )),
                ('valid_from', models.DateField()),
                ('valid_till', models.DateField()),
                ('is_active', models.BooleanField(default=True)),
                ('is_featured', models.BooleanField(default=False)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('restaurant', models.ForeignKey(
                    on_delete=django.db.models.deletion.CASCADE,
                    related_name='deals',
                    to='rb.restaurant',
                )),
            ],
            options={
                'db_table': 'restaurant_deals',
                'ordering': ['-created_at'],
            },
        ),
    ]
