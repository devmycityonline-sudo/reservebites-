from menu.banned_words import contains_banned_word
from menu.models import MenuCategory


def validate_owner_category_name(name, branch, instance=None):
    """
    Ensure category names are unique per branch and do not duplicate platform categories.
    Returns an error message string, or None if valid.
    """
    from rb.models import FoodCategory

    cleaned = (name or '').strip()
    if not cleaned:
        return 'Category name is required.'

    if contains_banned_word(cleaned):
        return 'Category name contains inappropriate content.'

    if FoodCategory.objects.filter(name__iexact=cleaned).exists():
        return (
            f'"{cleaned}" is already a platform category. '
            'Enable it from Platform Categories instead of creating a duplicate.'
        )

    branch_qs = MenuCategory.objects.filter(branch=branch, name__iexact=cleaned)
    if instance:
        branch_qs = branch_qs.exclude(pk=instance.pk)
    if branch_qs.exists():
        return 'A category with this name already exists on this branch.'

    restaurant_qs = MenuCategory.objects.filter(
        branch__restaurant_id=branch.restaurant_id,
        name__iexact=cleaned,
    )
    if instance:
        restaurant_qs = restaurant_qs.exclude(pk=instance.pk)
    if restaurant_qs.exists():
        return 'A category with this name already exists for this restaurant.'

    return None
