import uuid
from datetime import timedelta

from django.utils import timezone

APPLICATION_VIEW_TOKEN_TTL = timedelta(minutes=15)


def issue_application_view_token(restaurant):
    """Rotate view token, set 15-minute TTL, and clear single-use flag."""
    restaurant.application_view_token = uuid.uuid4()
    restaurant.application_view_token_expires_at = timezone.now() + APPLICATION_VIEW_TOKEN_TTL
    restaurant.application_view_token_used_at = None
    restaurant.save(
        update_fields=[
            'application_view_token',
            'application_view_token_expires_at',
            'application_view_token_used_at',
        ],
    )
    return restaurant.application_view_token


def application_view_token_is_valid(restaurant) -> bool:
    if restaurant.application_view_token_used_at is not None:
        return False
    expires_at = restaurant.application_view_token_expires_at
    if expires_at is not None and expires_at < timezone.now():
        return False
    return True


def mark_application_view_token_used(restaurant):
    restaurant.application_view_token_used_at = timezone.now()
    restaurant.save(update_fields=['application_view_token_used_at'])
