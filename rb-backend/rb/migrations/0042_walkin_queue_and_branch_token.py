# Generated manually for walk-in queue

import uuid

import django.db.models.deletion
from django.db import migrations, models


def populate_walkin_tokens(apps, schema_editor):
    Branch = apps.get_model('rb', 'Branch')
    for branch in Branch.objects.all().iterator():
        branch.walkin_qr_token = uuid.uuid4()
        branch.save(update_fields=['walkin_qr_token'])


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0041_restaurant_deal'),
    ]

    operations = [
        # Step 1: nullable column — avoids MySQL applying one default UUID to every row
        migrations.AddField(
            model_name='branch',
            name='walkin_qr_token',
            field=models.UUIDField(db_index=True, editable=False, null=True, blank=True),
        ),
        # Step 2: unique token per existing branch
        migrations.RunPython(populate_walkin_tokens, migrations.RunPython.noop),
        # Step 3: enforce NOT NULL + UNIQUE
        migrations.AlterField(
            model_name='branch',
            name='walkin_qr_token',
            field=models.UUIDField(db_index=True, editable=False, unique=True),
        ),
        migrations.CreateModel(
            name='WalkInQueue',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('guest_name', models.CharField(max_length=100)),
                ('guest_phone', models.CharField(blank=True, default='', max_length=20)),
                ('party_size', models.PositiveIntegerField()),
                ('queue_position', models.PositiveIntegerField()),
                ('status', models.CharField(
                    choices=[
                        ('waiting', 'Waiting'),
                        ('called', 'Called'),
                        ('seated', 'Seated'),
                        ('cancelled', 'Cancelled'),
                        ('no_show', 'No Show'),
                    ],
                    default='waiting',
                    max_length=20,
                )),
                ('token', models.UUIDField(db_index=True, default=uuid.uuid4, editable=False, unique=True)),
                ('notes', models.TextField(blank=True, default='')),
                ('estimated_wait', models.PositiveIntegerField(blank=True, null=True)),
                ('joined_at', models.DateTimeField(auto_now_add=True)),
                ('called_at', models.DateTimeField(blank=True, null=True)),
                ('seated_at', models.DateTimeField(blank=True, null=True)),
                ('assigned_table', models.ForeignKey(
                    blank=True,
                    null=True,
                    on_delete=django.db.models.deletion.SET_NULL,
                    related_name='walkin_assignments',
                    to='rb.table',
                )),
                ('branch', models.ForeignKey(
                    on_delete=django.db.models.deletion.CASCADE,
                    related_name='walkin_queue',
                    to='rb.branch',
                )),
            ],
            options={
                'db_table': 'walkin_queue',
                'ordering': ['queue_position', 'joined_at'],
                'indexes': [
                    models.Index(
                        fields=['branch', 'status', 'queue_position'],
                        name='walkin_que_branch__a1b2c3_idx',
                    ),
                ],
            },
        ),
    ]
