import uuid

from django.db import migrations, models


def backfill_view_tokens(apps, schema_editor):
    Restaurant = apps.get_model('rb', 'Restaurant')
    for restaurant in Restaurant.objects.all():
        restaurant.application_view_token = uuid.uuid4()
        restaurant.save(update_fields=['application_view_token'])


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0008_restaurant_registration_extended_fields'),
    ]

    operations = [
        migrations.AddField(
            model_name='restaurant',
            name='application_view_token',
            field=models.UUIDField(editable=False, null=True, unique=True),
        ),
        migrations.RunPython(backfill_view_tokens, migrations.RunPython.noop),
        migrations.AlterField(
            model_name='restaurant',
            name='application_view_token',
            field=models.UUIDField(default=uuid.uuid4, editable=False, unique=True),
        ),
    ]
