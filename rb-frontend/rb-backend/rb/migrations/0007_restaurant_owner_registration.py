# Generated manually for restaurant owner registration flow

from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion


def approve_existing_restaurants(apps, schema_editor):
    Restaurant = apps.get_model('rb', 'Restaurant')
    Restaurant.objects.all().update(
        approval_status='approved',
        is_active=True,
    )


def activate_existing_branches(apps, schema_editor):
    Branch = apps.get_model('rb', 'Branch')
    Branch.objects.all().update(is_active=True)


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0006_customeraddress_swiggy_fields'),
    ]

    operations = [
        migrations.AddField(
            model_name='restaurant',
            name='account_holder_name',
            field=models.CharField(blank=True, default='', max_length=100),
        ),
        migrations.AddField(
            model_name='restaurant',
            name='approval_status',
            field=models.CharField(
                choices=[('pending', 'Pending'), ('approved', 'Approved'), ('rejected', 'Rejected')],
                default='pending',
                max_length=20,
            ),
        ),
        migrations.AddField(
            model_name='restaurant',
            name='approved_at',
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name='restaurant',
            name='approved_by',
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name='approved_restaurants',
                to=settings.AUTH_USER_MODEL,
            ),
        ),
        migrations.AddField(
            model_name='restaurant',
            name='avg_cost_for_two',
            field=models.PositiveIntegerField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name='restaurant',
            name='bank_account_number',
            field=models.CharField(blank=True, default='', max_length=20),
        ),
        migrations.AddField(
            model_name='restaurant',
            name='cuisine_types',
            field=models.JSONField(default=list),
        ),
        migrations.AddField(
            model_name='restaurant',
            name='delivery_radius_km',
            field=models.PositiveIntegerField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name='restaurant',
            name='delivery_type',
            field=models.CharField(blank=True, default='', max_length=20),
        ),
        migrations.AddField(
            model_name='restaurant',
            name='fssai_document',
            field=models.FileField(blank=True, null=True, upload_to='restaurant_docs/fssai/'),
        ),
        migrations.AddField(
            model_name='restaurant',
            name='fssai_number',
            field=models.CharField(blank=True, default='', max_length=20),
        ),
        migrations.AddField(
            model_name='restaurant',
            name='gst_number',
            field=models.CharField(blank=True, default='', max_length=15),
        ),
        migrations.AddField(
            model_name='restaurant',
            name='ifsc_code',
            field=models.CharField(blank=True, default='', max_length=11),
        ),
        migrations.AddField(
            model_name='restaurant',
            name='operating_hours',
            field=models.JSONField(default=dict),
        ),
        migrations.AddField(
            model_name='restaurant',
            name='pan_document',
            field=models.FileField(blank=True, null=True, upload_to='restaurant_docs/pan/'),
        ),
        migrations.AddField(
            model_name='restaurant',
            name='pan_number',
            field=models.CharField(blank=True, default='', max_length=10),
        ),
        migrations.AddField(
            model_name='restaurant',
            name='price_range',
            field=models.CharField(
                blank=True,
                choices=[('budget', 'Budget'), ('mid', 'Mid-range'), ('premium', 'Premium')],
                default='',
                max_length=10,
            ),
        ),
        migrations.AddField(
            model_name='restaurant',
            name='rejection_reason',
            field=models.TextField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name='restaurant',
            name='seating_capacity',
            field=models.PositiveIntegerField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name='restaurant',
            name='seating_type',
            field=models.CharField(blank=True, default='', max_length=10),
        ),
        migrations.AddField(
            model_name='restaurant',
            name='service_types',
            field=models.JSONField(default=list),
        ),
        migrations.AddField(
            model_name='restaurant',
            name='submitted_at',
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AlterField(
            model_name='restaurant',
            name='description',
            field=models.TextField(blank=True, default=''),
        ),
        migrations.AlterField(
            model_name='restaurant',
            name='is_active',
            field=models.BooleanField(default=False),
        ),
        migrations.AddField(
            model_name='branch',
            name='address_line1',
            field=models.CharField(blank=True, default='', max_length=255),
        ),
        migrations.AddField(
            model_name='branch',
            name='address_line2',
            field=models.CharField(blank=True, default='', max_length=255),
        ),
        migrations.AddField(
            model_name='branch',
            name='email',
            field=models.EmailField(blank=True, default='', max_length=254),
        ),
        migrations.AddField(
            model_name='branch',
            name='google_maps_link',
            field=models.URLField(blank=True, default=''),
        ),
        migrations.AddField(
            model_name='branch',
            name='is_primary',
            field=models.BooleanField(default=False),
        ),
        migrations.AddField(
            model_name='branch',
            name='operating_hours',
            field=models.JSONField(default=dict),
        ),
        migrations.AlterField(
            model_name='branch',
            name='is_active',
            field=models.BooleanField(default=False),
        ),
        migrations.RunPython(approve_existing_restaurants, migrations.RunPython.noop),
        migrations.RunPython(activate_existing_branches, migrations.RunPython.noop),
    ]
