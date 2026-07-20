from decimal import Decimal

from django.db import migrations, models


def km_to_meters(apps, schema_editor):
    Restaurant = apps.get_model('rb', 'Restaurant')
    for restaurant in Restaurant.objects.exclude(restaurant_radius_km__isnull=True):
        km = restaurant.restaurant_radius_km
        if km is None:
            continue
        meters = int(round(float(km) * 1000))
        restaurant.restaurant_radius_m = max(1, meters)
        restaurant.save(update_fields=['restaurant_radius_m'])


def meters_to_km(apps, schema_editor):
    Restaurant = apps.get_model('rb', 'Restaurant')
    for restaurant in Restaurant.objects.exclude(restaurant_radius_m__isnull=True):
        meters = restaurant.restaurant_radius_m
        if meters is None:
            continue
        restaurant.restaurant_radius_km = Decimal(str(round(meters / 1000.0, 2)))
        restaurant.save(update_fields=['restaurant_radius_km'])


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0094_merge_20260720_1203'),
        ('rb', '0096_decimal_radius_km'),
    ]

    operations = [
        migrations.AddField(
            model_name='restaurant',
            name='restaurant_radius_m',
            field=models.PositiveIntegerField(blank=True, null=True),
        ),
        migrations.RunPython(km_to_meters, meters_to_km),
        migrations.RemoveField(
            model_name='restaurant',
            name='restaurant_radius_km',
        ),
    ]
