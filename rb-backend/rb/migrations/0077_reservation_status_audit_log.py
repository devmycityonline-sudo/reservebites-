# Generated manually for reservation status audit log

import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0076_normalize_restaurant_media_json_fields'),
    ]

    operations = [
        migrations.CreateModel(
            name='ReservationStatusAuditLog',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('from_status', models.CharField(blank=True, default='', max_length=20)),
                ('to_status', models.CharField(max_length=20)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                (
                    'changed_by',
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name='reservation_status_changes',
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
                (
                    'reservation',
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name='status_audit_logs',
                        to='rb.reservation',
                    ),
                ),
            ],
            options={
                'db_table': 'reservation_status_audit_logs',
                'ordering': ['-created_at'],
            },
        ),
    ]
