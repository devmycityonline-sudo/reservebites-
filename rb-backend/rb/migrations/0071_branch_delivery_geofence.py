from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0070_rename_loyalty_txn_user_type_idx_loyalty_tra_user_id_3de796_idx_and_more'),
    ]

    operations = [
        migrations.AddField(
            model_name='branch',
            name='latitude',
            field=models.DecimalField(blank=True, decimal_places=7, max_digits=10, null=True),
        ),
        migrations.AddField(
            model_name='branch',
            name='longitude',
            field=models.DecimalField(blank=True, decimal_places=7, max_digits=10, null=True),
        ),
        migrations.AddField(
            model_name='branch',
            name='delivery_radius_km',
            field=models.PositiveIntegerField(blank=True, null=True),
        ),
    ]
