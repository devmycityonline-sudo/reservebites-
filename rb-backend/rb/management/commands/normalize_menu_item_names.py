"""Normalize common misspelled menu item names and matching order-line snapshots."""

from django.core.management.base import BaseCommand

from menu.models import MenuItem
from rb.order_models import OrderItem

# Common typos seen on live boards → canonical display name
NAME_FIXES = {
    'margrita': 'Margherita Pizza',
    'marghrita': 'Margherita Pizza',
    'margarita': 'Margherita Pizza',
}


class Command(BaseCommand):
    help = 'Fix misspelled Margherita-style menu item names and sync open order line snapshots.'

    def add_arguments(self, parser):
        parser.add_argument(
            '--dry-run',
            action='store_true',
            help='Report matches without writing.',
        )

    def handle(self, *args, **options):
        dry_run = options['dry_run']
        menu_matched = 0
        lines_matched = 0
        sync_matched = 0

        for typo, canonical in NAME_FIXES.items():
            menu_qs = MenuItem.objects.filter(name__iexact=typo).exclude(name=canonical)
            line_qs = OrderItem.objects.filter(menu_item_name__iexact=typo).exclude(
                menu_item_name=canonical
            )
            m_count = menu_qs.count()
            l_count = line_qs.count()
            menu_matched += m_count
            lines_matched += l_count
            if m_count or l_count:
                self.stdout.write(f"'{typo}' -> '{canonical}': menu={m_count}, lines={l_count}")
            if not dry_run:
                menu_qs.update(name=canonical)
                line_qs.update(menu_item_name=canonical)

        linked = OrderItem.objects.filter(menu_item__isnull=False).select_related('menu_item')
        for item in linked.iterator(chunk_size=200):
            live_name = (item.menu_item.name or '').strip()
            snap = (item.menu_item_name or '').strip()
            if not live_name or snap == live_name:
                continue
            if snap.lower() not in NAME_FIXES:
                continue
            sync_matched += 1
            if not dry_run:
                OrderItem.objects.filter(pk=item.pk).update(menu_item_name=live_name)

        verb = 'Would update' if dry_run else 'Updated'
        style = self.style.WARNING if dry_run else self.style.SUCCESS
        self.stdout.write(
            style(
                f'{verb} menu items={menu_matched}, order lines={lines_matched}, '
                f'synced from FK={sync_matched}.'
            )
        )
