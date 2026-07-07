from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('menu', '0005_dedupe_platform_menu_categories'),
    ]

    operations = [
        migrations.RemoveConstraint(
            model_name='menucategory',
            name='unique_branch_food_category',
        ),
        migrations.AddConstraint(
            model_name='menucategory',
            constraint=models.UniqueConstraint(
                fields=('branch', 'food_category'),
                name='unique_branch_food_category',
            ),
        ),
    ]
