# Generated manually for SaaS Plans & Billing

import django.db.models.deletion
import django.utils.timezone
from decimal import Decimal
from django.db import migrations, models


def seed_catalog(apps, schema_editor):
    SubscriptionPlan = apps.get_model('rb', 'SubscriptionPlan')
    AddonModule = apps.get_model('rb', 'AddonModule')

    plans = [
        {
            'name': 'Starter',
            'tier': 'starter',
            'description': 'Essentials for a single busy outlet.',
            'price_monthly_per_branch': Decimal('1999.00'),
            'price_annual_per_branch': Decimal('19990.00'),
            'included_kds': 1,
            'included_pos': 1,
            'included_kiosk': 1,
            'max_orders_per_month': 3000,
            'sort_order': 1,
        },
        {
            'name': 'Growth',
            'tier': 'growth',
            'description': 'Multi-device ops for growing restaurants.',
            'price_monthly_per_branch': Decimal('3999.00'),
            'price_annual_per_branch': Decimal('39990.00'),
            'included_kds': 2,
            'included_pos': 2,
            'included_kiosk': 1,
            'max_orders_per_month': 10000,
            'sort_order': 2,
        },
        {
            'name': 'Pro',
            'tier': 'pro',
            'description': 'Full stack for high-volume kitchens.',
            'price_monthly_per_branch': Decimal('6999.00'),
            'price_annual_per_branch': Decimal('69990.00'),
            'included_kds': 4,
            'included_pos': 4,
            'included_kiosk': 2,
            'max_orders_per_month': None,
            'sort_order': 3,
        },
    ]
    for row in plans:
        SubscriptionPlan.objects.get_or_create(tier=row['tier'], defaults=row)

    addons = [
        ('kiosk', 'Kiosk', 'per_device', Decimal('499.00'), Decimal('4990.00')),
        ('kds', 'KDS screen', 'per_device', Decimal('399.00'), Decimal('3990.00')),
        ('pos', 'POS terminal', 'per_device', Decimal('399.00'), Decimal('3990.00')),
        ('captain_app', 'Captain App', 'flat_per_branch', Decimal('299.00'), Decimal('2990.00')),
        ('delivery', 'Delivery module', 'flat_per_branch', Decimal('599.00'), Decimal('5990.00')),
    ]
    for code, name, unit, monthly, annual in addons:
        AddonModule.objects.get_or_create(
            code=code,
            defaults={
                'name': name,
                'billing_unit': unit,
                'price_monthly': monthly,
                'price_annual': annual,
                'is_active': True,
            },
        )


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0084_alter_branchdeviceallocation_is_default_and_more'),
    ]

    operations = [
        migrations.CreateModel(
            name='SubscriptionPlan',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('name', models.CharField(max_length=100)),
                ('tier', models.CharField(choices=[('starter', 'Starter'), ('growth', 'Growth'), ('pro', 'Pro'), ('enterprise', 'Enterprise')], max_length=20, unique=True)),
                ('description', models.TextField(blank=True, default='')),
                ('price_monthly_per_branch', models.DecimalField(decimal_places=2, default=Decimal('0.00'), max_digits=10)),
                ('price_annual_per_branch', models.DecimalField(decimal_places=2, default=Decimal('0.00'), max_digits=10)),
                ('included_kds', models.PositiveIntegerField(default=1)),
                ('included_pos', models.PositiveIntegerField(default=1)),
                ('included_kiosk', models.PositiveIntegerField(default=1)),
                ('max_orders_per_month', models.PositiveIntegerField(blank=True, help_text='Null means unlimited.', null=True)),
                ('is_active', models.BooleanField(default=True)),
                ('sort_order', models.PositiveIntegerField(default=0)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
            ],
            options={
                'db_table': 'saas_subscription_plans',
                'ordering': ['sort_order', 'price_monthly_per_branch'],
            },
        ),
        migrations.CreateModel(
            name='AddonModule',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('code', models.CharField(choices=[('kiosk', 'Kiosk'), ('kds', 'KDS'), ('pos', 'POS'), ('captain_app', 'Captain App'), ('delivery', 'Delivery')], max_length=30, unique=True)),
                ('name', models.CharField(max_length=100)),
                ('description', models.TextField(blank=True, default='')),
                ('billing_unit', models.CharField(choices=[('per_device', 'Per device'), ('flat_per_branch', 'Flat per branch')], default='per_device', max_length=30)),
                ('price_monthly', models.DecimalField(decimal_places=2, default=Decimal('0.00'), max_digits=10)),
                ('price_annual', models.DecimalField(decimal_places=2, default=Decimal('0.00'), max_digits=10)),
                ('is_active', models.BooleanField(default=True)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
            ],
            options={
                'db_table': 'saas_addon_modules',
                'ordering': ['code'],
            },
        ),
        migrations.CreateModel(
            name='RestaurantSubscription',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('billing_cycle', models.CharField(choices=[('monthly', 'Monthly'), ('annual', 'Annual')], default='monthly', max_length=20)),
                ('status', models.CharField(choices=[('trial', 'Trial'), ('active', 'Active'), ('past_due', 'Past due'), ('cancelled', 'Cancelled')], default='trial', max_length=20)),
                ('trial_ends_at', models.DateTimeField(blank=True, null=True)),
                ('current_period_start', models.DateTimeField(blank=True, null=True)),
                ('current_period_end', models.DateTimeField(blank=True, null=True)),
                ('next_billing_date', models.DateTimeField(blank=True, null=True)),
                ('auto_renew', models.BooleanField(default=True)),
                ('razorpay_customer_id', models.CharField(blank=True, default='', max_length=100)),
                ('razorpay_subscription_id', models.CharField(blank=True, default='', max_length=100)),
                ('razorpay_mandate_id', models.CharField(blank=True, default='', max_length=100)),
                ('trial_reminder_day_10_sent', models.BooleanField(default=False)),
                ('trial_reminder_day_12_sent', models.BooleanField(default=False)),
                ('trial_reminder_day_14_sent', models.BooleanField(default=False)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('plan', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='subscriptions', to='rb.subscriptionplan')),
                ('restaurant', models.OneToOneField(on_delete=django.db.models.deletion.CASCADE, related_name='saas_subscription', to='rb.restaurant')),
            ],
            options={
                'db_table': 'saas_restaurant_subscriptions',
            },
        ),
        migrations.CreateModel(
            name='BranchAddonSubscription',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('quantity', models.PositiveIntegerField(default=1)),
                ('is_active', models.BooleanField(default=True)),
                ('activated_at', models.DateTimeField(default=django.utils.timezone.now)),
                ('deactivated_at', models.DateTimeField(blank=True, null=True)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('addon', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='branch_subscriptions', to='rb.addonmodule')),
                ('branch', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='saas_addon_subscriptions', to='rb.branch')),
            ],
            options={
                'db_table': 'saas_branch_addon_subscriptions',
                'ordering': ['branch_id', 'addon_id'],
            },
        ),
        migrations.CreateModel(
            name='PricingOffer',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('name', models.CharField(max_length=120)),
                ('applies_to', models.CharField(choices=[('plan', 'Plan'), ('addon', 'Addon'), ('all', 'All')], default='all', max_length=20)),
                ('discount_type', models.CharField(choices=[('percentage', 'Percentage'), ('flat', 'Flat amount'), ('free', 'Fully free')], max_length=20)),
                ('discount_value', models.DecimalField(decimal_places=2, default=Decimal('0.00'), max_digits=10)),
                ('valid_from', models.DateTimeField()),
                ('valid_to', models.DateTimeField()),
                ('free_duration_months', models.PositiveIntegerField(default=0, help_text='Skip charging matching addon while within this many months of activation.')),
                ('coupon_code', models.CharField(blank=True, default='', max_length=40)),
                ('max_redemptions', models.PositiveIntegerField(blank=True, null=True)),
                ('times_redeemed', models.PositiveIntegerField(default=0)),
                ('is_active', models.BooleanField(default=True)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('addon', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.CASCADE, related_name='pricing_offers', to='rb.addonmodule')),
                ('plan', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.CASCADE, related_name='pricing_offers', to='rb.subscriptionplan')),
            ],
            options={
                'db_table': 'saas_pricing_offers',
                'ordering': ['-valid_from'],
            },
        ),
        migrations.CreateModel(
            name='RedeemedOffer',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('coupon_code', models.CharField(blank=True, default='', max_length=40)),
                ('redeemed_at', models.DateTimeField(auto_now_add=True)),
                ('offer', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='redemptions', to='rb.pricingoffer')),
                ('restaurant', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='saas_redeemed_offers', to='rb.restaurant')),
            ],
            options={
                'db_table': 'saas_redeemed_offers',
            },
        ),
        migrations.CreateModel(
            name='Invoice',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('period_start', models.DateTimeField()),
                ('period_end', models.DateTimeField()),
                ('billing_cycle', models.CharField(choices=[('monthly', 'Monthly'), ('annual', 'Annual')], max_length=20)),
                ('subtotal', models.DecimalField(decimal_places=2, default=Decimal('0.00'), max_digits=12)),
                ('discount_total', models.DecimalField(decimal_places=2, default=Decimal('0.00'), max_digits=12)),
                ('gst_amount', models.DecimalField(decimal_places=2, default=Decimal('0.00'), max_digits=12)),
                ('grand_total', models.DecimalField(decimal_places=2, default=Decimal('0.00'), max_digits=12)),
                ('status', models.CharField(choices=[('draft', 'Draft'), ('open', 'Open'), ('paid', 'Paid'), ('past_due', 'Past due'), ('void', 'Void')], default='draft', max_length=20)),
                ('razorpay_invoice_id', models.CharField(blank=True, default='', max_length=100)),
                ('razorpay_subscription_charge_id', models.CharField(blank=True, default='', max_length=100)),
                ('razorpay_addon_order_id', models.CharField(blank=True, default='', max_length=100)),
                ('razorpay_addon_payment_link', models.URLField(blank=True, default='')),
                ('generated_at', models.DateTimeField(auto_now_add=True)),
                ('paid_at', models.DateTimeField(blank=True, null=True)),
                ('restaurant', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='saas_invoices', to='rb.restaurant')),
                ('subscription', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='invoices', to='rb.restaurantsubscription')),
            ],
            options={
                'db_table': 'saas_invoices',
                'ordering': ['-generated_at'],
            },
        ),
        migrations.CreateModel(
            name='InvoiceLineItem',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('item_type', models.CharField(choices=[('plan', 'Plan'), ('addon', 'Addon'), ('proration', 'Proration'), ('discount', 'Discount'), ('other', 'Other')], max_length=20)),
                ('description', models.CharField(max_length=255)),
                ('quantity', models.PositiveIntegerField(default=1)),
                ('unit_price', models.DecimalField(decimal_places=2, default=Decimal('0.00'), max_digits=12)),
                ('discount_applied', models.DecimalField(decimal_places=2, default=Decimal('0.00'), max_digits=12)),
                ('line_total', models.DecimalField(decimal_places=2, default=Decimal('0.00'), max_digits=12)),
                ('branch', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='saas_invoice_lines', to='rb.branch')),
                ('invoice', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='line_items', to='rb.invoice')),
            ],
            options={
                'db_table': 'saas_invoice_line_items',
                'ordering': ['id'],
            },
        ),
        migrations.CreateModel(
            name='PendingAddonProration',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('quantity', models.PositiveIntegerField(default=1)),
                ('amount', models.DecimalField(decimal_places=2, max_digits=12)),
                ('description', models.CharField(max_length=255)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('addon', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, to='rb.addonmodule')),
                ('applied_to_invoice', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='applied_prorations', to='rb.invoice')),
                ('branch', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='saas_pending_prorations', to='rb.branch')),
                ('restaurant', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='saas_pending_prorations', to='rb.restaurant')),
            ],
            options={
                'db_table': 'saas_pending_addon_prorations',
                'ordering': ['created_at'],
            },
        ),
        migrations.AddConstraint(
            model_name='branchaddonsubscription',
            constraint=models.UniqueConstraint(fields=('branch', 'addon'), name='unique_branch_saas_addon'),
        ),
        migrations.AddConstraint(
            model_name='redeemedoffer',
            constraint=models.UniqueConstraint(fields=('restaurant', 'offer'), name='unique_restaurant_saas_offer_redemption'),
        ),
        migrations.AlterField(
            model_name='notification',
            name='type',
            field=models.CharField(
                choices=[
                    ('application_approved', 'Application Approved'),
                    ('application_rejected', 'Application Rejected'),
                    ('new_restaurant_application', 'New Restaurant Application'),
                    ('new_delivery_agent_application', 'New Delivery Agent Application'),
                    ('new_order', 'New Order'),
                    ('reservation_created', 'Reservation Created'),
                    ('reservation_update', 'Reservation Update'),
                    ('loyalty_points_expiring', 'Loyalty Points Expiring'),
                    ('loyalty_points_earned', 'Loyalty Points Earned'),
                    ('loyalty_tier_upgraded', 'Loyalty Tier Upgraded'),
                    ('loyalty_points_redeemed', 'Loyalty Points Redeemed'),
                    ('loyalty_admin_adjustment', 'Loyalty Admin Adjustment'),
                    ('loyalty_birthday_bonus', 'Loyalty Birthday Bonus'),
                    ('saas_trial_reminder', 'SaaS Trial Reminder'),
                ],
                max_length=40,
            ),
        ),
        migrations.RunPython(seed_catalog, migrations.RunPython.noop),
    ]
