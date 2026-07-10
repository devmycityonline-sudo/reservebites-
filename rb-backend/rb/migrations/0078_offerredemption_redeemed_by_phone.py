from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0077_restaurant_deal_linked_offer'),
    ]

    operations = [
        migrations.AddField(
            model_name='offerredemption',
            name='redeemed_by_phone',
            field=models.CharField(
                blank=True,
                help_text='Walk-up channel identity (POS/Kiosk) for per-user offer caps.',
                max_length=20,
                null=True,
            ),
        ),
    ]
