# Generated manually for PetPooja-style per-outlet pricing

from decimal import Decimal
from django.db import migrations, models


def set_is_configured_from_prices(apps, schema_editor):
    SuperadminPricingConfig = apps.get_model('rb', 'SuperadminPricingConfig')
    for row in SuperadminPricingConfig.objects.all():
        row.is_configured = row.per_outlet_price > Decimal('0.00')
        row.save(update_fields=['is_configured'])


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0081_restaurant_number_of_outlets'),
    ]

    operations = [
        migrations.RenameField(
            model_name='superadminpricingconfig',
            old_name='base_plan_price',
            new_name='per_outlet_price',
        ),
        migrations.AddField(
            model_name='superadminpricingconfig',
            name='is_configured',
            field=models.BooleanField(
                default=False,
                help_text='True once superadmin has saved a non-zero per-outlet price.',
            ),
        ),
        migrations.AlterField(
            model_name='billingadjustmentlog',
            name='reason',
            field=models.CharField(
                choices=[
                    ('initial_provision', 'Initial provision'),
                    ('branch_added', 'Branch added'),
                    ('device_increase', 'Device increase'),
                    ('device_decrease', 'Device decrease'),
                ],
                max_length=30,
            ),
        ),
        migrations.RunPython(set_is_configured_from_prices, migrations.RunPython.noop),
    ]
