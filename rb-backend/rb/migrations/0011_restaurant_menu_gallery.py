from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0010_restaurant_gallery_fields'),
    ]

    operations = [
        migrations.AddField(
            model_name='restaurant',
            name='menu_gallery',
            field=models.JSONField(blank=True, default=list),
        ),
    ]
