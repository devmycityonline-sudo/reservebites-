from decimal import Decimal

from django.db import migrations, models


def seed_branch_addon(apps, schema_editor):
    AddonModule = apps.get_model('rb', 'AddonModule')
    AddonModule.objects.get_or_create(
        code='branch',
        defaults={
            'name': 'Extra branch',
            'description': 'Additional outlet beyond the branches included in your plan.',
            'billing_unit': 'flat_per_branch',
            'price_monthly': Decimal('0.00'),
            'price_annual': Decimal('0.00'),
            'is_active': True,
        },
    )


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0119_merge_20260821_1140'),
    ]

    operations = [
        migrations.AddField(
            model_name='subscriptionplan',
            name='included_branches',
            field=models.PositiveIntegerField(
                default=1,
                help_text='Outlets included in the plan price. Extra branches are billed at the per-branch plan rate.',
            ),
        ),
        migrations.AddField(
            model_name='subscriptionplan',
            name='included_captain_app',
            field=models.PositiveIntegerField(
                default=1,
                help_text='1 = Captain App included per branch. 0 = sold as a branch add-on.',
            ),
        ),
        migrations.AlterField(
            model_name='addonmodule',
            name='code',
            field=models.CharField(
                choices=[
                    ('kiosk', 'Kiosk'),
                    ('kds', 'KDS'),
                    ('pos', 'POS'),
                    ('captain_app', 'Captain App'),
                    ('branch', 'Extra branch'),
                    ('delivery', 'Delivery'),
                ],
                max_length=30,
                unique=True,
            ),
        ),
        migrations.RunPython(seed_branch_addon, migrations.RunPython.noop),
    ]
