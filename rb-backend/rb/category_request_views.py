from django.shortcuts import get_object_or_404
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from menu.permissions import staff_has_menu_branch_access
from rb.category_request_serializers import (
    CategoryRequestAdminSerializer,
    CategoryRequestApproveSerializer,
    CategoryRequestCreateSerializer,
    CategoryRequestOwnerSerializer,
    CategoryRequestRejectSerializer,
)
from rb.category_request_services import (
    approve_category_request,
    notify_super_admins_of_category_request,
    reject_category_request,
)
from rb.models import CategoryRequest
from rb.permissions import IsSuperAdmin
from rb.utils import error_response, validation_error_response


def _parse_branch_id(request):
    branch_id = request.query_params.get('branch_id')
    if branch_id is None and hasattr(request, 'data'):
        branch_id = request.data.get('branch_id')
    if branch_id in (None, ''):
        return None, error_response('branch_id is required.', status=400)
    try:
        return int(branch_id), None
    except (TypeError, ValueError):
        return None, error_response('branch_id must be an integer.', status=400)


class OwnerCategoryRequestListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        branch_id, error = _parse_branch_id(request)
        if error is not None:
            return error
        if not staff_has_menu_branch_access(request.user, branch_id):
            return error_response('You do not have access to this branch.', status=403)

        queryset = (
            CategoryRequest.objects.filter(branch_id=branch_id)
            .select_related('requested_by', 'resulting_food_category')
            .order_by('-created_at')
        )
        serializer = CategoryRequestOwnerSerializer(queryset, many=True)
        return Response(serializer.data)

    def post(self, request):
        serializer = CategoryRequestCreateSerializer(data=request.data, context={'request': request})
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        category_request = serializer.save()
        notify_super_admins_of_category_request(category_request)
        return Response(
            CategoryRequestOwnerSerializer(category_request).data,
            status=201,
        )


class AdminCategoryRequestListView(APIView):
    permission_classes = [IsSuperAdmin]

    def get(self, request):
        status_filter = (request.query_params.get('status') or '').strip().lower()
        queryset = CategoryRequest.objects.select_related(
            'restaurant',
            'branch',
            'requested_by',
            'reviewed_by',
            'resulting_food_category',
        ).order_by('-created_at')
        if status_filter:
            valid_statuses = {choice.value for choice in CategoryRequest.Status}
            if status_filter not in valid_statuses:
                return error_response(
                    f'Invalid status. Expected one of: {", ".join(sorted(valid_statuses))}.',
                    status=400,
                )
            queryset = queryset.filter(status=status_filter)
        serializer = CategoryRequestAdminSerializer(queryset, many=True)
        return Response(serializer.data)


class AdminCategoryRequestApproveView(APIView):
    permission_classes = [IsSuperAdmin]

    def post(self, request, pk):
        category_request = get_object_or_404(
            CategoryRequest.objects.select_related('branch', 'restaurant', 'requested_by'),
            pk=pk,
        )
        serializer = CategoryRequestApproveSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        try:
            approve_category_request(
                category_request,
                reviewed_by=request.user,
                tax_category=serializer.validated_data.get('tax_category'),
            )
        except ValueError as exc:
            return error_response(str(exc), status=400)

        category_request.refresh_from_db()
        return Response(CategoryRequestAdminSerializer(category_request).data)


class AdminCategoryRequestRejectView(APIView):
    permission_classes = [IsSuperAdmin]

    def post(self, request, pk):
        category_request = get_object_or_404(
            CategoryRequest.objects.select_related('branch', 'restaurant', 'requested_by'),
            pk=pk,
        )
        serializer = CategoryRequestRejectSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        try:
            reject_category_request(
                category_request,
                reviewed_by=request.user,
                admin_note=serializer.validated_data['admin_note'],
            )
        except ValueError as exc:
            return error_response(str(exc), status=400)

        category_request.refresh_from_db()
        return Response(CategoryRequestAdminSerializer(category_request).data)
