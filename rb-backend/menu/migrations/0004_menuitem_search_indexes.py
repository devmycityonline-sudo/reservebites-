from django.db import migrations


class Migration(migrations.Migration):
    dependencies = [
        ('menu', '0003_menu_category_food_category'),
    ]

    operations = [
        migrations.RunSQL(
            sql='CREATE FULLTEXT INDEX ft_menu_items_name_desc ON menu_items (name, description)',
            reverse_sql='DROP INDEX ft_menu_items_name_desc ON menu_items',
        ),
        migrations.RunSQL(
            sql='CREATE INDEX idx_menu_items_name ON menu_items (name)',
            reverse_sql='DROP INDEX idx_menu_items_name ON menu_items',
        ),
    ]
