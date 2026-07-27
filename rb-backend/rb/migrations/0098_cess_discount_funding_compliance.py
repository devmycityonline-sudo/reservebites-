"""Cess snapshots, discount funding, dual interstate compliance fields."""

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0097_platform_fee_dual_gstin'),
    ]

    operations = [
        migrations.AddField(
            model_name='offer',
            name='discount_funded_by',
            field=models.CharField(
                choices=[('restaurant', 'Restaurant (seller)'), ('platform', 'Platform')],
                default='restaurant',
                help_text='Who funds this offer — platform-funded must not reduce restaurant taxable value.',
                max_length=20,
            ),
        ),
        migrations.AddField(
            model_name='platformcoupon',
            name='discount_funded_by',
            field=models.CharField(
                choices=[('restaurant', 'Restaurant (seller)'), ('platform', 'Platform')],
                default='platform',
                help_text='Platform coupons default to platform-funded (do not reduce restaurant GST base).',
                max_length=20,
            ),
        ),
        migrations.AddField(
            model_name='order',
            name='restaurant_funded_discount',
            field=models.DecimalField(decimal_places=2, default=0, max_digits=10),
        ),
        migrations.AddField(
            model_name='order',
            name='platform_funded_discount',
            field=models.DecimalField(decimal_places=2, default=0, max_digits=10),
        ),
        migrations.AddField(
            model_name='orderitem',
            name='undiscounted_taxable_value',
            field=models.DecimalField(decimal_places=2, default=0, max_digits=10),
        ),
        migrations.AddField(
            model_name='orderitem',
            name='line_discount_amount',
            field=models.DecimalField(decimal_places=2, default=0, max_digits=10),
        ),
        migrations.AddField(
            model_name='orderitem',
            name='tax_reducing_discount',
            field=models.DecimalField(
                decimal_places=2,
                default=0,
                help_text='Restaurant-funded portion that reduced taxable_value.',
                max_digits=10,
            ),
        ),
        migrations.AddField(
            model_name='orderitem',
            name='discount_funded_by',
            field=models.CharField(
                blank=True,
                default='',
                help_text="restaurant | platform | mixed — who funded this line's discount.",
                max_length=20,
            ),
        ),
    ]
