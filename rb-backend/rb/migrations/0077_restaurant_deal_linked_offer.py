from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0076_offer_schedule_foundation'),
    ]

    operations = [
        migrations.AddField(
            model_name='restaurantdeal',
            name='linked_offer',
            field=models.ForeignKey(
                blank=True,
                help_text='Optional working promo code this display deal references.',
                null=True,
                on_delete=models.deletion.SET_NULL,
                related_name='linked_deals',
                to='rb.offer',
            ),
        ),
    ]
