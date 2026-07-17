"""Backfill BranchAddonSubscription rows from legacy BranchDeviceAllocation defaults."""

from django.db import migrations

DEVICE_CODES = ('kiosk', 'pos', 'kds')


def backfill_branch_device_addons(apps, schema_editor):
    Branch = apps.get_model('rb', 'Branch')
    BranchDeviceAllocation = apps.get_model('rb', 'BranchDeviceAllocation')
    AddonModule = apps.get_model('rb', 'AddonModule')
    BranchAddonSubscription = apps.get_model('rb', 'BranchAddonSubscription')

    addons = {a.code: a for a in AddonModule.objects.filter(code__in=DEVICE_CODES)}
    if not addons:
        print('0090_backfill: no AddonModule rows for kiosk/pos/kds — skipping')
        return

    branches = list(Branch.objects.all().order_by('id'))
    created = 0
    skipped_existing = 0
    per_code = {code: 0 for code in DEVICE_CODES}
    affected_branch_ids = set()

    for branch in branches:
        for code in DEVICE_CODES:
            addon = addons.get(code)
            if addon is None:
                continue
            if BranchAddonSubscription.objects.filter(branch_id=branch.id, addon_id=addon.id).exists():
                skipped_existing += 1
                continue
            alloc = BranchDeviceAllocation.objects.filter(
                branch_id=branch.id,
                device_type=code,
            ).first()
            qty = int(alloc.quantity) if alloc else 1
            BranchAddonSubscription.objects.create(
                branch_id=branch.id,
                addon_id=addon.id,
                quantity=max(1, qty),
                is_active=True,
            )
            created += 1
            per_code[code] += 1
            affected_branch_ids.add(branch.id)

    print(
        '0090_backfill_branch_device_addons: '
        f'branches_total={len(branches)} '
        f'branches_affected={len(affected_branch_ids)} '
        f'rows_created={created} '
        f'rows_skipped_existing={skipped_existing} '
        f'created_by_code={per_code}'
    )


def noop_reverse(apps, schema_editor):
    pass


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0089_cancel_at_period_end'),
    ]

    operations = [
        migrations.RunPython(backfill_branch_device_addons, noop_reverse),
    ]
