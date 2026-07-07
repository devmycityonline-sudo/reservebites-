from django.db import migrations
from django.db.models import F
from django.utils.text import slugify


def _unique_category_slug(MenuCategory, branch_id, base_name):
    base_slug = slugify(base_name) or 'uncategorized'
    slug = base_slug
    counter = 1
    while MenuCategory.objects.filter(branch_id=branch_id, slug=slug).exists():
        slug = f'{base_slug}-{counter}'
        counter += 1
    return slug


def repair_cross_branch_menu_items(apps, schema_editor):
    MenuItem = apps.get_model('menu', 'MenuItem')
    MenuCategory = apps.get_model('menu', 'MenuCategory')

    mismatched_items = (
        MenuItem.objects
        .select_related('category')
        .exclude(branch_id=None)
        .exclude(category_id=None)
        .exclude(branch_id=F('category__branch_id'))
    )

    for item in mismatched_items.iterator():
        source_category = item.category

        target_category = None
        if source_category.food_category_id:
            target_category = MenuCategory.objects.filter(
                branch_id=item.branch_id,
                food_category_id=source_category.food_category_id,
            ).order_by('id').first()

        if target_category is None:
            target_category = MenuCategory.objects.filter(
                branch_id=item.branch_id,
                name__iexact=source_category.name,
            ).order_by('id').first()

        if target_category is None:
            fallback_name = source_category.name or 'Uncategorized'
            target_category = MenuCategory.objects.create(
                branch_id=item.branch_id,
                food_category_id=None,
                name=fallback_name,
                slug=_unique_category_slug(MenuCategory, item.branch_id, fallback_name),
                is_active=True,
                is_disabled_by_admin=False,
            )

        item.category_id = target_category.id
        item.save(update_fields=['category'])


class Migration(migrations.Migration):

    dependencies = [
        ('menu', '0006_menucategory_branch_food_category_unique'),
    ]

    operations = [
        migrations.RunPython(repair_cross_branch_menu_items, migrations.RunPython.noop),
    ]
