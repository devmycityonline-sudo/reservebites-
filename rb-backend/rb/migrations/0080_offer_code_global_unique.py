from django.db import migrations, models


def normalize_and_dedupe_offer_codes(apps, schema_editor):
    Offer = apps.get_model('rb', 'Offer')
    seen: dict[str, int] = {}

    for offer in Offer.objects.order_by('id'):
        raw = (offer.code or '').strip()
        normalized = raw.upper()
        if not normalized:
            normalized = f'OFFER{offer.id}'

        if normalized in seen:
            suffix = f'-{offer.id}'
            trimmed = normalized[: max(1, 50 - len(suffix))]
            normalized = f'{trimmed}{suffix}'

        if normalized != offer.code:
            offer.code = normalized
            offer.save(update_fields=['code'])

        seen[normalized] = offer.id


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0079_merge_20260710_1626'),
    ]

    operations = [
        migrations.RunPython(normalize_and_dedupe_offer_codes, migrations.RunPython.noop),
        migrations.RemoveConstraint(
            model_name='offer',
            name='unique_offer_code_per_restaurant',
        ),
        migrations.AddConstraint(
            model_name='offer',
            constraint=models.UniqueConstraint(fields=('code',), name='unique_offer_code_global'),
        ),
    ]
