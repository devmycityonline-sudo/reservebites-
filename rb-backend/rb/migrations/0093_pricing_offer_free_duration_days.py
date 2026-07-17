from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0092_manual_offline_billing_audit'),
    ]

    operations = [
        migrations.AddField(
            model_name='pricingoffer',
            name='free_duration_days',
            field=models.PositiveIntegerField(
                default=0,
                help_text='Additional free days after activation or coupon redeem (added to free months).',
            ),
        ),
        migrations.AlterField(
            model_name='pricingoffer',
            name='free_duration_months',
            field=models.PositiveIntegerField(
                default=0,
                help_text='After activation or coupon redeem, skip charges for this many months.',
            ),
        ),
    ]
