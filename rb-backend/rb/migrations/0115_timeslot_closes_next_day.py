from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0114_branch_locality'),
    ]

    operations = [
        migrations.AddField(
            model_name='timeslot',
            name='closes_next_day',
            field=models.BooleanField(default=False),
        ),
    ]
