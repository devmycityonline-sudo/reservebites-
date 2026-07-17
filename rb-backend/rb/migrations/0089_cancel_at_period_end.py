from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0088_saas_trial_enabled'),
    ]

    operations = [
        migrations.AddField(
            model_name='restaurantsubscription',
            name='cancel_at_period_end',
            field=models.BooleanField(
                default=False,
                help_text='When true, subscription stays active until current_period_end then becomes cancelled.',
            ),
        ),
    ]
