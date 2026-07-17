from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0091_razorpay_plans_and_offline_billing'),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.AddField(
            model_name='saasbillingconfig',
            name='manual_offline_billing_reason',
            field=models.TextField(blank=True, default=''),
        ),
        migrations.AddField(
            model_name='saasbillingconfig',
            name='manual_offline_billing_enabled_at',
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name='saasbillingconfig',
            name='manual_offline_billing_enabled_by',
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name='manual_offline_billing_enables',
                to=settings.AUTH_USER_MODEL,
            ),
        ),
    ]
