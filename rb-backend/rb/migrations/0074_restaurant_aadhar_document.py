from django.db import migrations, models

import rb.storage_paths


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0073_normalize_media_url_storage_paths'),
    ]

    operations = [
        migrations.AddField(
            model_name='restaurant',
            name='aadhar_number',
            field=models.CharField(blank=True, default='', max_length=12),
        ),
        migrations.AddField(
            model_name='restaurant',
            name='aadhar_document',
            field=models.FileField(blank=True, null=True, upload_to=rb.storage_paths.restaurant_aadhar_upload_to),
        ),
    ]
