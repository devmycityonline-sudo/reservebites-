#!/usr/bin/env python
"""One-off cleanup for duplicate restaurant offers (same mechanic fingerprint).

Default mode is dry-run (report only). Pass --confirm to delete duplicates.

Fingerprint + canonical selection mirror rb-frontend/src/lib/offerDedup.ts.
Lineage merge groups copy chains whose DB rows lost BOGO `rules` on duplicate
(see OfferDuplicateView — rules/schedule are not copied).
"""
from __future__ import annotations

import argparse
import csv
import json
import os
import re
import sys
from collections import defaultdict
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import django

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'rb_backend.settings')
django.setup()

from django.db import transaction

from rb.offer_models import Offer

COPY_LABEL_RE = re.compile(r'\s*\(copy\)\s*', re.IGNORECASE)
COPY_SEGMENT_RE = re.compile(r'^COPY(?:\d+|[A-Z0-9]{4,12})$', re.IGNORECASE)


def is_copy_variant_code(code: str) -> bool:
    segments = (code or '').split('-')
    if len(segments) <= 1:
        return False
    return any(COPY_SEGMENT_RE.match(segment) for segment in segments[1:])


def looks_like_internal_copy(offer: Offer) -> bool:
    if COPY_LABEL_RE.search(offer.title or ''):
        return True
    return is_copy_variant_code(offer.code or '')


def sorted_ids(ids: list[Any] | None) -> str:
    if not ids:
        return ''
    cleaned = sorted({int(value) for value in ids if int(value) > 0})
    return ','.join(str(value) for value in cleaned)


def branch_scope_key(offer: Offer) -> str:
    scoped = [int(value) for value in (offer.branch_ids or []) if int(value) > 0]
    if not scoped:
        return '__chain__'
    return sorted_ids(scoped)


def schedule_key(offer: Offer) -> str:
    start = offer.start_date.isoformat() if offer.start_date else ''
    start = start.strip() or '__nostart__'
    end = offer.end_date.isoformat() if offer.end_date else ''
    end = end.strip() or '__ongoing__'
    return f'{start}|{end}'


def build_offer_fingerprint(offer: Offer) -> str:
    """Match rb-frontend/src/lib/offerDedup.ts buildOfferFingerprint."""
    rules = offer.rules or {}
    buy_ids = rules.get('buy_item_ids') if rules.get('buy_item_ids') else (
        list(offer.applicable_to or []) if offer.type == Offer.OfferType.BOGO else []
    )
    get_ids = rules.get('get_item_ids') or []
    buy_qty = rules.get('buy_quantity') or offer.buy_quantity or 1
    get_qty = rules.get('get_quantity') or offer.get_quantity or 1
    get_discount = rules.get('get_discount_percent', 100)
    services = ','.join(sorted(offer.service_types or []))

    parts = [
        offer.type,
        offer.discount_type,
        str(offer.discount_value),
        str(offer.min_order_value if offer.min_order_value is not None else ''),
        str(offer.max_discount_cap if offer.max_discount_cap is not None else ''),
        str(buy_qty),
        str(get_qty),
        str(get_discount),
        sorted_ids(buy_ids),
        sorted_ids(get_ids),
        sorted_ids(offer.applicable_to),
        services,
        branch_scope_key(offer),
        schedule_key(offer),
    ]
    return '|'.join(parts)


def code_lineage_root(code: str) -> str:
    """Root promo code before the first -COPY segment (e.g. OFFERGP1P1J)."""
    return (code or '').split('-COPY')[0]


def lineage_group_key(offer: Offer) -> tuple[Any, ...]:
    """Merge copy chains that share scope/schedule but diverge on missing rules JSON."""
    return (
        offer.restaurant_id,
        offer.type,
        branch_scope_key(offer),
        schedule_key(offer),
        sorted_ids(offer.applicable_to),
        ','.join(sorted(offer.service_types or [])),
        code_lineage_root(offer.code),
    )


def pick_canonical_offer(candidates: list[Offer]) -> Offer:
    return sorted(
        candidates,
        key=lambda offer: (
            1 if looks_like_internal_copy(offer) else 0,
            offer.id,
        ),
    )[0]


def should_consider_offer(offer: Offer) -> bool:
    """Inactive offers are only considered when clearly auto-copies with zero uses."""
    if offer.is_active:
        return True
    return offer.total_used_count == 0 and looks_like_internal_copy(offer)


@dataclass
class OfferReportRow:
    action: str
    offer_id: int
    code: str
    title: str
    restaurant_id: int
    restaurant_name: str
    fingerprint: str
    lineage_group: str
    canonical_offer_id: int
    canonical_code: str
    total_used_count: int
    is_active: bool
    is_copy_variant: bool
    reason: str


