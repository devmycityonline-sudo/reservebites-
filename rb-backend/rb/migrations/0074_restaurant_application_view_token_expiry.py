from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0073_normalize_media_url_storage_paths'),
    ]

    operations = [
        migrations.AddField(
            model_name='restaurant',
            name='application_view_token_expires_at',
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name='restaurant',
            name='application_view_token_used_at',
            field=models.DateTimeField(blank=True, null=True),
        ),
    ]
