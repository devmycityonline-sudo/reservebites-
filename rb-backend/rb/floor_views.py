from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from rb.floor_serializers import FloorReorderSerializer, FloorSerializer, FloorWriteSerializer
from rb.models import Floor
from rb.restaurant_permissions import (
    IsBranchOwnerFloors,
    IsBranchStaffOrOwnerForTables,
    get_branch_for_user,
    get_owner_branch_or_404,
)
from rb.utils import error_response, success_list_response, success_response, validation_error_response


class FloorListCreateView(APIView):
    def get_permissions(self):
        if self.request.method == 'GET':
            return [IsAuthenticated(), IsBranchStaffOrOwnerForTables()]
        return [IsAuthenticated(), IsBranchOwnerFloors()]

    def get(self, request, restaurant_id, branch_id):
        branch = get_branch_for_user(request.user, restaurant_id, branch_id)
        floors = Floor.objects.filter(branch=branch, is_active=True).order_by('display_order', 'name')
        return success_list_response(FloorSerializer(floors, many=True).data)

    def post(self, request, restaurant_id, branch_id):
        branch = get_owner_branch_or_404(request.user, restaurant_id, branch_id)
        serializer = FloorWriteSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        if 'display_order' not in serializer.validated_data:
            max_order = (
                Floor.objects.filter(branch=branch, is_active=True)
                .order_by('-display_order')
                .values_list('display_order', flat=True)
                .first()
            )
            serializer.validated_data['display_order'] = (max_order or 0) + 1

        floor = serializer.save(branch=branch)
        return success_response(
            FloorSerializer(floor).data,
            message='Floor created successfully',
            status=status.HTTP_201_CREATED,
        )


class FloorDetailView(APIView):
    def get_permissions(self):
        if self.request.method == 'GET':
            return [IsAuthenticated(), IsBranchStaffOrOwnerForTables()]
        return [IsAuthenticated(), IsBranchOwnerFloors()]

    def get(self, request, restaurant_id, branch_id, pk):
        branch = get_branch_for_user(request.user, restaurant_id, branch_id)
        floor = get_object_or_404(Floor, id=pk, branch=branch, is_active=True)
        return success_response(FloorSerializer(floor).data)

    def patch(self, request, restaurant_id, branch_id, pk):
        branch = get_owner_branch_or_404(request.user, restaurant_id, branch_id)
        floor = get_object_or_404(Floor, id=pk, branch=branch, is_active=True)
        serializer = FloorWriteSerializer(floor, data=request.data, partial=True)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        floor = serializer.save()
        return success_response(FloorSerializer(floor).data, message='Floor updated successfully')

    def delete(self, request, restaurant_id, branch_id, pk):
        branch = get_owner_branch_or_404(request.user, restaurant_id, branch_id)
        floor = get_object_or_404(Floor, id=pk, branch=branch, is_active=True)
        floor.tables.filter(is_active=True).update(floor=None)
        floor.is_active = False
        floor.save(update_fields=['is_active', 'updated_at'])
        return success_response({'id': floor.id}, message='Floor removed successfully')


class FloorReorderView(APIView):
    permission_classes = [IsAuthenticated, IsBranchOwnerFloors]

    @transaction.atomic
    def post(self, request, restaurant_id, branch_id):
        branch = get_owner_branch_or_404(request.user, restaurant_id, branch_id)
        serializer = FloorReorderSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        entries = serializer.validated_data['floors']
        floor_ids = [entry['id'] for entry in entries]
        floors = {
            floor.id: floor
            for floor in Floor.objects.filter(branch=branch, is_active=True, id__in=floor_ids)
        }
        if len(floors) != len(floor_ids):
            return error_response('One or more floors were not found in this branch.', status=400)

        for entry in entries:
            floor = floors[entry['id']]
            floor.display_order = entry['display_order']
            floor.save(update_fields=['display_order', 'updated_at'])

        ordered = Floor.objects.filter(branch=branch, is_active=True).order_by('display_order', 'name')
        return success_response(
            FloorSerializer(ordered, many=True).data,
            message='Floors reordered successfully',
        )
