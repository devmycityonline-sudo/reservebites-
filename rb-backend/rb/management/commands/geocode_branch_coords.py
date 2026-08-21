"""Report branch coordinate coverage and optionally backfill via Ola Maps geocoding."""

from __future__ import annotations

from django.core.management.base import BaseCommand
from django.db.models import Q

from rb.branch_coords import (
    AddressQuality,
    assess_branch_address_quality,
    branch_has_usable_geocode_address,
    branch_has_valid_coords,
    build_branch_geocode_address,
    decimal_coords,
)
from rb.models import Branch, Restaurant
from rb.ola_geocode import (
    GeocodeConfidence,
    cap_geocode_confidence,
    geocode_address,
    rate_limit_pause,
)


def approved_active_branch_queryset():
    return Branch.objects.filter(
        is_active=True,
        is_warehouse=False,
        restaurant__is_active=True,
        restaurant__approval_status=Restaurant.ApprovalStatus.APPROVED,
    )


def missing_coords_queryset():
    return Branch.objects.filter(is_warehouse=False).filter(
        Q(latitude__isnull=True)
        | Q(longitude__isnull=True)
        | Q(latitude=0, longitude=0)
    )


class Command(BaseCommand):
    help = (
        'Report branch lat/lng coverage and optionally geocode branches missing coordinates '
        '(dry-run by default; pass --commit to write).'
    )

    def add_arguments(self, parser):
        parser.add_argument(
            '--report-only',
            action='store_true',
            help='Print coverage report and exit.',
        )
        parser.add_argument(
            '--dry-run',
            action='store_true',
            default=True,
            help='Preview geocoding results without writing (default).',
        )
        parser.add_argument(
            '--commit',
            action='store_true',
            help='Write high/medium-confidence geocoding results to the database.',
        )
        parser.add_argument(
            '--limit',
            type=int,
            default=0,
            help='Max branches to geocode (0 = all candidates).',
        )
        parser.add_argument(
            '--include-inactive',
            action='store_true',
            help='Include inactive / pending branches in the backfill candidate set.',
        )
        parser.add_argument(
            '--min-confidence',
            choices=[c.value for c in GeocodeConfidence if c != GeocodeConfidence.FAILED],
            default=GeocodeConfidence.MEDIUM.value,
            help='Minimum confidence required when writing (--commit).',
        )
        parser.add_argument(
            '--pause-seconds',
            type=float,
            default=0.35,
            help='Pause between geocoding API calls.',
        )
        parser.add_argument(
            '--skip-pincode-lookup',
            action='store_true',
            help='Do not call India Post pincode API during address-quality checks.',
        )

    def handle(self, *args, **options):
        self.print_coverage_report(
            verify_pincode_lookup=not options['skip_pincode_lookup'],
        )

        if options['report_only']:
            return

        dry_run = not options['commit']
        if dry_run:
            self.stdout.write(self.style.WARNING('DRY RUN — no database writes.'))
        else:
            self.stdout.write(self.style.WARNING('COMMIT MODE — coordinates will be saved.'))

        self.run_backfill(
            dry_run=dry_run,
            limit=options['limit'],
            include_inactive=options['include_inactive'],
            min_confidence=GeocodeConfidence(options['min_confidence']),
            pause_seconds=options['pause_seconds'],
            verify_pincode_lookup=not options['skip_pincode_lookup'],
        )

    def print_coverage_report(self, *, verify_pincode_lookup: bool = True):
        approved_qs = approved_active_branch_queryset()
        total = approved_qs.count()
        with_coords = sum(1 for b in approved_qs.iterator() if branch_has_valid_coords(b))
        missing = total - with_coords
        missing_branches = [b for b in approved_qs.iterator() if not branch_has_valid_coords(b)]
        with_addr = sum(1 for b in missing_branches if branch_has_usable_geocode_address(b))
        no_addr = len(missing_branches) - with_addr

        quality_counts = {
            AddressQuality.OK: 0,
            AddressQuality.PLACEHOLDER_SKIPPED: 0,
            AddressQuality.CITY_ONLY: 0,
        }
        for branch in missing_branches:
            assessment = assess_branch_address_quality(
                branch,
                verify_pincode_lookup=verify_pincode_lookup,
            )
            quality_counts[assessment.quality] += 1

        all_qs = Branch.objects.filter(is_warehouse=False)
        all_total = all_qs.count()
        all_with = sum(1 for b in all_qs.iterator() if branch_has_valid_coords(b))

        pct = (with_coords / total * 100) if total else 0.0
        missing_pct = (missing / total * 100) if total else 0.0

        self.stdout.write('')
        self.stdout.write('=== BRANCH LAT/LNG COVERAGE (approved + active, non-warehouse) ===')
        self.stdout.write(f'Total branches: {total}')
        self.stdout.write(f'With valid coordinates: {with_coords} ({pct:.1f}%)')
        self.stdout.write(f'Missing coordinates: {missing} ({missing_pct:.1f}%)')
        self.stdout.write(f'  - missing but have usable address: {with_addr}')
        self.stdout.write(f'  - missing with no usable address: {no_addr}')
        self.stdout.write('Address quality (missing coords only):')
        self.stdout.write(f'  - ok (street-level): {quality_counts[AddressQuality.OK]}')
        self.stdout.write(
            f'  - placeholder_skipped: {quality_counts[AddressQuality.PLACEHOLDER_SKIPPED]}'
        )
        self.stdout.write(f'  - city_only: {quality_counts[AddressQuality.CITY_ONLY]}')
        self.stdout.write('')
        self.stdout.write('=== ALL NON-WAREHOUSE BRANCHES ===')
        self.stdout.write(
            f'Total: {all_total}, with coords: {all_with}, missing: {all_total - all_with}'
        )
        self.stdout.write('')

    def run_backfill(
        self,
        *,
        dry_run: bool,
        limit: int,
        include_inactive: bool,
        min_confidence: GeocodeConfidence,
        pause_seconds: float,
        verify_pincode_lookup: bool,
    ):
        candidates = missing_coords_queryset()
        if not include_inactive:
            candidates = candidates.filter(
                is_active=True,
                restaurant__approval_status=Restaurant.ApprovalStatus.APPROVED,
            )

        candidates = candidates.order_by('id')
        if limit > 0:
            candidates = candidates[:limit]

        confidence_rank = {
            GeocodeConfidence.HIGH: 3,
            GeocodeConfidence.MEDIUM: 2,
            GeocodeConfidence.LOW: 1,
            GeocodeConfidence.FAILED: 0,
        }
        min_rank = confidence_rank[min_confidence]

        stats = {
            'candidates': 0,
            'skipped_has_coords': 0,
            'skipped_no_address': 0,
            'placeholder_skipped': 0,
            'city_only_capped': 0,
            'geocoded_ok': 0,
            'geocoded_failed': 0,
            'would_save_dry_run': 0,
            'saved_commit': 0,
            'excluded_low_confidence': 0,
        }
        placeholder_rows: list[str] = []
        result_rows: list[dict[str, str]] = []

        for branch in candidates.iterator():
            stats['candidates'] += 1
            if branch_has_valid_coords(branch):
                stats['skipped_has_coords'] += 1
                continue

            address = build_branch_geocode_address(branch)
            if not address:
                stats['skipped_no_address'] += 1
                self.stdout.write(
                    self.style.WARNING(
                        f'[{branch.id}] {branch.name!r} — skipped (no usable address)'
                    )
                )
                continue

            assessment = assess_branch_address_quality(
                branch,
                verify_pincode_lookup=verify_pincode_lookup,
            )
            branch_label = (branch.name or branch.branch_code)[:28]

            if assessment.quality is AddressQuality.PLACEHOLDER_SKIPPED:
                stats['placeholder_skipped'] += 1
                reason_text = ', '.join(assessment.reasons)
                placeholder_rows.append(
                    f'  [{branch.id}] {branch.name!r} — {address} ({reason_text})'
                )
                result_rows.append({
                    'id': str(branch.id),
                    'address_quality': assessment.quality.value,
                    'branch': branch_label,
                    'address': address[:60],
                    'coords': '—',
                    'api_confidence': '—',
                    'action': assessment.label,
                })
                continue

            result = geocode_address(
                address,
                expected_city=branch.city,
                expected_state=branch.state,
                expected_pincode=branch.pincode,
            )

            if assessment.quality is AddressQuality.CITY_ONLY:
                result = cap_geocode_confidence(result, GeocodeConfidence.LOW)
                stats['city_only_capped'] += 1
            else:
                stats['geocoded_ok'] += 1

            if result.confidence is GeocodeConfidence.FAILED:
                stats['geocoded_failed'] += 1

            rank = confidence_rank[result.confidence]
            coord_label = (
                f'{result.lat:.6f}, {result.lng:.6f}'
                if result.lat is not None and result.lng is not None
                else '—'
            )

            if assessment.quality is AddressQuality.CITY_ONLY:
                action = 'city-level only — excluded from commit'
            elif result.confidence is GeocodeConfidence.FAILED:
                action = 'geocode failed'
            elif rank < min_rank:
                action = 'low confidence — excluded from commit'
                stats['excluded_low_confidence'] += 1
            elif dry_run:
                action = 'would save'
                stats['would_save_dry_run'] += 1
            else:
                lat, lng = decimal_coords(result.lat, result.lng)
                branch.latitude = lat
                branch.longitude = lng
                branch.save(update_fields=['latitude', 'longitude'])
                action = 'saved'
                stats['saved_commit'] += 1

            result_rows.append({
                'id': str(branch.id),
                'address_quality': assessment.quality.value,
                'branch': branch_label,
                'address': address[:60],
                'coords': coord_label,
                'api_confidence': result.confidence.value,
                'action': action,
            })

            rate_limit_pause(pause_seconds)

        self.stdout.write('')
        self.stdout.write(
            f'{"ID":>4}  {"address_quality":<20}  {"branch":<28}  '
            f'{"coords":<22}  {"api_conf":<8}  action'
        )
        self.stdout.write('-' * 110)
        for row in result_rows:
            self.stdout.write(
                f'{row["id"]:>4}  {row["address_quality"]:<20}  {row["branch"]:<28}  '
                f'{row["coords"]:<22}  {row["api_confidence"]:<8}  {row["action"]}'
            )
            if len(row['address']) >= 60:
                self.stdout.write(f'      address: {row["address"]}…')
            else:
                self.stdout.write(f'      address: {row["address"]}')

        if placeholder_rows:
            self.stdout.write('')
            self.stdout.write('=== SKIPPED — needs real address (no geocoding API call) ===')
            for line in placeholder_rows:
                self.stdout.write(line)

        self.stdout.write('')
        self.stdout.write('=== BACKFILL SUMMARY ===')
        for key, value in stats.items():
            self.stdout.write(f'{key}: {value}')
