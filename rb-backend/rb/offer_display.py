"""Read-only helpers to resolve human-readable offer eligibility for public APIs."""

from __future__ import annotations

from decimal import Decimal

from rb.offer_models import Offer
from rb.offer_services import _resolve_bogo_rules


def collect_offer_reference_ids(offers: list[Offer]) -> tuple[set[int], set[int]]:
    """Return (menu_item_ids, menu_category_ids) referenced across offers."""
    item_ids: set[int] = set()
    category_ids: set[int] = set()

    for offer in offers:
        applicable = _normalize_id_list(offer.applicable_to)

        if offer.type == Offer.OfferType.CATEGORY:
            category_ids.update(applicable)
        elif offer.type in (Offer.OfferType.ITEM, Offer.OfferType.COMBO):
            item_ids.update(applicable)
        elif offer.type == Offer.OfferType.BOGO:
            rules = offer.rules if isinstance(offer.rules, dict) else {}
            buy_ids = _normalize_id_list(rules.get('buy_item_ids'))
            get_ids = _normalize_id_list(rules.get('get_item_ids'))
            if buy_ids:
                item_ids.update(buy_ids)
            else:
                item_ids.update(applicable)
            if get_ids:
                item_ids.update(get_ids)

    return item_ids, category_ids


def build_offer_display_maps(offers: list[Offer], *, branch_id: int | None = None) -> dict[str, dict]:
    """Batch-resolve menu item and category names for a list of offers."""
    item_ids, category_ids = collect_offer_reference_ids(offers)
    restaurant_ids = {offer.restaurant_id for offer in offers if getattr(offer, 'restaurant_id', None)}

    items_by_id: dict[int, dict] = {}
    category_names_by_id: dict[int, str] = {}

    if item_ids:
        from menu.models import MenuItem

        def _item_rows(qs):
            return {
                row['id']: {
                    'name': row['name'],
                    'base_price': row['base_price'],
                    'image': row['image'] or '',
                }
                for row in qs.values('id', 'name', 'base_price', 'image')
            }

        item_qs = MenuItem.objects.filter(id__in=item_ids)
        if branch_id is not None:
            branch_qs = item_qs.filter(branch_id=branch_id)
            items_by_id.update(_item_rows(branch_qs))
        if restaurant_ids:
            restaurant_qs = item_qs.filter(branch__restaurant_id__in=restaurant_ids)
            items_by_id.update(_item_rows(restaurant_qs))
        else:
            items_by_id.update(_item_rows(item_qs))

        missing_ids = set(item_ids) - set(items_by_id)
        if missing_ids:
            items_by_id.update(_item_rows(MenuItem.objects.filter(id__in=missing_ids)))

    category_images_by_id: dict[int, str] = {}
    if category_ids:
        from menu.models import MenuCategory, MenuItem as CategoryMenuItem

        category_names_by_id = {
            row['id']: row['name']
            for row in MenuCategory.objects.filter(id__in=category_ids).values('id', 'name')
        }
        for row in (
            CategoryMenuItem.objects.filter(category_id__in=category_ids, is_active=True)
            .exclude(image='')
            .order_by('-is_featured', 'sort_order', 'id')
            .values('category_id', 'image')
        ):
            if row['category_id'] not in category_images_by_id and row['image']:
                category_images_by_id[row['category_id']] = row['image']

    return {
        'items_by_id': items_by_id,
        'category_names_by_id': category_names_by_id,
        'category_images_by_id': category_images_by_id,
    }


def offer_public_serializer_context(
    offers: Offer | list[Offer],
    *,
    branch_id: int | None = None,
) -> dict:
    if isinstance(offers, Offer):
        offers = [offers]
    return {'offer_display_maps': build_offer_display_maps(offers, branch_id=branch_id)}


def _normalize_id_list(raw) -> list[int]:
    if not raw:
        return []
    ids: list[int] = []
    for value in raw:
        try:
            parsed = int(value)
        except (TypeError, ValueError):
            continue
        if parsed > 0:
            ids.append(parsed)
    return ids


def _format_item_base_price(value) -> str | None:
    if value is None:
        return None
    return str(Decimal(str(value)).quantize(Decimal('0.01')))


def _item_ref(item_id: int, items_by_id: dict[int, dict]) -> dict:
    meta = items_by_id.get(item_id) or {}
    ref = {'id': item_id, 'name': meta.get('name') or f'Item #{item_id}'}
    price = _format_item_base_price(meta.get('base_price'))
    if price is not None:
        ref['price'] = price
    return ref


def resolve_applicable_item_names(offer: Offer, items_by_id: dict[int, dict]) -> list[str]:
    applicable = _normalize_id_list(offer.applicable_to)
    if offer.type not in (Offer.OfferType.ITEM, Offer.OfferType.COMBO):
        return []
    return [_item_ref(item_id, items_by_id)['name'] for item_id in applicable]


def resolve_applicable_category_names(offer: Offer, category_names: dict[int, str]) -> list[str]:
    applicable = _normalize_id_list(offer.applicable_to)
    if offer.type != Offer.OfferType.CATEGORY:
        return []
    return [category_names.get(cat_id) or f'Category #{cat_id}' for cat_id in applicable]


def resolve_bogo_item_refs(offer: Offer, items_by_id: dict[int, dict], *, side: str) -> list[dict]:
    if offer.type != Offer.OfferType.BOGO:
        return []
    config = _resolve_bogo_rules(offer)
    ids = config['buy_item_ids'] if side == 'buy' else config['get_item_ids']
    return [_item_ref(item_id, items_by_id) for item_id in ids]


def resolve_offer_food_image(offer: Offer, maps: dict | None = None) -> str | None:
    """First real dish photo for a marketplace banner: item, then category dish."""
    maps = maps or {}
    items_by_id = maps.get('items_by_id') or {}
    category_images = maps.get('category_images_by_id') or {}

    item_ids: list[int] = []
    if offer.type in (Offer.OfferType.ITEM, Offer.OfferType.COMBO):
        item_ids = _normalize_id_list(offer.applicable_to)
    elif offer.type == Offer.OfferType.BOGO:
        rules = offer.rules if isinstance(offer.rules, dict) else {}
        item_ids = _normalize_id_list(rules.get('buy_item_ids')) + _normalize_id_list(rules.get('get_item_ids'))
        if not item_ids:
            item_ids = _normalize_id_list(offer.applicable_to)
    elif offer.type == Offer.OfferType.CATEGORY:
        for cat_id in _normalize_id_list(offer.applicable_to):
            image = (category_images.get(cat_id) or '').strip()
            if image:
                return image
        return None

    for item_id in item_ids:
        image = str((items_by_id.get(item_id) or {}).get('image') or '').strip()
        if image:
            return image
    return None
