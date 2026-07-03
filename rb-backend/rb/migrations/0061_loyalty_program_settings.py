from decimal import Decimal

from django.db import migrations, models
import django.db.models.deletion


def seed_loyalty_settings(apps, schema_editor):
    LoyaltyProgramConfig = apps.get_model('rb', 'LoyaltyProgramConfig')
    LoyaltyRedemptionConfig = apps.get_model('rb', 'LoyaltyRedemptionConfig')
    LoyaltyExpiryConfig = apps.get_model('rb', 'LoyaltyExpiryConfig')

    LoyaltyProgramConfig.objects.update_or_create(
        pk=1,
        defaults={
            'is_enabled': True,
            'points_per_currency_unit': Decimal('10.00'),
            'minimum_order_value_to_earn': Decimal('0.00'),
            'earn_base': 'subtotal_excl_delivery_tax',
        },
    )
    LoyaltyRedemptionConfig.objects.update_or_create(
        pk=1,
        defaults={
            'point_value_inr': Decimal('1.00'),
            'min_redeem_points': 100,
            'redeem_increment': 50,
            'max_redeem_percent_of_order': Decimal('0.5000'),
        },
    )
    LoyaltyExpiryConfig.objects.update_or_create(
        pk=1,
        defaults={
            'expiry_duration': 12,
            'expiry_unit': 'months',
            'expiry_warning_days': 7,
        },
    )


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0060_loyalty_program'),
    ]

    operations = [
        migrations.CreateModel(
            name='LoyaltyProgramConfig',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('is_enabled', models.BooleanField(default=True)),
                ('points_per_currency_unit', models.DecimalField(decimal_places=2, default=Decimal('10.00'), help_text='Currency amount required to earn 1 base point (e.g. ₹10 = 1 point).', max_digits=8)),
                ('minimum_order_value_to_earn', models.DecimalField(decimal_places=2, default=Decimal('0.00'), max_digits=10)),
                ('earn_base', models.CharField(choices=[('subtotal_excl_delivery_tax', 'Subtotal excl. delivery & tax'), ('total_incl_delivery_tax', 'Total incl. delivery & tax')], default='subtotal_excl_delivery_tax', max_length=40)),
                ('updated_at', models.DateTimeField(auto_now=True)),
            ],
            options={
                'verbose_name': 'Loyalty program config',
                'db_table': 'loyalty_program_configs',
            },
        ),
        migrations.CreateModel(
            name='LoyaltyRedemptionConfig',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('point_value_inr', models.DecimalField(decimal_places=2, default=Decimal('1.00'), help_text='INR discount per point redeemed.', max_digits=8)),
                ('min_redeem_points', models.PositiveIntegerField(default=100)),
                ('redeem_increment', models.PositiveIntegerField(default=50)),
                ('max_redeem_percent_of_order', models.DecimalField(decimal_places=4, default=Decimal('0.5000'), help_text='Maximum share of payable amount redeemable (0.5 = 50%).', max_digits=5)),
                ('updated_at', models.DateTimeField(auto_now=True)),
            ],
            options={
                'verbose_name': 'Loyalty redemption config',
                'db_table': 'loyalty_redemption_configs',
            },
        ),
        migrations.CreateModel(
            name='LoyaltyExpiryConfig',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('expiry_duration', models.PositiveIntegerField(default=12)),
                ('expiry_unit', models.CharField(choices=[('days', 'Days'), ('months', 'Months')], default='months', max_length=10)),
                ('expiry_warning_days', models.PositiveIntegerField(default=7, help_text='Notify customers this many days before points expire.')),
                ('updated_at', models.DateTimeField(auto_now=True)),
            ],
            options={
                'verbose_name': 'Loyalty expiry config',
                'db_table': 'loyalty_expiry_configs',
            },
        ),
        migrations.CreateModel(
            name='LoyaltySettingsAuditLog',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('section', models.CharField(max_length=40)),
                ('field_name', models.CharField(max_length=80)),
                ('old_value', models.TextField(blank=True, default='')),
                ('new_value', models.TextField(blank=True, default='')),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('admin_user', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='loyalty_settings_audit_logs', to='rb.user')),
            ],
            options={
                'db_table': 'loyalty_settings_audit_logs',
                'ordering': ['-created_at'],
            },
        ),
        migrations.AddField(
            model_name='loyaltytransaction',
            name='expiry_warning_sent_at',
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.RunPython(seed_loyalty_settings, migrations.RunPython.noop),
    ]
