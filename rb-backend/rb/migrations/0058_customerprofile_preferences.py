from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0057_restaurant_favorite'),
    ]

    operations = [
        migrations.AddField(
            model_name='customerprofile',
            name='cuisine_preferences',
            field=models.JSONField(default=list),
        ),
        migrations.AddField(
            model_name='customerprofile',
            name='preferred_city',
            field=models.CharField(blank=True, default='', max_length=100),
        ),
    ]
