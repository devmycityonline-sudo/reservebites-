from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0074_restaurant_aadhar_document'),
    ]

    operations = [
        migrations.AddField(
            model_name='restaurant',
            name='is_temporarily_closed',
            field=models.BooleanField(default=False),
        ),
        migrations.AddField(
            model_name='restaurant',
            name='temporarily_closed_until',
            field=models.DateTimeField(blank=True, null=True),
        ),
    ]
