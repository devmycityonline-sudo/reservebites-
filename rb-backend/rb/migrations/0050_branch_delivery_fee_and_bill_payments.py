from decimal import Decimal

from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0049_bill_status_cancelled'),
    ]

    operations = [
        migrations.AddField(
            model_name='branch',
            name='delivery_fee',
            field=models.DecimalField(decimal_places=2, default=Decimal('40.00'), max_digits=10),
        ),
        migrations.AddField(
            model_name='branch',
            name='delivery_fee_type',
            field=models.CharField(default='flat', max_length=20),
        ),
        migrations.AddField(
            model_name='bill',
            name='amount_paid',
            field=models.DecimalField(decimal_places=2, default=Decimal('0.00'), max_digits=10),
        ),
        migrations.AddField(
            model_name='bill',
            name='delivery_fee',
            field=models.DecimalField(decimal_places=2, default=Decimal('0.00'), max_digits=10),
        ),
        migrations.AddField(
            model_name='bill',
            name='paid_at',
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.CreateModel(
            name='BillPayment',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('amount', models.DecimalField(decimal_places=2, max_digits=10)),
                ('method', models.CharField(choices=[('cash', 'Cash'), ('card', 'Card'), ('upi', 'UPI'), ('wallet', 'Wallet')], max_length=30)),
                ('reference_number', models.CharField(blank=True, default='', max_length=100)),
                ('recorded_at', models.DateTimeField(auto_now_add=True)),
                ('bill', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='payments', to='rb.bill')),
                ('order', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='bill_payments', to='rb.order')),
                ('recorded_by', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='recorded_bill_payments', to='rb.user')),
            ],
            options={
                'db_table': 'bill_payments',
                'ordering': ['recorded_at'],
            },
        ),
    ]
