from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0009_restaurant_application_view_token'),
    ]

    operations = [
        migrations.AddField(
            model_name='restaurant',
            name='restaurant_gallery',
            field=models.JSONField(blank=True, default=list),
        ),
        migrations.AddField(
            model_name='restaurant',
            name='food_gallery',
            field=models.JSONField(blank=True, default=list),
        ),
    ]
