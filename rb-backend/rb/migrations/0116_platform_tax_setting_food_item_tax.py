"""PlatformTaxSetting singleton + FoodItem.tax_category FK."""

from decimal import Decimal

from django.db import migrations, models
import django.db.models.deletion
from django.utils import timezone


def seed_platform_tax_setting(apps, schema_editor):
    TaxCategory = apps.get_model('rb', 'TaxCategory')
    TaxCategoryVersion = apps.get_model('rb', 'TaxCategoryVersion')
    PlatformTaxSetting = apps.get_model('rb', 'PlatformTaxSetting')

    now = timezone.now()
    food_cat, _ = TaxCategory.objects.get_or_create(
        name='Standard Food (5%)',
        defaults={
            'hsn_sac_code': '996331',
            'applies_to': 'food',
            'is_active': True,
            'is_system': True,
        },
    )
    if not TaxCategoryVersion.objects.filter(tax_category_id=food_cat.id).exists():
        TaxCategoryVersion.objects.create(
            tax_category_id=food_cat.id,
            cgst_percent=Decimal('2.50'),
            sgst_percent=Decimal('2.50'),
            igst_percent=Decimal('5.00'),
            cess_percent=Decimal('0'),
            effective_from=now,
            effective_to=None,
        )

    PlatformTaxSetting.objects.update_or_create(
        pk=1,
        defaults={'default_tax_category_id': food_cat.id},
    )


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0115_timeslot_closes_next_day'),
    ]

    operations = [
        migrations.CreateModel(
            name='PlatformTaxSetting',
            fields=[
                (
                    'id',
                    models.BigAutoField(
                        auto_created=True,
                        primary_key=True,
                        serialize=False,
                        verbose_name='ID',
                    ),
                ),
                ('updated_at', models.DateTimeField(auto_now=True)),
                (
                    'default_tax_category',
                    models.ForeignKey(
                        help_text='Fallback tax category when item and food-category overrides are unset.',
                        on_delete=django.db.models.deletion.PROTECT,
                        related_name='platform_tax_settings',
                        to='rb.taxcategory',
                    ),
                ),
            ],
            options={
                'db_table': 'platform_tax_settings',
            },
        ),
        migrations.AddField(
            model_name='fooditem',
            name='tax_category',
            field=models.ForeignKey(
                blank=True,
                help_text='Optional item-level tax override; null uses category then platform default.',
                null=True,
                on_delete=django.db.models.deletion.PROTECT,
                related_name='food_items',
                to='rb.taxcategory',
            ),
        ),
        migrations.RunPython(seed_platform_tax_setting, migrations.RunPython.noop),
    ]
