from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0077_reservation_status_audit_log'),
    ]

    operations = [
        migrations.AddField(
            model_name='branch',
            name='is_warehouse',
            field=models.BooleanField(
                default=False,
                help_text='Central warehouse branch for inventory storage and transfers; not order-facing.',
            ),
        ),
    ]
