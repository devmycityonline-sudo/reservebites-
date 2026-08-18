"""Shared GST tax fixtures for tests.

Prefer ``create_menu_item_with_tax`` over raw ``MenuItem.objects.create`` in tests.
``tax_category`` is required for checkout / POS / kiosk / order-amend paths —
omitting it raises ``MissingTaxCategoryError`` from ``compute_order_tax``.

Pass ``tax_category=None`` only when a test intentionally asserts fail-closed
behavior for untaxed items.

Also call ``ensure_system_fee_tax_categories`` (via ``create_menu_item_with_tax``)
so delivery / packaging / platform fee lines resolve an active rate at checkout.
"""

from __future__ import annotations

from datetime import timedelta
from decimal import Decimal
from time import sleep

from django.db import IntegrityError, OperationalError, connection
from django.utils import timezone

from menu.models import MenuItem
from rb.tax_models import TaxCategory, TaxCategoryVersion

DEFAULT_TEST_FOOD_TAX_NAME = 'Shared Test Food (5%)'

_SYSTEM_FEE_SPECS = (
    (
        'Shared Test Delivery Fee',
        '996511',
        TaxCategory.AppliesTo.DELIVERY,
        Decimal('9.00'),
        Decimal('9.00'),
        Decimal('18.00'),
    ),
    (
        'Shared Test Packaging Fee',
        '998599',
        TaxCategory.AppliesTo.PACKAGING,
        Decimal('9.00'),
        Decimal('9.00'),
        Decimal('18.00'),
    ),
    (
        'Shared Test Platform Fee',
        '998599',
        TaxCategory.AppliesTo.PLATFORM,
        Decimal('9.00'),
        Decimal('9.00'),
        Decimal('18.00'),
    ),
)


def _require_test_database() -> None:
    """Refuse to seed fixture rows into a non-test database."""
    db_name = connection.settings_dict.get('NAME') or ''
    if not str(db_name).startswith('test_'):
        raise RuntimeError(
            'rb.test_utils.tax_fixtures must run against a test database '
            f'(connection NAME should start with "test_"); got {db_name!r}. '
            'Use `python manage.py test`, not manage.py shell or the dev server.'
        )


def _ensure_category_with_open_version(
    *,
    name: str,
    hsn_sac_code: str,
    applies_to: str,
    cgst: Decimal,
    sgst: Decimal,
    igst: Decimal,
    is_system: bool = False,
) -> TaxCategory:
    """Idempotent category+version seed; retries MySQL deadlock / unique races."""
    _require_test_database()
    last_exc: Exception | None = None
    for attempt in range(6):
        try:
            cat = TaxCategory.objects.filter(name=name).first()
            if cat is None:
                try:
                    cat = TaxCategory.objects.create(
                        name=name,
                        hsn_sac_code=hsn_sac_code,
                        applies_to=applies_to,
                        is_active=True,
                        is_system=is_system,
                    )
                except IntegrityError:
                    cat = TaxCategory.objects.get(name=name)

            updates = []
            if not cat.is_active:
                cat.is_active = True
                updates.append('is_active')
            if cat.hsn_sac_code != hsn_sac_code:
                cat.hsn_sac_code = hsn_sac_code
                updates.append('hsn_sac_code')
            if cat.applies_to != applies_to:
                cat.applies_to = applies_to
                updates.append('applies_to')
            if updates:
                cat.save(update_fields=updates)

            if not TaxCategoryVersion.objects.filter(
                tax_category=cat,
                effective_to__isnull=True,
            ).exists():
                try:
                    TaxCategoryVersion.objects.create(
                        tax_category=cat,
                        cgst_percent=cgst,
                        sgst_percent=sgst,
                        igst_percent=igst,
                        cess_percent=Decimal('0'),
                        effective_from=timezone.now() - timedelta(days=1),
                    )
                except (IntegrityError, OperationalError):
                    # Concurrent seed or overlap trigger — open version may already exist.
                    if not TaxCategoryVersion.objects.filter(
                        tax_category=cat,
                        effective_to__isnull=True,
                    ).exists():
                        raise
            return cat
        except OperationalError as exc:
            last_exc = exc
            sleep(0.05 * (attempt + 1))
    assert last_exc is not None
    raise last_exc


def ensure_system_fee_tax_categories() -> dict[str, TaxCategory]:
    """Ensure active delivery/packaging/platform categories with open rate versions."""
    _require_test_database()
    out: dict[str, TaxCategory] = {}
    for name, hsn, applies, cgst, sgst, igst in _SYSTEM_FEE_SPECS:
        existing = (
            TaxCategory.objects.filter(applies_to=applies, is_active=True)
            .order_by('id')
            .first()
        )
        if existing:
            if not TaxCategoryVersion.objects.filter(
                tax_category=existing,
                effective_to__isnull=True,
            ).exists():
                TaxCategoryVersion.objects.create(
                    tax_category=existing,
                    cgst_percent=cgst,
                    sgst_percent=sgst,
                    igst_percent=igst,
                    cess_percent=Decimal('0'),
                    effective_from=timezone.now() - timedelta(days=1),
                )
            out[applies] = existing
        else:
            out[applies] = _ensure_category_with_open_version(
                name=name,
                hsn_sac_code=hsn,
                applies_to=applies,
                cgst=cgst,
                sgst=sgst,
                igst=igst,
                is_system=True,
            )
    return out


def ensure_test_food_tax_category(
    *,
    name: str = DEFAULT_TEST_FOOD_TAX_NAME,
) -> TaxCategory:
    """Food tax category + open version used by default menu-item fixtures."""
    ensure_system_fee_tax_categories()
    return _ensure_category_with_open_version(
        name=name,
        hsn_sac_code='996331',
        applies_to=TaxCategory.AppliesTo.FOOD,
        cgst=Decimal('2.50'),
        sgst=Decimal('2.50'),
        igst=Decimal('5.00'),
        is_system=False,
    )


def create_menu_item_with_tax(**kwargs) -> MenuItem:
    """Create a MenuItem with a resolvable tax category (unless explicitly overridden).

    Use this instead of raw ``MenuItem.objects.create`` in tests, since
    ``tax_category`` is required for checkout. Pass ``tax_category=None`` only
    for intentional fail-closed cases.
    """
    _require_test_database()
    kwargs = dict(kwargs)

    if 'tax_category' not in kwargs and 'tax_category_id' not in kwargs:
        kwargs['tax_category'] = ensure_test_food_tax_category()
        kwargs.setdefault('tax_category_locked', True)
    elif kwargs.get('tax_category') is None and 'tax_category_id' not in kwargs:
        kwargs.pop('tax_category', None)
        ensure_system_fee_tax_categories()
    else:
        ensure_system_fee_tax_categories()

    return MenuItem.objects.create(**kwargs)
