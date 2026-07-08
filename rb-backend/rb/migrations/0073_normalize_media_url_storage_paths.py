from urllib.parse import urlparse

from django.db import migrations


def _normalize_media_url(value: str) -> str:
    path = (value or '').strip()
    if not path:
        return path
    if path.startswith(('http://', 'https://')):
        parsed = urlparse(path)
        path = parsed.path or ''
        if not path:
            return ''
        if '/media/' in path:
            idx = path.index('/media/')
            return path[idx:]
        return path
    if not path.startswith('/media/'):
        return f'/media/{path.lstrip("/")}'
    return path


def normalize_absolute_media_urls(apps, schema_editor):
    Restaurant = apps.get_model('rb', 'Restaurant')
    MenuItem = apps.get_model('menu', 'MenuItem')
    MenuCategory = apps.get_model('menu', 'MenuCategory')

    for restaurant in Restaurant.objects.all().only('id', 'logo', 'banner'):
        update_fields = []
        if restaurant.logo:
            normalized = _normalize_media_url(restaurant.logo)
            if normalized != restaurant.logo:
                restaurant.logo = normalized
                update_fields.append('logo')
        if restaurant.banner:
            normalized = _normalize_media_url(restaurant.banner)
            if normalized != restaurant.banner:
                restaurant.banner = normalized
                update_fields.append('banner')
        if update_fields:
            restaurant.save(update_fields=update_fields)

    for item in MenuItem.objects.exclude(image='').exclude(image__isnull=True).only('id', 'image'):
        normalized = _normalize_media_url(item.image)
        if normalized != item.image:
            item.image = normalized
            item.save(update_fields=['image'])

    for category in MenuCategory.objects.exclude(image='').exclude(image__isnull=True).only('id', 'image'):
        normalized = _normalize_media_url(category.image)
        if normalized != category.image:
            category.image = normalized
            category.save(update_fields=['image'])


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0072_merge_20260707_1722'),
        ('menu', '0007_repair_cross_branch_menu_items'),
    ]

    operations = [
        migrations.RunPython(normalize_absolute_media_urls, migrations.RunPython.noop),
    ]
