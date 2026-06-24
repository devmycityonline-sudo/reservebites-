import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0023_merge_reservations_and_takeaway'),
    ]

    operations = [
        migrations.AddField(
            model_name='order',
            name='cancelled_at',
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name='order',
            name='cancelled_by',
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name='cancelled_orders',
                to=settings.AUTH_USER_MODEL,
            ),
        ),
        migrations.AddField(
            model_name='order',
            name='picked_up_at',
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name='order',
            name='rejection_reason',
            field=models.TextField(blank=True, default=''),
        ),
        migrations.AddField(
            model_name='order',
            name='scheduled_pickup_time',
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddIndex(
            model_name='order',
            index=models.Index(
                fields=['branch', 'status', 'service_type', 'created_at'],
                name='orders_branch_status_type_idx',
            ),
        ),
        migrations.CreateModel(
            name='TakeawaySettings',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('is_enabled', models.BooleanField(default=True)),
                ('accepts_scheduled', models.BooleanField(default=True)),
                ('advance_order_hours', models.PositiveIntegerField(default=24)),
                ('min_pickup_gap_minutes', models.PositiveIntegerField(default=15)),
                ('max_active_orders', models.PositiveIntegerField(blank=True, null=True)),
                ('auto_accept', models.BooleanField(default=False)),
                ('avg_prep_time_minutes', models.PositiveIntegerField(default=20)),
                ('pickup_instructions', models.TextField(blank=True, default='')),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                (
                    'branch',
                    models.OneToOneField(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name='takeaway_settings',
                        to='rb.branch',
                    ),
                ),
            ],
            options={
                'db_table': 'takeaway_settings',
            },
        ),
    ]
