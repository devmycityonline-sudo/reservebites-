# Generated manually for order_rejected notification type

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0104_order_cancelled_notification_type'),
    ]

    operations = [
        migrations.AlterField(
            model_name='notification',
            name='type',
            field=models.CharField(
                choices=[
                    ('application_approved', 'Application Approved'),
                    ('application_rejected', 'Application Rejected'),
                    ('new_restaurant_application', 'New Restaurant Application'),
                    ('new_delivery_agent_application', 'New Delivery Agent Application'),
                    ('new_order', 'New Order'),
                    ('reservation_created', 'Reservation Created'),
                    ('reservation_update', 'Reservation Update'),
                    ('loyalty_points_expiring', 'Loyalty Points Expiring'),
                    ('loyalty_points_earned', 'Loyalty Points Earned'),
                    ('loyalty_tier_upgraded', 'Loyalty Tier Upgraded'),
                    ('loyalty_points_redeemed', 'Loyalty Points Redeemed'),
                    ('loyalty_admin_adjustment', 'Loyalty Admin Adjustment'),
                    ('loyalty_birthday_bonus', 'Loyalty Birthday Bonus'),
                    ('saas_trial_reminder', 'SaaS Trial Reminder'),
                    ('waiter_called', 'Waiter Called'),
                    ('order_cancelled', 'Order Cancelled'),
                    ('order_rejected', 'Order Rejected'),
                ],
                max_length=40,
            ),
        ),
    ]
