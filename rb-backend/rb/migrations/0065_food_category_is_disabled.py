from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0064_merge_20260703_1235'),
    ]

    operations = [
        migrations.AddField(
            model_name='foodcategory',
            name='is_disabled',
            field=models.BooleanField(default=False),
        ),
    ]
