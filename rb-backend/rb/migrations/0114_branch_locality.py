# Generated manually for Branch.locality

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0113_pos_manager_preset_modules'),
    ]

    operations = [
        migrations.AddField(
            model_name='branch',
            name='locality',
            field=models.CharField(blank=True, default='', max_length=100),
        ),
    ]
