from decimal import Decimal

from django.db import migrations, models
import django.db.models.deletion


def default_notification_preferences():
    return {
        'new_order_push': True,
        'kitchen_delay_alerts': True,
        'reservation_reminders': True,
        'daily_summary_email': False,
    }


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0038_merge_20260624_1924'),
    ]

    operations = [
        migrations.AddField(
            model_name='restaurant',
            name='minimum_order_amount',
            field=models.DecimalField(decimal_places=2, default=Decimal('0'), max_digits=10),
        ),
        migrations.AddField(
            model_name='restaurant',
            name='owner_notification_preferences',
            field=models.JSONField(blank=True, default=dict),
        ),
        migrations.CreateModel(
            name='RestaurantReview',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('customer_name', models.CharField(blank=True, default='', max_length=150)),
                ('rating', models.PositiveSmallIntegerField()),
                ('comment', models.TextField(blank=True, default='')),
                ('owner_reply', models.TextField(blank=True, default='')),
                ('owner_replied_at', models.DateTimeField(blank=True, null=True)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                (
                    'branch',
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name='reviews',
                        to='rb.branch',
                    ),
                ),
                (
                    'customer',
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name='restaurant_reviews',
                        to='rb.user',
                    ),
                ),
                (
                    'order',
                    models.OneToOneField(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name='review',
                        to='rb.order',
                    ),
                ),
                (
                    'restaurant',
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name='reviews',
                        to='rb.restaurant',
                    ),
                ),
            ],
            options={
                'db_table': 'restaurant_reviews',
                'ordering': ['-created_at'],
            },
        ),
        migrations.AddIndex(
            model_name='restaurantreview',
            index=models.Index(fields=['restaurant', 'rating', 'created_at'], name='restaurant__restaur_0f0f0f_idx'),
        ),
    ]