def _union_groups(groups: dict[Any, list[Offer]]) -> list[list[Offer]]:
    parent: dict[int, int] = {}

    def find(offer_id: int) -> int:
        parent.setdefault(offer_id, offer_id)
        if parent[offer_id] != offer_id:
            parent[offer_id] = find(parent[offer_id])
        return parent[offer_id]

    def union(a: int, b: int) -> None:
        root_a, root_b = find(a), find(b)
        if root_a != root_b:
            parent[root_b] = root_a

    offer_by_id: dict[int, Offer] = {}
    for offers in groups.values():
        for offer in offers:
            offer_by_id[offer.id] = offer
        if len(offers) < 2:
            continue
        anchor = offers[0].id
        for offer in offers[1:]:
            union(anchor, offer.id)

    merged: dict[int, list[Offer]] = defaultdict(list)
    seen: set[int] = set()
    for offer in offer_by_id.values():
        if offer.id in seen:
            continue
        root = find(offer.id)
        bucket = merged[root]
        bucket.append(offer)
        seen.add(offer.id)

    return [offers for offers in merged.values() if len(offers) > 1]


def analyze_offers() -> tuple[list[OfferReportRow], dict[str, Any], list[Offer]]:
    queryset = Offer.objects.select_related('restaurant').order_by('restaurant_id', 'id')
    considered = [offer for offer in queryset if should_consider_offer(offer)]

    fingerprint_groups: dict[tuple[int, str], list[Offer]] = defaultdict(list)
    lineage_groups: dict[tuple[Any, ...], list[Offer]] = defaultdict(list)
    for offer in considered:
        fingerprint_groups[(offer.restaurant_id, build_offer_fingerprint(offer))].append(offer)
        lineage_groups[lineage_group_key(offer)].append(offer)

    strict_duplicate_groups = {
        key: offers for key, offers in fingerprint_groups.items() if len(offers) > 1
    }
    lineage_duplicate_groups = {
        key: offers for key, offers in lineage_groups.items() if len(offers) > 1
    }

    merged_groups = _union_groups({
        **{f'fp:{key}': offers for key, offers in strict_duplicate_groups.items()},
        **{f'ln:{key}': offers for key, offers in lineage_duplicate_groups.items()},
    })

    rows: list[OfferReportRow] = []
    to_delete: list[Offer] = []
    manual_review: list[Offer] = []

    for offers in sorted(merged_groups, key=lambda bucket: (bucket[0].restaurant_id, bucket[0].id)):
        canonical = pick_canonical_offer(offers)
        fingerprint = build_offer_fingerprint(canonical)
        lineage = '|'.join(str(part) for part in lineage_group_key(canonical))

        for offer in offers:
            is_canonical = offer.id == canonical.id
            if is_canonical:
                rows.append(
                    OfferReportRow(
                        action='keep',
                        offer_id=offer.id,
                        code=offer.code,
                        title=offer.title,
                        restaurant_id=offer.restaurant_id,
                        restaurant_name=offer.restaurant.name,
                        fingerprint=build_offer_fingerprint(offer),
                        lineage_group=lineage,
                        canonical_offer_id=canonical.id,
                        canonical_code=canonical.code,
                        total_used_count=offer.total_used_count,
                        is_active=offer.is_active,
                        is_copy_variant=looks_like_internal_copy(offer),
                        reason='canonical record for merged duplicate group',
                    )
                )
                continue

            if offer.total_used_count > 0:
                manual_review.append(offer)
                rows.append(
                    OfferReportRow(
                        action='manual_review',
                        offer_id=offer.id,
                        code=offer.code,
                        title=offer.title,
                        restaurant_id=offer.restaurant_id,
                        restaurant_name=offer.restaurant.name,
                        fingerprint=build_offer_fingerprint(offer),
                        lineage_group=lineage,
                        canonical_offer_id=canonical.id,
                        canonical_code=canonical.code,
                        total_used_count=offer.total_used_count,
                        is_active=offer.is_active,
                        is_copy_variant=looks_like_internal_copy(offer),
                        reason='has redemption history (total_used_count > 0)',
                    )
                )
                continue

            if not offer.is_active and not looks_like_internal_copy(offer):
                manual_review.append(offer)
                rows.append(
                    OfferReportRow(
                        action='manual_review',
                        offer_id=offer.id,
                        code=offer.code,
                        title=offer.title,
                        restaurant_id=offer.restaurant_id,
                        restaurant_name=offer.restaurant.name,
                        fingerprint=build_offer_fingerprint(offer),
                        lineage_group=lineage,
                        canonical_offer_id=canonical.id,
                        canonical_code=canonical.code,
                        total_used_count=offer.total_used_count,
                        is_active=offer.is_active,
                        is_copy_variant=looks_like_internal_copy(offer),
                        reason='inactive non-copy duplicate — needs manual review',
                    )
                )
                continue

            to_delete.append(offer)
            rows.append(
                OfferReportRow(
                    action='delete',
                    offer_id=offer.id,
                    code=offer.code,
                    title=offer.title,
                    restaurant_id=offer.restaurant_id,
                    restaurant_name=offer.restaurant.name,
                    fingerprint=build_offer_fingerprint(offer),
                    lineage_group=lineage,
                    canonical_offer_id=canonical.id,
                    canonical_code=canonical.code,
                    total_used_count=offer.total_used_count,
                    is_active=offer.is_active,
                    is_copy_variant=looks_like_internal_copy(offer),
                    reason='duplicate of canonical offer',
                )
            )

    summary = {
        'generated_at': datetime.now(timezone.utc).isoformat(),
        'total_offers_scanned': queryset.count(),
        'offers_considered': len(considered),
        'strict_fingerprint_groups_with_duplicates': len(strict_duplicate_groups),
        'lineage_groups_with_duplicates': len(lineage_duplicate_groups),
        'merged_duplicate_groups': len(merged_groups),
        'duplicates_identified': sum(len(offers) - 1 for offers in merged_groups),
        'manual_review_count': len(manual_review),
        'delete_candidates': len(to_delete),
        'would_delete_count': len(to_delete),
    }
    return rows, summary, to_delete


