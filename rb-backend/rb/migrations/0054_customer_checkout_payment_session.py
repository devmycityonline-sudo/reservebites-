import uuid

from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0053_merge_20260630_1134'),
    ]

    operations = [
        migrations.CreateModel(
            name='CustomerCheckoutPaymentSession',
            fields=[
                ('id', models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ('amount', models.DecimalField(decimal_places=2, max_digits=10)),
                ('payment_method', models.CharField(choices=[('card', 'Card'), ('upi', 'UPI')], max_length=20)),
                ('reference', models.CharField(max_length=32, unique=True)),
                ('checkout_payload', models.JSONField(default=dict)),
                ('status', models.CharField(
                    choices=[
                        ('pending', 'Pending'),
                        ('paid', 'Paid'),
                        ('expired', 'Expired'),
                        ('failed', 'Failed'),
                    ],
                    default='pending',
                    max_length=20,
                )),
                ('razorpay_order_id', models.CharField(blank=True, default='', max_length=64)),
                ('razorpay_payment_id', models.CharField(blank=True, default='', max_length=64)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('expires_at', models.DateTimeField()),
                ('paid_at', models.DateTimeField(blank=True, null=True)),
                ('order', models.ForeignKey(
                    blank=True,
                    null=True,
                    on_delete=django.db.models.deletion.SET_NULL,
                    related_name='checkout_payment_sessions',
                    to='rb.order',
                )),
                ('user', models.ForeignKey(
                    on_delete=django.db.models.deletion.CASCADE,
                    related_name='checkout_payment_sessions',
                    to='rb.user',
                )),
            ],
            options={
                'db_table': 'customer_checkout_payment_sessions',
                'ordering': ['-created_at'],
            },
        ),
    ]
