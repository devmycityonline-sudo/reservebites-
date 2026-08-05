# POS Manager preset now includes menu/tables/orders so the POS UI can load.

from django.db import migrations

POS_MANAGER_PRESET = {
    'orders': True,
    'menu': True,
    'tables': True,
    'reservations': False,
    'takeaway': False,
    'pos': True,
    'kds': False,
    'inventory': False,
}

LEGACY_POS_ONLY_PRESET = {
    'orders': False,
    'menu': False,
    'tables': False,
    'reservations': False,
    'takeaway': False,
    'pos': True,
    'kds': False,
    'inventory': False,
}


def forwards(apps, schema_editor):
    RestaurantStaff = apps.get_model('rb', 'RestaurantStaff')
    for staff in RestaurantStaff.objects.filter(role='pos_manager').iterator():
        staff.permissions = dict(POS_MANAGER_PRESET)
        staff.save(update_fields=['permissions'])


def backwards(apps, schema_editor):
    RestaurantStaff = apps.get_model('rb', 'RestaurantStaff')
    for staff in RestaurantStaff.objects.filter(role='pos_manager').iterator():
        staff.permissions = dict(LEGACY_POS_ONLY_PRESET)
        staff.save(update_fields=['permissions'])


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0112_restaurant_max_seats_per_table'),
    ]

    operations = [
        migrations.RunPython(forwards, backwards),
    ]
