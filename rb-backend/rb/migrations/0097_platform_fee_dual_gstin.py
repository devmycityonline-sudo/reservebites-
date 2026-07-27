"""Platform fee tax line + dual GSTIN split fields."""

from decimal import Decimal

from django.db import migrations, models
import django.db.models.deletion
from django.utils import timezone


def seed_platform_fee_category(apps, schema_editor):
    TaxCategory = apps.get_model('rb', 'TaxCategory')
    TaxCategoryVersion = apps.get_model('rb', 'TaxCategoryVersion')
    now = timezone.now()
    cat, _ = TaxCategory.objects.get_or_create(
        name='Platform / Convenience Fee',
        defaults={
            'hsn_sac_code': '998599',
            'applies_to': 'platform',
            'is_active': True,
            'is_system': True,
        },
    )
    if cat.applies_to != 'platform':
        cat.applies_to = 'platform'
        cat.is_system = True
        cat.save(update_fields=['applies_to', 'is_system'])
    if not TaxCategoryVersion.objects.filter(tax_category_id=cat.id).exists():
        TaxCategoryVersion.objects.create(
            tax_category_id=cat.id,
            cgst_percent=Decimal('9.00'),
            sgst_percent=Decimal('9.00'),
            igst_percent=Decimal('18.00'),
            cess_percent=Decimal('0'),
            effective_from=now,
            effective_to=None,
        )


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0096_gst_tax_seed_backfill_trigger'),
    ]

    operations = [
        migrations.AlterField(
            model_name='taxcategory',
            name='applies_to',
            field=models.CharField(
                choices=[
                    ('food', 'Food'),
                    ('beverage', 'Beverage'),
                    ('delivery', 'Delivery fee'),
                    ('packaging', 'Packaging fee'),
                    ('platform', 'Platform / convenience fee'),
                    ('other', 'Other'),
                ],
                default='food',
                max_length=20,
            ),
        ),
        migrations.AddField(
            model_name='platformsettings',
            name='platform_gstin',
            field=models.CharField(blank=True, default='', max_length=20),
        ),
        migrations.AddField(
            model_name='platformsettings',
            name='platform_state',
            field=models.CharField(
                blank=True,
                default='',
                help_text='State for platform-fee IGST vs CGST+SGST (vs customer delivery state).',
                max_length=100,
            ),
        ),
        migrations.AddField(
            model_name='order',
            name='platform_gstin_snapshot',
            field=models.CharField(blank=True, default='', max_length=20),
        ),
        migrations.AddField(
            model_name='order',
            name='restaurant_taxable_value',
            field=models.DecimalField(decimal_places=2, default=0, max_digits=10),
        ),
        migrations.AddField(
            model_name='order',
            name='restaurant_cgst_amount',
            field=models.DecimalField(decimal_places=2, default=0, max_digits=10),
        ),
        migrations.AddField(
            model_name='order',
            name='restaurant_sgst_amount',
            field=models.DecimalField(decimal_places=2, default=0, max_digits=10),
        ),
        migrations.AddField(
            model_name='order',
            name='restaurant_igst_amount',
            field=models.DecimalField(decimal_places=2, default=0, max_digits=10),
        ),
        migrations.AddField(
            model_name='order',
            name='restaurant_cess_amount',
            field=models.DecimalField(decimal_places=2, default=0, max_digits=10),
        ),
        migrations.AddField(
            model_name='order',
            name='restaurant_tax_amount',
            field=models.DecimalField(decimal_places=2, default=0, max_digits=10),
        ),
        migrations.AddField(
            model_name='order',
            name='platform_taxable_value',
            field=models.DecimalField(decimal_places=2, default=0, max_digits=10),
        ),
        migrations.AddField(
            model_name='order',
            name='platform_cgst_amount',
            field=models.DecimalField(decimal_places=2, default=0, max_digits=10),
        ),
        migrations.AddField(
            model_name='order',
            name='platform_sgst_amount',
            field=models.DecimalField(decimal_places=2, default=0, max_digits=10),
        ),
        migrations.AddField(
            model_name='order',
            name='platform_igst_amount',
            field=models.DecimalField(decimal_places=2, default=0, max_digits=10),
        ),
        migrations.AddField(
            model_name='order',
            name='platform_cess_amount',
            field=models.DecimalField(decimal_places=2, default=0, max_digits=10),
        ),
        migrations.AddField(
            model_name='order',
            name='platform_tax_amount',
            field=models.DecimalField(decimal_places=2, default=0, max_digits=10),
        ),
        migrations.AddField(
            model_name='orderitem',
            name='tax_liable_entity',
            field=models.CharField(
                choices=[('restaurant', 'Restaurant'), ('platform', 'Platform')],
                default='restaurant',
                help_text='Which GSTIN this line is filed under.',
                max_length=20,
            ),
        ),
        migrations.CreateModel(
            name='OrderFeeTaxLine',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('line_key', models.CharField(max_length=64)),
                ('description', models.CharField(max_length=200)),
                ('fee_type', models.CharField(max_length=20)),
                (
                    'tax_liable_entity',
                    models.CharField(
                        choices=[('restaurant', 'Restaurant'), ('platform', 'Platform')],
                        default='restaurant',
                        max_length=20,
                    ),
                ),
                ('gstin_snapshot', models.CharField(blank=True, default='', max_length=20)),
                ('hsn_sac_code', models.CharField(blank=True, default='', max_length=16)),
                ('taxable_value', models.DecimalField(decimal_places=2, default=0, max_digits=10)),
                ('cgst_percent', models.DecimalField(decimal_places=2, default=0, max_digits=5)),
                ('sgst_percent', models.DecimalField(decimal_places=2, default=0, max_digits=5)),
                ('igst_percent', models.DecimalField(decimal_places=2, default=0, max_digits=5)),
                ('cess_percent', models.DecimalField(decimal_places=2, default=0, max_digits=5)),
                ('cgst_amount', models.DecimalField(decimal_places=2, default=0, max_digits=10)),
                ('sgst_amount', models.DecimalField(decimal_places=2, default=0, max_digits=10)),
                ('igst_amount', models.DecimalField(decimal_places=2, default=0, max_digits=10)),
                ('cess_amount', models.DecimalField(decimal_places=2, default=0, max_digits=10)),
                ('tax_amount', models.DecimalField(decimal_places=2, default=0, max_digits=10)),
                ('is_inter_state', models.BooleanField(default=False)),
                (
                    'order',
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name='fee_tax_lines',
                        to='rb.order',
                    ),
                ),
                (
                    'tax_category',
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name='fee_tax_lines',
                        to='rb.taxcategory',
                    ),
                ),
                (
                    'tax_category_version',
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name='fee_tax_lines',
                        to='rb.taxcategoryversion',
                    ),
                ),
            ],
            options={
                'db_table': 'order_fee_tax_lines',
                'unique_together': {('order', 'line_key')},
            },
        ),
        migrations.RunPython(seed_platform_fee_category, migrations.RunPython.noop),
    ]
