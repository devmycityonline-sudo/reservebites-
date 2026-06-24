from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0031_deliveryagent_rejection_reason'),
    ]

    operations = [
        migrations.AddField(
            model_name='deliveryagent',
            name='updated_at',
            field=models.DateTimeField(auto_now=True),
        ),
    ]
