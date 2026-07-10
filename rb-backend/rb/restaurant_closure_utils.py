from django.utils import timezone


def clear_expired_temporary_closure(restaurant) -> bool:
    """Clear closure when reopen time has passed. Returns True if still closed."""
    if not restaurant.is_temporarily_closed:
        return False

    until = restaurant.temporarily_closed_until
    if until and timezone.now() >= until:
        restaurant.is_temporarily_closed = False
        restaurant.temporarily_closed_until = None
        restaurant.save(update_fields=['is_temporarily_closed', 'temporarily_closed_until'])
        return False

    return True


def is_restaurant_temporarily_closed(restaurant) -> bool:
    if not restaurant:
        return False
    return clear_expired_temporary_closure(restaurant)
