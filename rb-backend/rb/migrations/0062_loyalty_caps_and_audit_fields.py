from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0061_loyalty_program_settings'),
    ]

    operations = [
        migrations.AddField(
            model_name='loyaltyprogramconfig',
            name='max_points_per_day',
            field=models.PositiveIntegerField(
                default=0,
                help_text='Max points earnable per customer in a rolling 24h window (0 = no cap).',
            ),
        ),
        migrations.AddField(
            model_name='loyaltyprogramconfig',
            name='max_points_per_order',
            field=models.PositiveIntegerField(
                default=0,
                help_text='Max points earnable per order (0 = no cap).',
            ),
        ),
        migrations.AddField(
            model_name='loyaltytransaction',
            name='cap_applied',
            field=models.CharField(
                blank=True,
                default='',
                help_text='Comma-separated cap keys applied (e.g. per_order, per_day).',
                max_length=40,
            ),
        ),
        migrations.AddField(
            model_name='loyaltytransaction',
            name='points_before_cap',
            field=models.PositiveIntegerField(
                blank=True,
                help_text='Calculated earn amount before anti-abuse caps were applied.',
                null=True,
            ),
        ),
    ]
