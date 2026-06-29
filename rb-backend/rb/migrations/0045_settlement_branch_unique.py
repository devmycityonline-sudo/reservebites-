from django.db import migrations


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0044_merge_20260625_1806'),
    ]

    operations = [
        migrations.AlterUniqueTogether(
            name='restaurantsettlement',
            unique_together={('restaurant', 'branch', 'week_start', 'week_end')},
        ),
    ]
