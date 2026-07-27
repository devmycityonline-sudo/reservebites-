from django.db.models.signals import post_delete, post_save
from django.dispatch import receiver

from chatbot.models import ChatbotFAQ


@receiver(post_save, sender=ChatbotFAQ)
@receiver(post_delete, sender=ChatbotFAQ)
def refresh_faq_matcher(**kwargs):
    from chatbot.matching import refresh_matcher

    refresh_matcher()
