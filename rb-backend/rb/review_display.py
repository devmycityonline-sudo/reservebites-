"""Helpers for aggregating and serializing restaurant review stats."""

from django.db.models import Avg, Count, F, Q

from rb.order_models import RestaurantReview


def annotate_restaurant_review_stats(queryset):
    """Annotate Restaurant queryset with review_avg and review_count."""
    return queryset.annotate(
        review_avg=Avg('reviews__rating'),
        review_count=Count('reviews', distinct=True),
    )


def annotate_branch_review_stats(queryset):
    """Annotate Branch queryset with reviews scoped to that branch."""
    return queryset.annotate(
        review_avg=Avg('reviews__rating', filter=Q(reviews__branch_id=F('id'))),
        review_count=Count('reviews', filter=Q(reviews__branch_id=F('id')), distinct=True),
    )


def read_review_count(obj) -> int:
    if hasattr(obj, 'review_count'):
        return int(obj.review_count or 0)
    restaurant_id = getattr(obj, 'restaurant_id', None) or getattr(obj, 'id', None)
    branch_id = getattr(obj, 'branch_id', None) or (
        obj.id if obj.__class__.__name__ == 'Branch' else None
    )
    if restaurant_id is None:
        return 0
    qs = RestaurantReview.objects.filter(restaurant_id=restaurant_id)
    if branch_id is not None and obj.__class__.__name__ == 'Branch':
        qs = qs.filter(branch_id=branch_id)
    return qs.count()


def read_avg_rating(obj):
    count = read_review_count(obj)
    if count <= 0:
        return None
    if hasattr(obj, 'review_avg') and obj.review_avg is not None:
        return round(float(obj.review_avg), 1)
    restaurant_id = getattr(obj, 'restaurant_id', None) or getattr(obj, 'id', None)
    branch_id = None
    if obj.__class__.__name__ == 'Branch':
        branch_id = obj.id
        restaurant_id = obj.restaurant_id
    qs = RestaurantReview.objects.filter(restaurant_id=restaurant_id)
    if branch_id is not None:
        qs = qs.filter(branch_id=branch_id)
    avg = qs.aggregate(avg=Avg('rating'))['avg']
    return round(float(avg), 1) if avg is not None else None


def rating_summary_for_restaurant(restaurant_id, *, branch_id=None):
    qs = RestaurantReview.objects.filter(restaurant_id=restaurant_id)
    if branch_id is not None:
        qs = qs.filter(branch_id=branch_id)
    agg = qs.aggregate(avg=Avg('rating'), count=Count('id'))
    count = int(agg['count'] or 0)
    if count <= 0:
        return {'avg_rating': None, 'review_count': 0}
    return {
        'avg_rating': round(float(agg['avg']), 1),
        'review_count': count,
    }
