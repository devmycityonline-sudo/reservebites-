from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0048_order_bill_and_branch_billing'),
    ]

    operations = [
        migrations.AlterField(
            model_name='bill',
            name='status',
            field=models.CharField(
                choices=[
                    ('unpaid', 'Unpaid'),
                    ('paid', 'Paid'),
                    ('cancelled', 'Cancelled'),
                ],
                default='unpaid',
                max_length=20,
            ),
        ),
    ]
