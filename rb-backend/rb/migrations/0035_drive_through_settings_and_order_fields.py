from decimal import Decimal

from django.db import migrations, models


def default_pickup_slots():
    return [
        {'label': '15 min', 'minutes': 15},
        {'label': '30 min', 'minutes': 30},
    ]


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0034_alter_customeraddress_coordinates'),
    ]

    operations = [
        migrations.AddField(
            model_name='order',
            name='pickup_slot',
            field=models.CharField(blank=True, default='', max_length=50),
        ),
        migrations.AddField(
            model_name='order',
            name='pickup_minutes',
            field=models.PositiveIntegerField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name='order',
            name='customer_vehicle_type',
            field=models.CharField(blank=True, default='', max_length=30),
        ),
        migrations.AddField(
            model_name='order',
            name='customer_vehicle_number',
            field=models.CharField(blank=True, default='', max_length=30),
        ),
        migrations.AddField(
            model_name='order',
            name='platform_fee',
            field=models.DecimalField(decimal_places=2, default=Decimal('0'), max_digits=8),
        ),
        migrations.CreateModel(
            name='DriveThroughSettings',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('is_enabled', models.BooleanField(default=True)),
                ('allow_asap', models.BooleanField(default=True)),
                ('asap_prep_minutes', models.PositiveIntegerField(default=10)),
                ('pickup_time_slots', models.JSONField(default=default_pickup_slots)),
                ('min_pickup_minutes', models.PositiveIntegerField(default=10)),
                ('max_pickup_minutes', models.PositiveIntegerField(default=60)),
                ('lane_fee', models.DecimalField(decimal_places=2, default=Decimal('15.00'), max_digits=6)),
                ('platform_fee', models.DecimalField(decimal_places=2, default=Decimal('9.00'), max_digits=6)),
                ('operating_hours', models.JSONField(blank=True, default=dict)),
                ('preparation_note', models.CharField(blank=True, default='', max_length=255)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('branch', models.OneToOneField(on_delete=models.deletion.CASCADE, related_name='drive_through_settings', to='rb.branch')),
            ],
            options={
                'db_table': 'drive_through_settings',
            },
        ),
    ]