def write_reports(rows: list[OfferReportRow], summary: dict[str, Any], report_dir: Path) -> tuple[Path, Path]:
    report_dir.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')
    json_path = report_dir / f'duplicate_offers_cleanup_{stamp}.json'
    csv_path = report_dir / f'duplicate_offers_cleanup_{stamp}.csv'

    payload = {
        'summary': summary,
        'rows': [asdict(row) for row in rows],
    }
    json_path.write_text(json.dumps(payload, indent=2), encoding='utf-8')

    fieldnames = list(asdict(rows[0]).keys()) if rows else []
    with csv_path.open('w', newline='', encoding='utf-8') as handle:
        writer = csv.DictWriter(handle, fieldnames=fieldnames)
        if rows:
            writer.writeheader()
            for row in rows:
                writer.writerow(asdict(row))

    return json_path, csv_path


def delete_offers(to_delete: list[Offer]) -> int:
    if not to_delete:
        return 0
    ids = [offer.id for offer in to_delete]
    with transaction.atomic():
        deleted_count, _details = Offer.objects.filter(id__in=ids).delete()
    return deleted_count


def main() -> int:
    parser = argparse.ArgumentParser(description='Cleanup duplicate restaurant offers')
    parser.add_argument(
        '--confirm',
        action='store_true',
        help='Actually delete duplicate offers (default: dry-run report only)',
    )
    parser.add_argument(
        '--report-dir',
        default='scripts/reports/duplicate_offers_cleanup',
        help='Directory for JSON/CSV reports',
    )
    args = parser.parse_args()

    rows, summary, to_delete = analyze_offers()
    report_dir = Path(args.report_dir)
    json_path, csv_path = write_reports(rows, summary, report_dir)

    dry_run = not args.confirm
    if dry_run:
        summary['mode'] = 'dry_run'
        summary['deleted_count'] = 0
    else:
        summary['mode'] = 'confirm'
        try:
            summary['deleted_count'] = delete_offers(to_delete)
        except Exception as exc:
            print(f'ERROR: delete batch failed and was rolled back: {exc}', file=sys.stderr)
            return 1

    json_path.write_text(
        json.dumps({'summary': summary, 'rows': [asdict(row) for row in rows]}, indent=2),
        encoding='utf-8',
    )

    print('=== Duplicate Offer Cleanup ===')
    print(f"mode: {'dry-run' if dry_run else 'confirm'}")
    print(f"total_offers_scanned: {summary['total_offers_scanned']}")
    print(f"offers_considered: {summary['offers_considered']}")
    print(f"strict_fingerprint_groups_with_duplicates: {summary['strict_fingerprint_groups_with_duplicates']}")
    print(f"lineage_groups_with_duplicates: {summary['lineage_groups_with_duplicates']}")
    print(f"merged_duplicate_groups: {summary['merged_duplicate_groups']}")
    print(f"duplicates_identified: {summary['duplicates_identified']}")
    print(f"manual_review_count: {summary['manual_review_count']}")
    if dry_run:
        print(f"would_delete_count: {summary['would_delete_count']}")
    else:
        print(f"deleted_count: {summary['deleted_count']}")
    print(f'json_report: {json_path.resolve()}')
    print(f'csv_report: {csv_path.resolve()}')

    delete_rows = [row for row in rows if row.action == 'delete']
    if delete_rows:
        print('\n--- Delete candidates ---')
        for row in delete_rows:
            print(
                f"  id={row.offer_id} code={row.code} title={row.title!r} "
                f"restaurant={row.restaurant_name} keep={row.canonical_code}"
            )

    manual_rows = [row for row in rows if row.action == 'manual_review']
    if manual_rows:
        print('\n--- Manual review ---')
        for row in manual_rows:
            print(
                f"  id={row.offer_id} code={row.code} uses={row.total_used_count} "
                f"reason={row.reason}"
            )

    if dry_run and delete_rows:
        print('\nRe-run with --confirm to delete the candidates above.')

    return 0


if __name__ == '__main__':
    raise SystemExit(main())
