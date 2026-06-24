from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0021_order_takeaway_extensions'),
    ]

    operations = [
        migrations.AddField(
            model_name='branch',
            name='accepts_takeaway',
            field=models.BooleanField(default=True),
        ),
    ]
