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


def build_offer_display_maps(offers: list[Offer]) -> dict[str, dict]:
    """Batch-resolve menu item and category names for a list of offers."""
    item_ids, category_ids = collect_offer_reference_ids(offers)

    items_by_id: dict[int, dict] = {}
    category_names_by_id: dict[int, str] = {}

    if item_ids:
        from menu.models import MenuItem

        items_by_id = {
            row['id']: {
                'name': row['name'],
                'base_price': row['base_price'],
            }
            for row in MenuItem.objects.filter(id__in=item_ids).values('id', 'name', 'base_price')
        }

    if category_ids:
        from menu.models import MenuCategory

        category_names_by_id = {
            row['id']: row['name']
            for row in MenuCategory.objects.filter(id__in=category_ids).values('id', 'name')
        }

    return {
        'items_by_id': items_by_id,
        'category_names_by_id': category_names_by_id,
    }


def offer_public_serializer_context(offers: Offer | list[Offer]) -> dict:
    if isinstance(offers, Offer):
        offers = [offers]
    return {'offer_display_maps': build_offer_display_maps(offers)}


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
