from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0068_support_ticket_due_at'),
    ]

    operations = [
        migrations.AddField(
            model_name='supportticket',
            name='category',
            field=models.CharField(
                blank=True,
                choices=[
                    ('not_received', "Didn't receive order"),
                    ('wrong_missing_items', 'Wrong/missing items'),
                    ('item_quality', 'Item quality issue'),
                    ('payment_issue', 'Payment issue'),
                    ('refund_request', 'Refund request'),
                    ('other', 'Other'),
                ],
                default='',
                max_length=30,
            ),
        ),
        migrations.AddField(
            model_name='supportticket',
            name='order',
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name='support_tickets',
                to='rb.order',
            ),
        ),
    ]
