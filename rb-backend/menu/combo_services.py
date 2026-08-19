"""Combo menu item pricing, validation, and order snapshots."""

from __future__ import annotations

from decimal import ROUND_HALF_UP, Decimal

from menu.models import MenuComboComponent, MenuItem, MenuItemVariant

TWOPLACES = Decimal('0.01')


def money(value: Decimal | int | float | str) -> Decimal:
    """Round to paisa — same policy as rb.tax_engine.q2 (ROUND_HALF_UP)."""
    return Decimal(str(value)).quantize(TWOPLACES, rounding=ROUND_HALF_UP)


def resolve_combo_line_quantity(payload: dict, *, context: str = '') -> int:
    """Parse quantity from a combo/component payload.

    Omitted or empty quantity defaults to 1. Explicit 0 or negative values raise ValueError.
    """
    if 'quantity' not in payload:
        return 1
    value = payload.get('quantity')
    if value is None or value == '':
        return 1
    try:
        quantity = int(value)
    except (TypeError, ValueError) as exc:
        label = f' for {context}' if context else ''
        raise ValueError(f'Invalid quantity{label}: {value!r}.') from exc
    if quantity < 1:
        label = f' for {context}' if context else ''
        raise ValueError(f'Quantity{label} must be at least 1 (got {quantity}).')
    return quantity


def is_combo_item(menu_item: MenuItem | None) -> bool:
    return bool(menu_item and menu_item.item_type == MenuItem.ItemType.COMBO)


def component_unit_price(*, component_item: MenuItem, variant: MenuItemVariant | None) -> Decimal:
    if variant is not None:
        return variant.price
    return component_item.discounted_price


def component_line_total(component: MenuComboComponent) -> Decimal:
    return component_unit_price(
        component_item=component.component_item,
        variant=component.variant,
    ) * Decimal(component.quantity)


def compute_combo_base_price(combo_item: MenuItem) -> Decimal:
    total = Decimal('0')
    for component in combo_item.combo_components.select_related(
        'component_item', 'variant'
    ).order_by('sort_order', 'id'):
        total += component_line_total(component)
    return total


def apply_menu_item_discount(price: Decimal, discount_percent: Decimal | int) -> Decimal:
    if discount_percent:
        return money(price * (Decimal('1') - (Decimal(discount_percent) / Decimal('100'))))
    return money(price)


def get_combo_unit_price(combo_item: MenuItem) -> Decimal:
    return apply_menu_item_discount(
        compute_combo_base_price(combo_item),
        combo_item.discount_percent,
    )


def get_menu_item_unit_price(menu_item: MenuItem) -> Decimal:
    if is_combo_item(menu_item):
        return get_combo_unit_price(menu_item)
    return money(menu_item.discounted_price)


def get_unavailable_combo_component_names(combo_item: MenuItem) -> list[str]:
    unavailable: list[str] = []
    for component in combo_item.combo_components.select_related('component_item').order_by(
        'sort_order', 'id'
    ):
        item = component.component_item
        if not item.is_active or not item.is_available:
            unavailable.append(item.name)
    return unavailable


def build_order_components_snapshot(combo_item: MenuItem) -> list[dict]:
    snapshot: list[dict] = []
    for component in combo_item.combo_components.select_related(
        'component_item', 'variant'
    ).order_by('sort_order', 'id'):
        unit = component_unit_price(
            component_item=component.component_item,
            variant=component.variant,
        )
        snapshot.append(
            {
                'menu_item_id': component.component_item_id,
                'name': component.component_item.name,
                'quantity': component.quantity,
                'variant_name': component.variant.name if component.variant_id else '',
                'unit_price': str(unit),
            }
        )
    return snapshot


def serialize_combo_components_for_read(combo_item: MenuItem) -> list[dict]:
    rows: list[dict] = []
    for component in combo_item.combo_components.select_related(
        'component_item', 'variant'
    ).order_by('sort_order', 'id'):
        unit = component_unit_price(
            component_item=component.component_item,
            variant=component.variant,
        )
        rows.append(
            {
                'id': component.id,
                'component_item': component.component_item_id,
                'component_name': component.component_item.name,
                'quantity': component.quantity,
                'variant': component.variant_id,
                'variant_name': component.variant.name if component.variant_id else '',
                'unit_price': str(unit),
                'line_total': str(component_line_total(component)),
                'sort_order': component.sort_order,
            }
        )
    return rows


def sync_combo_components(*, combo_item: MenuItem, components_data: list[dict]) -> None:
    combo_item.combo_components.all().delete()
    for index, row in enumerate(components_data):
        MenuComboComponent.objects.create(
            combo_item=combo_item,
            component_item_id=row['component_item'].id,
            quantity=row['quantity'],
            variant=row.get('variant'),
            sort_order=row.get('sort_order', index),
        )


def validate_combo_component_rows(
    *,
    branch_id: int,
    components_data: list[dict],
    combo_item: MenuItem | None = None,
) -> list[dict]:
    if not components_data:
        raise ValueError('Combo must include at least one component.')

    validated: list[dict] = []
    seen_component_ids: set[int] = set()

    for index, raw in enumerate(components_data):
        component_id = raw.get('component_item') or raw.get('component_item_id')
        if not component_id:
            raise ValueError(f'Component at index {index} is missing component_item.')

        try:
            component_item = MenuItem.objects.get(pk=component_id)
        except MenuItem.DoesNotExist as exc:
            raise ValueError(f'Component menu item {component_id} not found.') from exc

        if component_item.branch_id != branch_id:
            raise ValueError(f'{component_item.name} does not belong to this branch.')
        if component_item.item_type != MenuItem.ItemType.STANDARD:
            raise ValueError(f'{component_item.name} cannot be used as a combo component.')
        if combo_item and component_item.pk == combo_item.pk:
            raise ValueError('A combo cannot include itself as a component.')

        quantity = resolve_combo_line_quantity(raw, context=component_item.name)

        if component_item.pk in seen_component_ids:
            raise ValueError(f'{component_item.name} is listed more than once.')
        seen_component_ids.add(component_item.pk)

        variant = None
        variant_id = raw.get('variant') or raw.get('variant_id')
        if variant_id:
            try:
                variant = MenuItemVariant.objects.get(
                    pk=variant_id,
                    item=component_item,
                    is_active=True,
                )
            except MenuItemVariant.DoesNotExist as exc:
                raise ValueError(f'Invalid variant for {component_item.name}.') from exc
        elif component_item.variants.filter(is_active=True).exists():
            default_variant = (
                component_item.variants.filter(is_active=True, is_default=True).first()
                or component_item.variants.filter(is_active=True).first()
            )
            variant = default_variant

        validated.append(
            {
                'component_item': component_item,
                'quantity': quantity,
                'variant': variant,
                'sort_order': int(raw.get('sort_order', index)),
            }
        )

    return validated


def format_components_snapshot_sub_lines(components_snapshot: list | None) -> list[dict]:
    """Shared KOT/KDS shape for combo component sub-lines."""
    if not components_snapshot:
        return []
    return [
        {
            'name': row.get('name', ''),
            'quantity': row.get('quantity', 1),
            'variant_name': row.get('variant_name', ''),
        }
        for row in components_snapshot
    ]
