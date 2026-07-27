import uuid

from django.conf import settings
from django.db import models
from django.utils import timezone


class ChatbotFAQ(models.Model):
    class Category(models.TextChoices):
        REGISTRATION = 'registration', 'Registration'
        PRICING = 'pricing', 'Pricing'
        POS = 'pos', 'POS'
        KDS = 'kds', 'KDS'
        INVENTORY = 'inventory', 'Inventory'
        DEVICE_PROVISIONING = 'device_provisioning', 'Device provisioning'
        BILLING = 'billing', 'Billing'
        RESERVATION = 'reservation', 'Reservation'
        DELIVERY = 'delivery', 'Delivery'
        GENERAL = 'general', 'General'

    class Source(models.TextChoices):
        SEED = 'seed', 'Seed'
        ADMIN_RESOLVED = 'admin_resolved', 'Admin resolved'

    question = models.TextField()
    answer = models.TextField()
    category = models.CharField(max_length=40, choices=Category.choices, db_index=True)
    keywords = models.TextField(blank=True, default='')
    is_active = models.BooleanField(default=True, db_index=True)
    source = models.CharField(
        max_length=20,
        choices=Source.choices,
        default=Source.SEED,
    )
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['category', 'id']
        indexes = [
            models.Index(fields=['category', 'is_active']),
        ]

    def __str__(self):
        return f'[{self.category}] {self.question[:80]}'

    def corpus_text(self) -> str:
        parts = [self.question or '']
        if self.keywords:
            parts.append(self.keywords.replace(',', ' '))
        return ' '.join(parts).strip()


class ChatSession(models.Model):
    class Status(models.TextChoices):
        BOT_HANDLED = 'bot_handled', 'Bot handled'
        ESCALATED = 'escalated', 'Escalated'
        RESOLVED = 'resolved', 'Resolved'
        CLOSED = 'closed', 'Closed'

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='chatbot_sessions',
    )
    branch = models.ForeignKey(
        'rb.Branch',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='chatbot_sessions',
    )
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.BOT_HANDLED,
        db_index=True,
    )
    started_at = models.DateTimeField(auto_now_add=True)
    last_activity_at = models.DateTimeField(default=timezone.now, db_index=True)

    class Meta:
        ordering = ['-last_activity_at']
        indexes = [
            models.Index(fields=['owner', 'status']),
            models.Index(fields=['status', 'last_activity_at']),
        ]

    def __str__(self):
        return f'Session {self.id} ({self.status})'


class ChatMessage(models.Model):
    class Sender(models.TextChoices):
        OWNER = 'owner', 'Owner'
        BOT = 'bot', 'Bot'
        ADMIN = 'admin', 'Admin'

    session = models.ForeignKey(
        ChatSession,
        on_delete=models.CASCADE,
        related_name='messages',
    )
    sender = models.CharField(max_length=10, choices=Sender.choices)
    message = models.TextField()
    matched_faq = models.ForeignKey(
        ChatbotFAQ,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='matched_messages',
    )
    confidence_score = models.FloatField(null=True, blank=True)
    used_context = models.BooleanField(
        default=False,
        help_text='True when matcher query was built with prior FAQ context (follow-up).',
    )
    reply_tier = models.CharField(
        max_length=20,
        blank=True,
        default='',
        db_index=True,
        help_text='greeting | answered | escalated | off_topic (bot messages only).',
    )
    star_rating = models.PositiveSmallIntegerField(
        null=True,
        blank=True,
        help_text='Owner 1–5 star rating for an answered bot reply.',
    )
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ['created_at']
        indexes = [
            models.Index(fields=['session', 'created_at']),
            models.Index(fields=['star_rating', 'created_at']),
        ]

    def __str__(self):
        return f'{self.sender}: {self.message[:60]}'


class SupportTicket(models.Model):
    class Status(models.TextChoices):
        OPEN = 'open', 'Open'
        IN_PROGRESS = 'in_progress', 'In progress'
        RESOLVED = 'resolved', 'Resolved'
        CLOSED = 'closed', 'Closed'

    class Priority(models.TextChoices):
        LOW = 'low', 'Low'
        MEDIUM = 'medium', 'Medium'
        HIGH = 'high', 'High'

    session = models.ForeignKey(
        ChatSession,
        on_delete=models.CASCADE,
        related_name='tickets',
    )
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='chatbot_support_tickets',
    )
    branch = models.ForeignKey(
        'rb.Branch',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='chatbot_support_tickets',
    )
    subject = models.CharField(max_length=255)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.OPEN,
        db_index=True,
    )
    assigned_admin = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='assigned_chatbot_tickets',
    )
    priority = models.CharField(
        max_length=10,
        choices=Priority.choices,
        default=Priority.MEDIUM,
        db_index=True,
    )
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    resolved_at = models.DateTimeField(null=True, blank=True)
    resolution_notes = models.TextField(blank=True, default='')

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['status', 'priority']),
            models.Index(fields=['owner', 'status']),
        ]

    def __str__(self):
        return f'Ticket #{self.id}: {self.subject[:60]}'
