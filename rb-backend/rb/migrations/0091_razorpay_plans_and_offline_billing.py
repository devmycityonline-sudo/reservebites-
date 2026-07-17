from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0090_backfill_branch_device_addons'),
    ]

    operations = [
        migrations.AddField(
            model_name='subscriptionplan',
            name='razorpay_plan_id_monthly',
            field=models.CharField(
                blank=True,
                default='',
                help_text='Razorpay Plan id for monthly per-branch billing.',
                max_length=100,
            ),
        ),
        migrations.AddField(
            model_name='subscriptionplan',
            name='razorpay_plan_id_annual',
            field=models.CharField(
                blank=True,
                default='',
                help_text='Razorpay Plan id for annual per-branch billing.',
                max_length=100,
            ),
        ),
        migrations.AddField(
            model_name='saasbillingconfig',
            name='manual_offline_billing',
            field=models.BooleanField(
                default=False,
                help_text=(
                    'When true, activation and renewals may proceed without Razorpay '
                    '(superadmin opt-in for offline/manual billing only).'
                ),
            ),
        ),
    ]
