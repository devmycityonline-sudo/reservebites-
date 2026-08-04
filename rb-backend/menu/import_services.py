import csv
import io
from decimal import Decimal, InvalidOperation

from django.db import transaction
from django.db.models import Max

from menu.category_validation import validate_owner_category_name
from menu.models import MenuCategory, MenuItem
from menu.tax_assignment import resolve_default_tax_category_id
from rb.models import FoodCategory

MAX_IMPORT_ROWS = 500
MAX_FILE_BYTES = 1024 * 1024
REQUIRED_HEADERS = frozenset({'category', 'item_name', 'price'})

FOOD_TYPE_ALIASES = {
    'veg': MenuItem.FoodType.VEG,
    'vegetarian': MenuItem.FoodType.VEG,
    'non_veg': MenuItem.FoodType.NON_VEG,
    'nonveg': MenuItem.FoodType.NON_VEG,
    'non_vegetarian': MenuItem.FoodType.NON_VEG,
    'egg': MenuItem.FoodType.EGG,
    'jain': MenuItem.FoodType.JAIN,
    'vegan': MenuItem.FoodType.VEGAN,
}


class MenuImportFileError(Exception):
    pass


class MenuImportRowError(Exception):
    def __init__(self, message, field=None):
        self.message = message
        self.field = field
        super().__init__(message)


def _cell(row, key):
    value = row.get(key)
    if value is None:
        return ''
    return str(value).strip()


def _parse_bool(value, *, default):
    if value is None or str(value).strip() == '':
        return default
    normalized = str(value).strip().lower()
    if normalized in ('yes', 'true', '1', 'y'):
        return True
    if normalized in ('no', 'false', '0', 'n'):
        return False
    raise MenuImportRowError(f'Invalid yes/no value: {value}')


def _parse_food_type(value):
    if not value or not str(value).strip():
        return MenuItem.FoodType.VEG
    normalized = str(value).strip().lower().replace(' ', '_').replace('-', '_')
    if normalized in FOOD_TYPE_ALIASES:
        return FOOD_TYPE_ALIASES[normalized]
    raise MenuImportRowError(
        f'Invalid food_type: {value}. Use veg, non_veg, egg, jain, or vegan.',
        field='food_type',
    )


def _parse_price(value):
    cleaned = (value or '').strip().replace(',', '')
    if not cleaned:
        raise MenuImportRowError('Price is required.', field='price')
    try:
        price = Decimal(cleaned)
    except (InvalidOperation, ValueError) as exc:
        raise MenuImportRowError(f'Invalid price: {value}', field='price') from exc
    if price < 0:
        raise MenuImportRowError('Price must be zero or greater.', field='price')
    if price.as_tuple().exponent < -2:
        raise MenuImportRowError('Price supports at most 2 decimal places.', field='price')
    return price


def _parse_optional_int(value, field_name):
    cleaned = (value or '').strip()
    if not cleaned:
        return None
    try:
        parsed = int(cleaned)
    except ValueError as exc:
        raise MenuImportRowError(f'Invalid {field_name}: {value}', field=field_name) from exc
    if parsed < 0:
        raise MenuImportRowError(f'{field_name} must be zero or greater.', field=field_name)
    return parsed


def _parse_discount_percent(value):
    cleaned = (value or '').strip()
    if not cleaned:
        return Decimal('0')
    try:
        parsed = Decimal(cleaned.replace(',', ''))
    except (InvalidOperation, ValueError) as exc:
        raise MenuImportRowError(f'Invalid discount_percent: {value}', field='discount_percent') from exc
    if parsed < 0 or parsed > 100:
        raise MenuImportRowError('discount_percent must be between 0 and 100.', field='discount_percent')
    return parsed


def _parse_tags(value):
    cleaned = (value or '').strip()
    if not cleaned:
        return []
    return [part.strip() for part in cleaned.split(',') if part.strip()]


def _normalize_fieldnames(fieldnames):
    if not fieldnames:
        raise MenuImportFileError('CSV header row is missing.')
    mapping = {}
    for header in fieldnames:
        if header is None:
            continue
        key = header.strip().lower().replace(' ', '_')
        if key:
            mapping[key] = header
    missing = REQUIRED_HEADERS - set(mapping.keys())
    if missing:
        raise MenuImportFileError(
            f'Missing required columns: {", ".join(sorted(missing))}',
        )
    return mapping


def _normalize_row(raw_row, header_map):
    normalized = {}
    for key, original in header_map.items():
        normalized[key] = _cell(raw_row, original)
    return normalized


def _validate_category_usable(category):
    if category.is_disabled_by_admin:
        raise MenuImportRowError('This category has been disabled by an administrator.')
    if category.food_category_id and category.food_category.is_disabled:
        raise MenuImportRowError('This platform category has been disabled.')


