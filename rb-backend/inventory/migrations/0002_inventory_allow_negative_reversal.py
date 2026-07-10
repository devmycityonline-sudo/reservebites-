from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('inventory', '0001_initial'),
    ]

    operations = [
        migrations.AddField(
            model_name='inventoryitem',
            name='allow_negative',
            field=models.BooleanField(default=False),
        ),
        migrations.AlterField(
            model_name='stocktransaction',
            name='transaction_type',
            field=models.CharField(
                choices=[
                    ('IN', 'Stock In'),
                    ('OUT', 'Stock Out'),
                    ('WASTE', 'Wastage'),
                    ('ADJUST', 'Adjustment'),
                    ('REVERSAL', 'Reversal'),
                ],
                max_length=10,
            ),
        ),
    ]
