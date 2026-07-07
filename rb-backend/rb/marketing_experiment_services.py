import hashlib
import re

from django.db import transaction
from django.db.models import F, Q
from django.utils import timezone

from rb.platform_models import MarketingExperiment, MarketingVariant

SESSION_ID_PATTERN = re.compile(r'^[a-zA-Z0-9_-]{8,64}$')


def normalize_session_id(value: str | None) -> str | None:
    cleaned = (value or '').strip()
    if not cleaned or not SESSION_ID_PATTERN.match(cleaned):
        return None
    return cleaned


def get_running_experiment():
    now = timezone.now()
    return (
        MarketingExperiment.objects.filter(status=MarketingExperiment.Status.RUNNING)
        .filter(Q(start_at__isnull=True) | Q(start_at__lte=now))
        .filter(Q(end_at__isnull=True) | Q(end_at__gte=now))
        .prefetch_related('variants')
        .order_by('-created_at')
        .first()
    )


def assign_variant_for_session(experiment: MarketingExperiment, session_id: str) -> MarketingVariant | None:
    variants = list(experiment.variants.order_by('id'))
    if not variants:
        return None

    total_weight = sum(max(0, variant.traffic_weight) for variant in variants)
    if total_weight <= 0:
        return variants[0]

    digest = hashlib.sha256(f'{experiment.id}:{session_id}'.encode('utf-8')).hexdigest()
    bucket = int(digest[:8], 16) % 100

    cumulative = 0.0
    for variant in variants:
        share = (max(0, variant.traffic_weight) / total_weight) * 100
        cumulative += share
        if bucket < cumulative:
            return variant
    return variants[-1]


def validate_experiment_can_run(experiment: MarketingExperiment) -> str | None:
    variants = list(experiment.variants.order_by('id'))
    if len(variants) < 2:
        return 'An experiment needs at least two variants before it can run.'
    if any(not variant.image for variant in variants):
        return 'Each variant must have an image before the experiment can run.'
    if sum(max(0, variant.traffic_weight) for variant in variants) <= 0:
        return 'Variant traffic weights must total more than zero.'
    if experiment.end_at and experiment.start_at and experiment.end_at < experiment.start_at:
        return 'End time must be after start time.'
    return None


def start_experiment(experiment: MarketingExperiment) -> MarketingExperiment:
    error = validate_experiment_can_run(experiment)
    if error:
        raise ValueError(error)

    with transaction.atomic():
        MarketingExperiment.objects.filter(status=MarketingExperiment.Status.RUNNING).exclude(
            pk=experiment.pk
        ).update(status=MarketingExperiment.Status.ENDED)
        experiment.status = MarketingExperiment.Status.RUNNING
        experiment.save(update_fields=['status', 'updated_at'])
    return experiment


def end_experiment(experiment: MarketingExperiment) -> MarketingExperiment:
    experiment.status = MarketingExperiment.Status.ENDED
    experiment.save(update_fields=['status', 'updated_at'])
    return experiment


def record_variant_event(
    *,
    experiment_id: int,
    variant_id: int,
    event_type: str,
) -> bool:
    if event_type not in {'impression', 'click'}:
        return False

    experiment = MarketingExperiment.objects.filter(pk=experiment_id).first()
    if experiment is None or experiment.status != MarketingExperiment.Status.RUNNING:
        return False

    variant = MarketingVariant.objects.filter(pk=variant_id, experiment_id=experiment_id).first()
    if variant is None:
        return False

    field_name = 'impression_count' if event_type == 'impression' else 'click_count'
    MarketingVariant.objects.filter(pk=variant.pk).update(**{field_name: F(field_name) + 1})
    return True


def variant_ctr(variant: MarketingVariant) -> float:
    if variant.impression_count <= 0:
        return 0.0
    return round((variant.click_count / variant.impression_count) * 100, 2)
