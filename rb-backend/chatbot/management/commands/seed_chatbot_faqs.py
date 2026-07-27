from collections import Counter

from django.core.management.base import BaseCommand

from chatbot.faq_seed_data import FAQ_SEED
from chatbot.models import ChatbotFAQ

# Areas that may need manual review after seed (product copy / edge cases).
UNCERTAIN_FEATURES = [
    'Exact trial length and plan prices (configured in admin / Razorpay)',
    'Kiosk claim / pairing UX variants across builds',
    'POS X-report availability vs Z-report only',
    'Split-bill and order-amendment permission matrix',
    'Delivery agent auto-assign vs manual dispatch rules',
    'Walk-in GPS accuracy thresholds on low-end devices',
    'SaaS GST line items on Razorpay invoices by region',
]


class Command(BaseCommand):
    help = 'Upsert chatbot FAQ seed data from chatbot.faq_seed_data.FAQ_SEED'

    def handle(self, *args, **options):
        created = 0
        updated = 0

        for row in FAQ_SEED:
            question = (row.get('question') or '').strip()
            if not question:
                continue

            defaults = {
                'answer': row.get('answer') or '',
                'category': row.get('category') or ChatbotFAQ.Category.GENERAL,
                'keywords': row.get('keywords') or '',
                'source': ChatbotFAQ.Source.SEED,
                'is_active': True,
            }

            obj, was_created = ChatbotFAQ.objects.update_or_create(
                question=question,
                defaults=defaults,
            )
            if was_created:
                created += 1
            else:
                updated += 1

        total = ChatbotFAQ.objects.count()
        by_category = Counter(
            ChatbotFAQ.objects.values_list('category', flat=True)
        )

        self.stdout.write(self.style.SUCCESS('Chatbot FAQ seed complete.'))
        self.stdout.write(f'  Seed rows processed: {len(FAQ_SEED)}')
        self.stdout.write(f'  Created: {created}')
        self.stdout.write(f'  Updated: {updated}')
        self.stdout.write(f'  Total FAQs in DB: {total}')
        self.stdout.write('  Count per category:')
        for category, count in sorted(by_category.items()):
            self.stdout.write(f'    {category}: {count}')

        self.stdout.write('')
        self.stdout.write('UNCERTAIN_FEATURES (manual review):')
        for item in UNCERTAIN_FEATURES:
            self.stdout.write(f'  - {item}')
