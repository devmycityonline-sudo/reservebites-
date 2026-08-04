# Generated manually for POS PIN fixed 4-digit policy.

from django.db import migrations


def clear_variable_length_pos_pins(apps, schema_editor):
    """
    Staff POS PIN is now exactly 4 digits. Existing pin_hash values cannot
    reveal prior length, so revoke all stored PINs and require owners to
    re-assign a 4-digit PIN (avoids silent unlock failures for legacy 5/6-digit PINs).
    """
    StaffPosPin = apps.get_model('rb', 'StaffPosPin')
    StaffPosPinAuditLog = apps.get_model('rb', 'StaffPosPinAuditLog')
    # Audit first while rows still exist.
    for pin in StaffPosPin.objects.all().iterator():
        StaffPosPinAuditLog.objects.create(
            action='revoke',
            staff_user_id=pin.staff_user_id,
            branch_id=pin.branch_id,
            restaurant_id=pin.restaurant_id,
            actor_id=None,
            ip_address=None,
            metadata={'reason': 'forced_reset_fixed_4_digit_policy'},
        )
    StaffPosPin.objects.all().delete()


def noop_reverse(apps, schema_editor):
    # Cannot restore deleted hashes.
    pass


class Migration(migrations.Migration):
    dependencies = [
        ('rb', '0109_loyalty_discount_funded_by'),
    ]

    operations = [
        migrations.RunPython(clear_variable_length_pos_pins, noop_reverse),
    ]
