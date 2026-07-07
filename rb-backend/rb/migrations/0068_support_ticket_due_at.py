from datetime import timedelta

from django.db import migrations, models
from django.utils import timezone


def backfill_ticket_due_at(apps, schema_editor):
    SupportTicket = apps.get_model('rb', 'SupportTicket')
    hours = {'high': 4, 'medium': 24, 'low': 72}
    for ticket in SupportTicket.objects.filter(due_at__isnull=True):
        ticket.due_at = ticket.created_at + timedelta(hours=hours.get(ticket.priority, 24))
        ticket.save(update_fields=['due_at'])


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0067_platform_coupon'),
    ]

    operations = [
        migrations.AddField(
            model_name='supportticket',
            name='due_at',
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.RunPython(backfill_ticket_due_at, migrations.RunPython.noop),
    ]
