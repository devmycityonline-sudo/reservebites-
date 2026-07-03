# Generated manually — extend cart service_type for takeaway and drive-through.

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0055_customercheckoutpaymentsession_order_type'),
    ]

    operations = [
        migrations.AlterField(
            model_name='cart',
            name='service_type',
            field=models.CharField(
                choices=[
                    ('delivery', 'Delivery'),
                    ('dine_in', 'Dine-in'),
                    ('takeaway', 'Takeaway'),
                    ('drive_through', 'Drive Through'),
                ],
                default='delivery',
                max_length=20,
            ),
        ),
    ]
