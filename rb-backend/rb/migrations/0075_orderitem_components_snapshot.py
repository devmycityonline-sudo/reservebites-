from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0074_restaurant_application_view_token_expiry'),
    ]

    operations = [
        migrations.AddField(
            model_name='orderitem',
            name='components_snapshot',
            field=models.JSONField(blank=True, default=None, null=True),
        ),
    ]
