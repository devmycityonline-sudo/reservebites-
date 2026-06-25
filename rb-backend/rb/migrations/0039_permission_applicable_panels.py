from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0038_merge_20260624_1924'),
    ]

    operations = [
        migrations.AddField(
            model_name='permission',
            name='applicable_panels',
            field=models.JSONField(blank=True, default=list),
        ),
    ]
