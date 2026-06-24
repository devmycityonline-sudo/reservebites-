from django.db import migrations


class Migration(migrations.Migration):
    """Merge parallel branches: table/floor work and cart/order work."""

    dependencies = [
        ('rb', '0018_table_guest_waiter_notes'),
        ('rb', '0016_cart_cartitem_order_orderitem'),
    ]

    operations = []
