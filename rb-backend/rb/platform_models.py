from django.conf import settings
from django.db import models
from django.utils import timezone


class PlatformSettings(models.Model):
    """Singleton platform configuration (pk=1)."""

    commission_delivery = models.DecimalField(max_digits=5, decimal_places=2, default=14)
    commission_dine_in = models.DecimalField(max_digits=5, decimal_places=2, default=9)
    commission_takeaway = models.DecimalField(max_digits=5, decimal_places=2, default=11)
    commission_drive_through = models.DecimalField(max_digits=5, decimal_places=2, default=10)
    default_delivery_fee = models.DecimalField(max_digits=8, decimal_places=2, default=39)
    min_order_amount = models.DecimalField(max_digits=8, decimal_places=2, default=149)
    gst_percent = models.DecimalField(max_digits=5, decimal_places=2, default=5)
    feature_flag_drive_through = models.BooleanField(default=True)
    feature_flag_dine_in = models.BooleanField(default=True)
    feature_flag_takeaway = models.BooleanField(default=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'platform_settings'

    @classmethod
    def get_solo(cls):
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj


class PlatformBanner(models.Model):
    title = models.CharField(max_length=200)
    image = models.ImageField(upload_to='platform/banners/')
    link_url = models.URLField(blank=True, default='')
    is_active = models.BooleanField(default=True)
    position = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'platform_banners'
        ordering = ['position', '-created_at']


class PlatformOffer(models.Model):
    class ApplicableTo(models.TextChoices):
        ALL = 'all', 'All'
        DELIVERY = 'delivery', 'Delivery'
        TAKEAWAY = 'takeaway', 'Takeaway'
        DINE_IN = 'dine_in', 'Dine-in'

    title = models.CharField(max_length=200)
    description = models.TextField(blank=True, default='')
    discount_percent = models.DecimalField(max_digits=5, decimal_places=2)
    min_order = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    valid_until = models.DateTimeField(null=True, blank=True)
    is_active = models.BooleanField(default=True)
    applicable_to = models.CharField(
        max_length=20,
        choices=ApplicableTo.choices,
        default=ApplicableTo.ALL,
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'platform_offers'
        ordering = ['-created_at']


class SupportTicket(models.Model):
    class Status(models.TextChoices):
        OPEN = 'open', 'Open'
        IN_PROGRESS = 'in_progress', 'In Progress'
        RESOLVED = 'resolved', 'Resolved'
        CLOSED = 'closed', 'Closed'

    class Priority(models.TextChoices):
        LOW = 'low', 'Low'
        MEDIUM = 'medium', 'Medium'
        HIGH = 'high', 'High'

    ticket_number = models.CharField(max_length=20, unique=True, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='support_tickets',
    )
    subject = models.CharField(max_length=255)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.OPEN)
    priority = models.CharField(max_length=10, choices=Priority.choices, default=Priority.MEDIUM)
    assigned_to = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='assigned_tickets',
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'support_tickets'
        ordering = ['-created_at']

    def save(self, *args, **kwargs):
        if not self.ticket_number:
            prefix = timezone.localdate().strftime('%y%m')
            last = (
                SupportTicket.objects.filter(ticket_number__startswith=f'TK-{prefix}')
                .order_by('-ticket_number')
                .values_list('ticket_number', flat=True)
                .first()
            )
            seq = int(last.split('-')[-1]) + 1 if last else 1
            self.ticket_number = f'TK-{prefix}-{seq:04d}'
        super().save(*args, **kwargs)


class TicketMessage(models.Model):
    ticket = models.ForeignKey(SupportTicket, on_delete=models.CASCADE, related_name='messages')
    sender = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='ticket_messages',
    )
    message = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'ticket_messages'
        ordering = ['created_at']
