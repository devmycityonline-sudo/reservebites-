from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0120_plan_included_branches_captain'),
    ]

    operations = [
        migrations.AddField(
            model_name='restaurant',
            name='listing_boost_until',
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name='restaurant',
            name='listing_tier',
            field=models.CharField(
                choices=[('standard', 'Standard'), ('premium', 'Premium')],
                default='standard',
                max_length=20,
            ),
        ),
        migrations.AddField(
            model_name='restaurant',
            name='premium_listing_requested',
            field=models.BooleanField(default=False),
        ),
        migrations.AddField(
            model_name='saasbillingconfig',
            name='premium_listing_duration_days',
            field=models.PositiveIntegerField(
                default=30,
                help_text='Days of premium listing visibility granted on activation (register opt-in or billing).',
            ),
        ),
    ]