def resolve_or_create_category(branch, category_name, categories_created_counter):
    cleaned = (category_name or '').strip()
    if not cleaned:
        raise MenuImportRowError('Category is required.', field='category')

    existing = MenuCategory.objects.filter(branch=branch, name__iexact=cleaned).first()
    if existing:
        _validate_category_usable(existing)
        return existing, False

    food_category = FoodCategory.objects.filter(name__iexact=cleaned).first()
    if food_category:
        if food_category.is_disabled:
            raise MenuImportRowError('This platform category has been disabled.', field='category')
        menu_category, created = MenuCategory.objects.get_or_create(
            branch=branch,
            food_category=food_category,
            defaults={'name': food_category.name, 'is_active': True},
        )
        if not created:
            update_fields = []
            if not menu_category.is_active:
                menu_category.is_active = True
                update_fields.append('is_active')
            if menu_category.name != food_category.name:
                menu_category.name = food_category.name
                update_fields.append('name')
            if update_fields:
                update_fields.append('updated_at')
                menu_category.save(update_fields=update_fields)
        if created:
            categories_created_counter['count'] += 1
        return menu_category, created

    validation_error = validate_owner_category_name(cleaned, branch)
    if validation_error:
        raise MenuImportRowError(validation_error, field='category')

    menu_category = MenuCategory.objects.create(
        branch=branch,
        name=cleaned,
        is_active=True,
    )
    categories_created_counter['count'] += 1
    return menu_category, True


def _next_sort_order(category):
    current_max = (
        MenuItem.objects.filter(category=category).aggregate(max_order=Max('sort_order'))['max_order']
    )
    if current_max is None:
        return 0
    return int(current_max) + 1


def _import_row(branch, row, categories_created_counter):
    category_name = row['category']
    item_name = row['item_name']
    if not item_name:
        raise MenuImportRowError('item_name is required.', field='item_name')

    category, _created = resolve_or_create_category(branch, category_name, categories_created_counter)
    _validate_category_usable(category)

    tax_category_id = resolve_default_tax_category_id(category)
    if tax_category_id is None:
        raise MenuImportRowError(
            'No tax category available for this category and no platform food tax '
            'default exists — contact platform support before selling this item.',
            field='tax_category',
        )

    MenuItem.objects.create(
        branch=branch,
        category=category,
        name=item_name,
        description=row.get('description', ''),
        image=row.get('image_url', ''),
        food_type=_parse_food_type(row.get('food_type', '')),
        base_price=_parse_price(row.get('price', '')),
        discount_percent=_parse_discount_percent(row.get('discount_percent', '')),
        is_available=_parse_bool(row.get('available', ''), default=True),
        is_featured=_parse_bool(row.get('featured', ''), default=False),
        is_active=True,
        sort_order=_next_sort_order(category),
        prep_time_minutes=_parse_optional_int(row.get('prep_time_minutes', ''), 'prep_time_minutes'),
        calories=_parse_optional_int(row.get('calories', ''), 'calories'),
        tags=_parse_tags(row.get('tags', '')),
        tax_category_id=tax_category_id,
        tax_category_locked=True,
    )


def import_menu_items_from_csv(branch, uploaded_file):
    raw = uploaded_file.read()
    if not raw:
        raise MenuImportFileError('CSV file is empty.')

    try:
        text = raw.decode('utf-8-sig')
    except UnicodeDecodeError as exc:
        raise MenuImportFileError('CSV must be UTF-8 encoded.') from exc

    reader = csv.DictReader(io.StringIO(text))
    header_map = _normalize_fieldnames(reader.fieldnames)

    rows = list(reader)
    if not rows:
        raise MenuImportFileError('CSV file has no data rows.')
    if len(rows) > MAX_IMPORT_ROWS:
        raise MenuImportFileError(f'CSV exceeds the maximum of {MAX_IMPORT_ROWS} rows.')

    imported = 0
    failed = 0
    errors = []
    categories_created_counter = {'count': 0}

    for index, raw_row in enumerate(rows, start=2):
        row = _normalize_row(raw_row, header_map)
        try:
            with transaction.atomic():
                _import_row(branch, row, categories_created_counter)
            imported += 1
        except MenuImportRowError as exc:
            failed += 1
            errors.append({
                'row': index,
                'category': row.get('category', ''),
                'item_name': row.get('item_name', ''),
                'field': exc.field,
                'message': exc.message,
            })
        except Exception as exc:
            failed += 1
            errors.append({
                'row': index,
                'category': row.get('category', ''),
                'item_name': row.get('item_name', ''),
                'field': None,
                'message': str(exc),
            })

    return {
        'imported': imported,
        'failed': failed,
        'categories_created': categories_created_counter['count'],
        'errors': errors,
    }
