from django.db import migrations, models


def backfill_offer_schedules(apps, schema_editor):
    Offer = apps.get_model('rb', 'Offer')
    for offer in Offer.objects.all().iterator():
        if offer.schedule:
            continue
        offer.schedule = {
            'mode': 'date_range',
            'timezone': 'Asia/Kolkata',
            'date_range': {
                'start': offer.start_date.isoformat() if offer.start_date else None,
                'end': offer.end_date.isoformat() if offer.end_date else None,
            },
            'specific_dates': [],
            'days_of_week': [],
            'all_day': bool(offer.all_day),
            'time_windows': [],
        }
        offer.save(update_fields=['schedule'])


def backfill_order_offer_fields(apps, schema_editor):
    OfferRedemption = apps.get_model('rb', 'OfferRedemption')
    Order = apps.get_model('rb', 'Order')

    for redemption in OfferRedemption.objects.select_related('offer').filter(order_id__isnull=False).iterator():
        offer = redemption.offer
        if offer is None:
            continue
        Order.objects.filter(pk=redemption.order_id).filter(offer_code='').update(
            offer_id=offer.id,
            offer_code=offer.code,
        )


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0075_orderitem_components_snapshot'),
    ]

    operations = [
        migrations.AddField(
            model_name='offer',
            name='auto_apply',
            field=models.BooleanField(
                default=False,
                help_text='When true, offer may be applied without a customer-entered code.',
            ),
        ),
        migrations.AddField(
            model_name='offer',
            name='branch_ids',
            field=models.JSONField(
                blank=True,
                default=list,
                help_text='Empty list means the offer applies to all branches.',
            ),
        ),
        migrations.AddField(
            model_name='offer',
            name='rules',
            field=models.JSONField(
                blank=True,
                default=dict,
                help_text='Type-specific rules (e.g. BOGO buy/get item ids and quantities).',
            ),
        ),
        migrations.AddField(
            model_name='offer',
            name='schedule',
            field=models.JSONField(
                blank=True,
                default=dict,
                help_text=(
                    'Offer validity schedule: mode, timezone, date_range, specific_dates, '
                    'days_of_week, all_day, time_windows.'
                ),
            ),
        ),
        migrations.AlterField(
            model_name='offer',
            name='type',
            field=models.CharField(
                choices=[
                    ('FLAT', 'Flat Discount'),
                    ('CATEGORY', 'Category Wise'),
                    ('ITEM', 'Item Wise'),
                    ('BOGO', 'Buy X Get Y'),
                    ('MIN_ORDER', 'Min Order Discount'),
                    ('FREE_DELIVERY', 'Free Delivery'),
                    ('COMBO', 'Combo Item'),
                ],
                max_length=20,
            ),
        ),
        migrations.AddField(
            model_name='order',
            name='offer',
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=models.deletion.SET_NULL,
                related_name='orders',
                to='rb.offer',
            ),
        ),
        migrations.AddField(
            model_name='order',
            name='offer_code',
            field=models.CharField(blank=True, default='', max_length=50),
        ),
        migrations.RunPython(backfill_offer_schedules, migrations.RunPython.noop),
        migrations.RunPython(backfill_order_offer_fields, migrations.RunPython.noop),
    ]
