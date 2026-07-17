from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0087_part_f_activation_grace'),
    ]

    operations = [
        migrations.AddField(
            model_name='saasbillingconfig',
            name='trial_enabled',
            field=models.BooleanField(
                default=True,
                help_text='When false, new restaurants start as pending_activation with no plan until one is chosen.',
            ),
        ),
    ]
