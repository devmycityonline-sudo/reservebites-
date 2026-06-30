# Generated manually for checkout payment order_type field

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0054_customer_checkout_payment_session'),
    ]

    operations = [
        migrations.AddField(
            model_name='customercheckoutpaymentsession',
            name='order_type',
            field=models.CharField(db_index=True, default='delivery_dine_in', max_length=30),
        ),
    ]
