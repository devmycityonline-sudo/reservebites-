from decimal import Decimal

from django.db import migrations, models
import django.db.models.deletion


def seed_loyalty_tier_configs(apps, schema_editor):
    LoyaltyTierConfig = apps.get_model('rb', 'LoyaltyTierConfig')
    defaults = [
        ('bronze', 'Bronze Member', Decimal('1.00'), 0, 1),
        ('silver', 'Silver Member', Decimal('1.50'), 1000, 2),
        ('gold', 'Gold Member', Decimal('1.50'), 2000, 3),
        ('platinum', 'Platinum Member', Decimal('2.00'), 5000, 4),
    ]
    for tier, label, multiplier, threshold, display_order in defaults:
        LoyaltyTierConfig.objects.update_or_create(
            tier=tier,
            defaults={
                'label': label,
                'multiplier': multiplier,
                'lifetime_points_threshold': threshold,
                'display_order': display_order,
                'is_active': True,
            },
        )


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0059_search_fulltext_indexes'),
    ]

    operations = [
        migrations.AddField(
            model_name='customerprofile',
            name='lifetime_points_earned',
            field=models.PositiveIntegerField(default=0),
        ),
        migrations.AddField(
            model_name='order',
            name='loyalty_discount_amount',
            field=models.DecimalField(decimal_places=2, default=0, max_digits=10),
        ),
        migrations.AddField(
            model_name='order',
            name='loyalty_points_redeemed',
            field=models.PositiveIntegerField(default=0),
        ),
        migrations.CreateModel(
            name='LoyaltyTierConfig',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('tier', models.CharField(max_length=20, unique=True)),
                ('label', models.CharField(max_length=80)),
                ('multiplier', models.DecimalField(decimal_places=2, default=Decimal('1.00'), max_digits=4)),
                ('lifetime_points_threshold', models.PositiveIntegerField(default=0)),
                ('display_order', models.PositiveSmallIntegerField(default=0)),
                ('is_active', models.BooleanField(default=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
            ],
            options={
                'db_table': 'loyalty_tier_configs',
                'ordering': ['display_order', 'lifetime_points_threshold'],
            },
        ),
        migrations.CreateModel(
            name='LoyaltyTransaction',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('transaction_type', models.CharField(choices=[('earn', 'Earned'), ('redeem', 'Redeemed'), ('expire', 'Expired')], max_length=10)),
                ('points', models.PositiveIntegerField()),
                ('points_remaining', models.PositiveIntegerField(blank=True, null=True)),
                ('idempotency_key', models.CharField(blank=True, db_index=True, default='', max_length=64)),
                ('tier_multiplier', models.DecimalField(blank=True, decimal_places=2, max_digits=4, null=True)),
                ('earn_base_amount', models.DecimalField(blank=True, decimal_places=2, max_digits=10, null=True)),
                ('description', models.CharField(blank=True, default='', max_length=255)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('order', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='loyalty_transactions', to='rb.order')),
                ('related_earn', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='derived_transactions', to='rb.loyaltytransaction')),
                ('user', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='loyalty_transactions', to='rb.user')),
            ],
            options={
                'db_table': 'loyalty_transactions',
                'ordering': ['-created_at'],
            },
        ),
        migrations.AddIndex(
            model_name='loyaltytransaction',
            index=models.Index(fields=['user', 'transaction_type', 'created_at'], name='loyalty_txn_user_type_idx'),
        ),
        migrations.AddIndex(
            model_name='loyaltytransaction',
            index=models.Index(fields=['user', 'idempotency_key'], name='loyalty_txn_user_idem_idx'),
        ),
        migrations.RunPython(seed_loyalty_tier_configs, migrations.RunPython.noop),
    ]
