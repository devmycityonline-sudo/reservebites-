from django.db import migrations


class Migration(migrations.Migration):

    dependencies = [
        ('inventory', '0009_purchaseorder_purchase_request'),
    ]

    operations = [
        migrations.DeleteModel(
            name='MenuItemIngredient',
        ),
    ]
