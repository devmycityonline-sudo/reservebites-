from decimal import Decimal

from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0047_restaurantdraft_step_fields'),
    ]

    operations = [
        migrations.AddField(
            model_name='branch',
            name='pos_gst_mode',
            field=models.CharField(
                choices=[('intra_state', 'Intra State'), ('inter_state', 'Inter State')],
                default='intra_state',
                max_length=20,
            ),
        ),
        migrations.AddField(
            model_name='branch',
            name='pos_gst_percent',
            field=models.DecimalField(decimal_places=2, default=Decimal('5'), max_digits=5),
        ),
        migrations.AddField(
            model_name='branch',
            name='pos_service_charge_percent',
            field=models.DecimalField(decimal_places=2, default=Decimal('0'), max_digits=5),
        ),
        migrations.CreateModel(
            name='Bill',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('subtotal', models.DecimalField(decimal_places=2, max_digits=10)),
                ('service_charge_percent', models.DecimalField(decimal_places=2, default=0, max_digits=5)),
                ('service_charge_amount', models.DecimalField(decimal_places=2, default=0, max_digits=10)),
                ('gst_percent', models.DecimalField(decimal_places=2, default=0, max_digits=5)),
                ('gst_amount', models.DecimalField(decimal_places=2, default=0, max_digits=10)),
                ('discount_amount', models.DecimalField(decimal_places=2, default=0, max_digits=10)),
                ('total', models.DecimalField(decimal_places=2, max_digits=10)),
                ('status', models.CharField(choices=[('unpaid', 'Unpaid'), ('paid', 'Paid')], default='unpaid', max_length=20)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('order', models.OneToOneField(on_delete=django.db.models.deletion.CASCADE, related_name='bill', to='rb.order')),
            ],
            options={
                'db_table': 'bills',
            },
        ),
    ]
