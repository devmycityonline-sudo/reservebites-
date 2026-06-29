from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0045_rename_restaurant__restaur_0f0f0f_idx_restaurant__restaur_7bdbb8_idx'),
    ]

    operations = [
        migrations.AddField(
            model_name='orderitem',
            name='kitchen_status',
            field=models.CharField(
                choices=[
                    ('pending', 'Pending'),
                    ('preparing', 'Preparing'),
                    ('ready', 'Ready'),
                    ('served', 'Served'),
                ],
                default='pending',
                max_length=20,
            ),
        ),
    ]
