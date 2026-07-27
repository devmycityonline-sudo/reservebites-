"""Seed tax categories, map food categories, backfill menu items, MySQL overlap trigger."""

from decimal import Decimal

from django.db import migrations, connection
from django.utils import timezone


def seed_and_backfill(apps, schema_editor):
    TaxCategory = apps.get_model('rb', 'TaxCategory')
    TaxCategoryVersion = apps.get_model('rb', 'TaxCategoryVersion')
    FoodCategory = apps.get_model('rb', 'FoodCategory')
    MenuItem = apps.get_model('menu', 'MenuItem')
    MenuCategory = apps.get_model('menu', 'MenuCategory')

    now = timezone.now()

    defaults = [
        ('Standard Food (5%)', '996331', 'food', Decimal('2.50'), Decimal('2.50'), Decimal('5.00'), True),
        ('Packaged Beverage (18%)', '2202', 'beverage', Decimal('9.00'), Decimal('9.00'), Decimal('18.00'), False),
        ('Delivery Fee', '996511', 'delivery', Decimal('9.00'), Decimal('9.00'), Decimal('18.00'), True),
        ('Packaging Fee', '998599', 'packaging', Decimal('9.00'), Decimal('9.00'), Decimal('18.00'), True),
    ]

    created = {}
    for name, hsn, applies, cgst, sgst, igst, is_system in defaults:
        cat, _ = TaxCategory.objects.get_or_create(
            name=name,
            defaults={
                'hsn_sac_code': hsn,
                'applies_to': applies,
                'is_active': True,
                'is_system': is_system,
            },
        )
        created[applies] = cat
        if not TaxCategoryVersion.objects.filter(tax_category_id=cat.id).exists():
            TaxCategoryVersion.objects.create(
                tax_category_id=cat.id,
                cgst_percent=cgst,
                sgst_percent=sgst,
                igst_percent=igst,
                cess_percent=Decimal('0'),
                effective_from=now,
                effective_to=None,
            )

    food_cat = created.get('food')
    bev_cat = created.get('beverage')
    if food_cat:
        # Heuristic mapping for beverage-like platform categories; everything else → food.
        beverage_keywords = ('beverage', 'drink', 'juice', 'shake', 'coffee', 'tea', 'soda', 'alcohol')
        for fc in FoodCategory.objects.all():
            name_l = (fc.name or '').lower()
            if any(k in name_l for k in beverage_keywords):
                fc.default_tax_category_id = bev_cat.id if bev_cat else food_cat.id
            else:
                fc.default_tax_category_id = food_cat.id
            fc.save(update_fields=['default_tax_category_id'])

        # Backfill every menu item from its MenuCategory.food_category default (or food fallback).
        for item in MenuItem.objects.select_related('category').iterator(chunk_size=500):
            tax_id = None
            cat = item.category
            if cat and cat.food_category_id:
                fc = FoodCategory.objects.filter(pk=cat.food_category_id).first()
                if fc and fc.default_tax_category_id:
                    tax_id = fc.default_tax_category_id
            if tax_id is None:
                tax_id = food_cat.id
            MenuItem.objects.filter(pk=item.pk).update(
                tax_category_id=tax_id,
                tax_category_locked=True,
            )


def create_overlap_trigger(apps, schema_editor):
    """MySQL trigger approximating a PostgreSQL exclusion constraint on version ranges."""
    if connection.vendor != 'mysql':
        return
    with connection.cursor() as cursor:
        cursor.execute('DROP TRIGGER IF EXISTS tax_category_version_no_overlap_insert')
        cursor.execute('DROP TRIGGER IF EXISTS tax_category_version_no_overlap_update')
        cursor.execute(
            """
            CREATE TRIGGER tax_category_version_no_overlap_insert
            BEFORE INSERT ON tax_category_versions
            FOR EACH ROW
            BEGIN
              IF EXISTS (
                SELECT 1 FROM tax_category_versions v
                WHERE v.tax_category_id = NEW.tax_category_id
                  AND (v.effective_to IS NULL OR NEW.effective_from < v.effective_to)
                  AND (NEW.effective_to IS NULL OR v.effective_from < NEW.effective_to)
              ) THEN
                SIGNAL SQLSTATE '45000'
                  SET MESSAGE_TEXT = 'Overlapping tax_category_versions effective range';
              END IF;
            END
            """
        )
        cursor.execute(
            """
            CREATE TRIGGER tax_category_version_no_overlap_update
            BEFORE UPDATE ON tax_category_versions
            FOR EACH ROW
            BEGIN
              IF EXISTS (
                SELECT 1 FROM tax_category_versions v
                WHERE v.tax_category_id = NEW.tax_category_id
                  AND v.id <> NEW.id
                  AND (v.effective_to IS NULL OR NEW.effective_from < v.effective_to)
                  AND (NEW.effective_to IS NULL OR v.effective_from < NEW.effective_to)
              ) THEN
                SIGNAL SQLSTATE '45000'
                  SET MESSAGE_TEXT = 'Overlapping tax_category_versions effective range';
              END IF;
            END
            """
        )


def drop_overlap_trigger(apps, schema_editor):
    if connection.vendor != 'mysql':
        return
    with connection.cursor() as cursor:
        cursor.execute('DROP TRIGGER IF EXISTS tax_category_version_no_overlap_insert')
        cursor.execute('DROP TRIGGER IF EXISTS tax_category_version_no_overlap_update')


def noop_reverse(apps, schema_editor):
    pass


class Migration(migrations.Migration):
    dependencies = [
        ('rb', '0095_gst_tax_engine'),
        ('menu', '0009_gst_tax_engine'),
    ]

    operations = [
        migrations.RunPython(seed_and_backfill, noop_reverse),
        migrations.RunPython(create_overlap_trigger, drop_overlap_trigger),
    ]
