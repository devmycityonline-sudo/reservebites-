from django.db import migrations, models


def seed_solo(apps, schema_editor):
    SaaSBillingConfig = apps.get_model('rb', 'SaaSBillingConfig')
    SaaSBillingConfig.objects.get_or_create(pk=1, defaults={'trial_period_days': 14})


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0085_saas_plans_billing'),
    ]

    operations = [
        migrations.CreateModel(
            name='SaaSBillingConfig',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('trial_period_days', models.PositiveIntegerField(default=14, help_text='Free trial length in days for new RestaurantSubscription rows.')),
                ('updated_at', models.DateTimeField(auto_now=True)),
            ],
            options={
                'verbose_name': 'SaaS billing config',
                'verbose_name_plural': 'SaaS billing config',
                'db_table': 'saas_billing_config',
            },
        ),
        migrations.RunPython(seed_solo, migrations.RunPython.noop),
    ]
