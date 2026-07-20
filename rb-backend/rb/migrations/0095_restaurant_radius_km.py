from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0094_merge_20260720_0939'),
    ]

    operations = [
        migrations.AddField(
            model_name='restaurant',
            name='restaurant_radius_km',
            field=models.PositiveIntegerField(blank=True, null=True),
        ),
    ]
