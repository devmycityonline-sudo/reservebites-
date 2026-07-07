from django_ratelimit.core import is_ratelimited
from rest_framework import status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from rb.admin_permissions import HasAdminPermission
from rb.marketing_experiment_serializers import MarketingExperimentSerializer
from rb.marketing_experiment_services import (
    assign_variant_for_session,
    end_experiment,
    get_running_experiment,
    normalize_session_id,
    record_variant_event,
    start_experiment,
    validate_experiment_can_run,
)
from rb.platform_models import MarketingExperiment, MarketingVariant
from rb.platform_serializers import absolute_media_url


def _session_id_from_request(request):
    header_value = request.headers.get('X-RB-Marketing-Session')
    query_value = request.query_params.get('session_id')
    return normalize_session_id(header_value or query_value)


class PublicMarketingExperimentAssignmentView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        session_id = _session_id_from_request(request)
        if not session_id:
            return Response(
                {'detail': 'A valid session_id is required.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        experiment = get_running_experiment()
        if experiment is None:
            return Response({'experiment': None, 'variant': None})

        variant = assign_variant_for_session(experiment, session_id)
        if variant is None:
            return Response({'experiment': None, 'variant': None})

        return Response(
            {
                'experiment': {
                    'id': experiment.id,
                    'name': experiment.name,
                },
                'variant': {
                    'id': variant.id,
                    'label': variant.label,
                    'title': variant.title,
                    'image': absolute_media_url(request, variant.image),
                    'link_url': variant.link_url or '',
                },
            }
        )


class PublicMarketingBannerEventView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        if is_ratelimited(
            request,
            group='marketing_banner_event',
            key='ip',
            rate='120/h',
            method='POST',
            increment=True,
        ):
            return Response(
                {'detail': 'Too many events. Please try again later.'},
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )

        session_id = normalize_session_id(request.data.get('session_id'))
        if not session_id:
            return Response({'detail': 'Invalid session_id.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            experiment_id = int(request.data.get('experiment_id'))
            variant_id = int(request.data.get('variant_id'))
        except (TypeError, ValueError):
            return Response({'detail': 'Invalid experiment or variant id.'}, status=status.HTTP_400_BAD_REQUEST)

        event_type = (request.data.get('event_type') or '').strip().lower()
        if not record_variant_event(
            experiment_id=experiment_id,
            variant_id=variant_id,
            event_type=event_type,
        ):
            return Response({'detail': 'Event rejected.'}, status=status.HTTP_400_BAD_REQUEST)

        return Response({'success': True})


class AdminMarketingExperimentListCreateView(APIView):
    permission_classes = [HasAdminPermission('marketing.manage')]
    parser_classes = [MultiPartParser, FormParser]

    def get(self, request):
        experiments = MarketingExperiment.objects.prefetch_related('variants').order_by('-created_at')
        serializer = MarketingExperimentSerializer(experiments, many=True, context={'request': request})
        return Response({'results': serializer.data})

    def post(self, request):
        name = (request.data.get('name') or '').strip()
        if not name:
            return Response({'detail': 'Name is required.'}, status=status.HTTP_400_BAD_REQUEST)

        experiment = MarketingExperiment.objects.create(
            name=name,
            start_at=request.data.get('start_at') or None,
            end_at=request.data.get('end_at') or None,
        )

        created_variants = 0
        for suffix, label in (('a', 'A'), ('b', 'B')):
            title = (request.data.get(f'variant_{suffix}_title') or '').strip()
            image = request.FILES.get(f'variant_{suffix}_image')
            if not title and not image:
                continue
            if not title or not image:
                experiment.delete()
                return Response(
                    {'detail': f'Variant {label} requires both title and image.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            try:
                weight = int(request.data.get(f'variant_{suffix}_traffic_weight', 50))
            except (TypeError, ValueError):
                weight = 50
            MarketingVariant.objects.create(
                experiment=experiment,
                label=label,
                title=title,
                image=image,
                link_url=(request.data.get(f'variant_{suffix}_link_url') or '').strip(),
                traffic_weight=max(0, weight),
            )
            created_variants += 1

        if created_variants < 2:
            experiment.delete()
            return Response(
                {'detail': 'Two variants (A and B) are required.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        should_start = str(request.data.get('start', '')).lower() in {'1', 'true', 'yes'}
        if should_start:
            error = validate_experiment_can_run(experiment)
            if error:
                experiment.delete()
                return Response({'detail': error}, status=status.HTTP_400_BAD_REQUEST)
            start_experiment(experiment)

        experiment.refresh_from_db()
        serializer = MarketingExperimentSerializer(experiment, context={'request': request})
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class AdminMarketingExperimentDetailView(APIView):
    permission_classes = [HasAdminPermission('marketing.manage')]

    def get(self, request, pk):
        experiment = MarketingExperiment.objects.filter(pk=pk).prefetch_related('variants').first()
        if experiment is None:
            return Response({'detail': 'Not found.'}, status=status.HTTP_404_NOT_FOUND)
        serializer = MarketingExperimentSerializer(experiment, context={'request': request})
        return Response(serializer.data)

    def patch(self, request, pk):
        experiment = MarketingExperiment.objects.filter(pk=pk).first()
        if experiment is None:
            return Response({'detail': 'Not found.'}, status=status.HTTP_404_NOT_FOUND)

        action = (request.data.get('action') or '').strip().lower()
        if action == 'start':
            error = validate_experiment_can_run(experiment)
            if error:
                return Response({'detail': error}, status=status.HTTP_400_BAD_REQUEST)
            start_experiment(experiment)
        elif action == 'end':
            end_experiment(experiment)
        else:
            if 'name' in request.data:
                name = (request.data.get('name') or '').strip()
                if not name:
                    return Response({'detail': 'Name cannot be empty.'}, status=status.HTTP_400_BAD_REQUEST)
                experiment.name = name
            if 'start_at' in request.data:
                experiment.start_at = request.data.get('start_at') or None
            if 'end_at' in request.data:
                experiment.end_at = request.data.get('end_at') or None
            experiment.save()

        experiment.refresh_from_db()
        serializer = MarketingExperimentSerializer(experiment, context={'request': request})
        return Response(serializer.data)
