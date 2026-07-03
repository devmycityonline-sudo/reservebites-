from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0062_loyalty_caps_and_audit_fields'),
    ]

    operations = [
        migrations.AddField(
            model_name='customerprofile',
            name='date_of_birth',
            field=models.DateField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name='loyaltyprogramconfig',
            name='birthday_bonus_points',
            field=models.PositiveIntegerField(default=0, help_text='Fixed points credited on customer birthday (0 = disabled).'),
        ),
        migrations.AddField(
            model_name='loyaltytierconfig',
            name='perks',
            field=models.JSONField(blank=True, default=list),
        ),
        migrations.AlterField(
            model_name='loyaltytransaction',
            name='transaction_type',
            field=models.CharField(
                choices=[
                    ('earn', 'Earned'),
                    ('redeem', 'Redeemed'),
                    ('expire', 'Expired'),
                    ('admin_adjustment', 'Admin adjustment'),
                    ('birthday_bonus', 'Birthday bonus'),
                ],
                max_length=20,
            ),
        ),
        migrations.CreateModel(
            name='LoyaltyCampaign',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('name', models.CharField(max_length=120)),
                ('description', models.TextField(blank=True, default='')),
                ('start_date', models.DateField()),
                ('end_date', models.DateField()),
                ('bonus_type', models.CharField(choices=[('multiplier', 'Multiplier'), ('fixed_bonus', 'Fixed bonus')], max_length=20)),
                ('bonus_value', models.DecimalField(decimal_places=2, max_digits=8)),
                ('eligibility_rule', models.CharField(choices=[('none', 'All customers'), ('first_completed_order', 'First completed order only')], default='none', max_length=40)),
                ('is_active', models.BooleanField(default=True)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
            ],
            options={
                'db_table': 'loyalty_campaigns',
                'ordering': ['-start_date', '-created_at'],
            },
        ),
        migrations.CreateModel(
            name='LoyaltyAdjustmentLog',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('points_delta', models.IntegerField()),
                ('reason', models.TextField()),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('admin_user', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='loyalty_adjustments_made', to='rb.user')),
                ('customer', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='loyalty_adjustments_received', to='rb.user')),
                ('transaction', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='adjustment_logs', to='rb.loyaltytransaction')),
            ],
            options={
                'db_table': 'loyalty_adjustment_logs',
                'ordering': ['-created_at'],
            },
        ),
        migrations.AddField(
            model_name='loyaltytransaction',
            name='campaign',
            field=models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='transactions', to='rb.loyaltycampaign'),
        ),
    ]
