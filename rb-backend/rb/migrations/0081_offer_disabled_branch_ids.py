from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0080_offer_code_global_unique'),
    ]

    operations = [
        migrations.AddField(
            model_name='offer',
            name='disabled_branch_ids',
            field=models.JSONField(
                blank=True,
                default=list,
                help_text='Branches where this offer is turned off while globally active.',
            ),
        ),
    ]
