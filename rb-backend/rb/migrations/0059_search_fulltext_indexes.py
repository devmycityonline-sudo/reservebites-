from django.db import migrations


class Migration(migrations.Migration):
    dependencies = [
        ('rb', '0058_customerprofile_preferences'),
    ]

    operations = [
        migrations.RunSQL(
            sql='CREATE FULLTEXT INDEX ft_restaurants_name_locality ON restaurants (name, locality)',
            reverse_sql='DROP INDEX ft_restaurants_name_locality ON restaurants',
        ),
        migrations.RunSQL(
            sql='CREATE FULLTEXT INDEX ft_branches_name ON branches (name)',
            reverse_sql='DROP INDEX ft_branches_name ON branches',
        ),
    ]
