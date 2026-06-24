from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0022_offer'),
    ]

    operations = [
        migrations.AddField(
            model_name='offer',
            name='service_types',
            field=models.JSONField(
                blank=True,
                default=list,
                help_text='Empty list means the offer applies to all services (delivery, dine-in, etc.).',
            ),
        ),
    ]
