from rb.models import Branch
from rb.order_models import DriveThroughSettings, TakeawaySettings


def sync_branch_service_flags(restaurant) -> None:
    """Mirror restaurant.service_types onto branch toggles used in customer listings."""
    types_set = set(restaurant.service_types or [])
    branches = Branch.objects.filter(restaurant=restaurant)

    takeaway_enabled = 'takeaway' in types_set
    branches.update(accepts_takeaway=takeaway_enabled)
    for branch in branches:
        takeaway_settings, _created = TakeawaySettings.objects.get_or_create(
            branch=branch,
            defaults={'is_enabled': takeaway_enabled},
        )
        if takeaway_settings.is_enabled != takeaway_enabled:
            takeaway_settings.is_enabled = takeaway_enabled
            takeaway_settings.save(update_fields=['is_enabled', 'updated_at'])

    drive_through_enabled = 'drive_through' in types_set
    for branch in branches:
        drive_settings, _created = DriveThroughSettings.objects.get_or_create(
            branch=branch,
            defaults={'is_enabled': drive_through_enabled},
        )
        if drive_settings.is_enabled != drive_through_enabled:
            drive_settings.is_enabled = drive_through_enabled
            drive_settings.save(update_fields=['is_enabled', 'updated_at'])
