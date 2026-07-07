from django.db import migrations
from django.db.models import Count


def dedupe_platform_menu_categories(apps, schema_editor):
    MenuCategory = apps.get_model('menu', 'MenuCategory')
    MenuItem = apps.get_model('menu', 'MenuItem')

    duplicate_groups = (
        MenuCategory.objects.filter(food_category_id__isnull=False)
        .values('branch_id', 'food_category_id')
        .annotate(count=Count('id'))
        .filter(count__gt=1)
    )
    for group in duplicate_groups:
        categories = list(
            MenuCategory.objects.filter(
                branch_id=group['branch_id'],
                food_category_id=group['food_category_id'],
            ).order_by('id')
        )
        keeper, *duplicates = categories
        duplicate_ids = [category.id for category in duplicates]
        MenuItem.objects.filter(category_id__in=duplicate_ids).update(category_id=keeper.id)
        MenuCategory.objects.filter(pk__in=duplicate_ids).delete()


class Migration(migrations.Migration):

    dependencies = [
        ('menu', '0004_menuitem_search_indexes'),
    ]

    operations = [
        migrations.RunPython(dedupe_platform_menu_categories, migrations.RunPython.noop),
    ]
