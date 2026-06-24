from django.db import migrations, models

import rb.models


def add_delivery_to_approved_restaurants(apps, schema_editor):
    Restaurant = apps.get_model('rb', 'Restaurant')
    for restaurant in Restaurant.objects.filter(is_active=True, approval_status='approved'):
        service_types = list(restaurant.service_types or [])
        if 'delivery' not in service_types:
            service_types.append('delivery')
            restaurant.service_types = service_types
            restaurant.save(update_fields=['service_types'])


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0032_deliveryagent_updated_at'),
    ]

    operations = [
        migrations.RunPython(add_delivery_to_approved_restaurants, migrations.RunPython.noop),
        migrations.AlterField(
            model_name='restaurant',
            name='service_types',
            field=models.JSONField(default=rb.models.default_restaurant_service_types),
        ),
    ]
