from django.db import migrations, models
import django.db.models.deletion
from decimal import Decimal


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0086_saas_billing_config'),
    ]

    operations = [
        migrations.AddField(
            model_name='saasbillingconfig',
            name='past_due_grace_days',
            field=models.PositiveIntegerField(
                default=3,
                help_text='Days after a payment failure before past_due becomes read-only.',
            ),
        ),
        migrations.AddField(
            model_name='restaurantsubscription',
            name='payment_failed_at',
            field=models.DateTimeField(
                blank=True,
                help_text='When the latest billing failure occurred; used for past_due grace.',
                null=True,
            ),
        ),
        migrations.AlterField(
            model_name='restaurantsubscription',
            name='status',
            field=models.CharField(
                choices=[
                    ('trial', 'Trial'),
                    ('pending_activation', 'Pending activation'),
                    ('active', 'Active'),
                    ('past_due', 'Past due'),
                    ('cancelled', 'Cancelled'),
                ],
                default='trial',
                max_length=20,
            ),
        ),
        migrations.CreateModel(
            name='PendingBillingAdjustment',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('amount', models.DecimalField(decimal_places=2, help_text='Positive = charge; negative = credit.', max_digits=12)),
                ('description', models.CharField(max_length=255)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('applied_to_invoice', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='applied_billing_adjustments', to='rb.invoice')),
                ('restaurant', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='pending_billing_adjustments', to='rb.restaurant')),
            ],
            options={
                'db_table': 'saas_pending_billing_adjustments',
                'ordering': ['created_at'],
            },
        ),
    ]
