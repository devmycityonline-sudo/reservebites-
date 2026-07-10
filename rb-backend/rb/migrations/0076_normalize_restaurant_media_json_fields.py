from django.db import migrations


def _normalize_media_url(value: str) -> str:
    from rb.media_url_utils import normalize_media_storage_path

    return normalize_media_storage_path(value)


def normalize_restaurant_media_fields(apps, schema_editor):
    Restaurant = apps.get_model('rb', 'Restaurant')

    for restaurant in Restaurant.objects.all().only(
        'id',
        'logo',
        'banner',
        'restaurant_gallery',
        'food_gallery',
        'menu_gallery',
    ):
        update_fields = []

        if restaurant.logo:
            normalized_logo = _normalize_media_url(restaurant.logo)
            if normalized_logo != restaurant.logo:
                restaurant.logo = normalized_logo
                update_fields.append('logo')

        if restaurant.banner:
            normalized_banner = _normalize_media_url(restaurant.banner)
            if normalized_banner != restaurant.banner:
                restaurant.banner = normalized_banner
                update_fields.append('banner')

        for field_name in ('restaurant_gallery', 'food_gallery', 'menu_gallery'):
            current = getattr(restaurant, field_name) or []
            normalized = [_normalize_media_url(path) for path in current if path]
            if normalized != current:
                setattr(restaurant, field_name, normalized)
                update_fields.append(field_name)

        if update_fields:
            restaurant.save(update_fields=update_fields)


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0075_restaurant_temporary_closure'),
    ]

    operations = [
        migrations.RunPython(normalize_restaurant_media_fields, migrations.RunPython.noop),
    ]

