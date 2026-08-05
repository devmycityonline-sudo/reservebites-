from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0111_merge_20260804_1840'),
    ]

    operations = [
        migrations.AddField(
            model_name='restaurant',
            name='max_seats_per_table',
            field=models.PositiveIntegerField(default=12),
        ),
    ]
