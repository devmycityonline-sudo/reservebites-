from django.db.models import Q
from rest_framework import serializers
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from rb.loyalty_models import LoyaltyAdjustmentLog, LoyaltyCampaign
from rb.loyalty_services import (
    LoyaltyAdjustmentError,
    apply_manual_loyalty_adjustment,
    serialize_customer_loyalty_summary,
)
from rb.models import CustomerProfile, User
from rb.permissions import IsSuperAdmin


class LoyaltyCampaignSerializer(serializers.ModelSerializer):
    class Meta:
        model = LoyaltyCampaign
        fields = [
            'id',
            'name',
            'description',
            'start_date',
            'end_date',
            'bonus_type',
            'bonus_value',
            'eligibility_rule',
            'is_active',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['created_at', 'updated_at']


class LoyaltyAdjustmentLogSerializer(serializers.ModelSerializer):
    admin_name = serializers.SerializerMethodField()
    customer_name = serializers.SerializerMethodField()

    class Meta:
        model = LoyaltyAdjustmentLog
        fields = [
            'id',
            'admin_name',
            'customer_name',
            'points_delta',
            'reason',
            'created_at',
        ]

    def get_admin_name(self, obj):
        if not obj.admin_user_id:
            return 'System'
        return obj.admin_user.full_name or obj.admin_user.username

    def get_customer_name(self, obj):
        return obj.customer.full_name or obj.customer.username


class AdminLoyaltyCustomerLookupView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def get(self, request):
        query = (request.query_params.get('q') or '').strip()
        if len(query) < 2:
            return Response({'detail': 'Enter at least 2 characters to search.'}, status=400)

        users = (
            User.objects.filter(role=User.Role.CUSTOMER)
            .filter(
                Q(email__icontains=query)
                | Q(phone__icontains=query)
                | Q(username__icontains=query)
                | Q(full_name__icontains=query)
            )
            .order_by('full_name', 'username')[:10]
        )

        results = []
        for user in users:
            summary = serialize_customer_loyalty_summary(user)
            results.append({
                'id': user.id,
                'name': user.full_name or user.username,
                'email': user.email,
                'phone': user.phone,
                **summary,
            })
        return Response({'results': results})


class AdminLoyaltyCustomerDetailView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def get(self, request, user_id):
        user = User.objects.filter(pk=user_id, role=User.Role.CUSTOMER).first()
        if not user:
            return Response({'detail': 'Customer not found.'}, status=404)
        summary = serialize_customer_loyalty_summary(user)
        adjustments = LoyaltyAdjustmentLog.objects.filter(customer=user).select_related('admin_user')[:20]
        return Response({
            'id': user.id,
            'name': user.full_name or user.username,
            'email': user.email,
            'phone': user.phone,
            **summary,
            'recent_adjustments': LoyaltyAdjustmentLogSerializer(adjustments, many=True).data,
        })


class AdminLoyaltyAdjustmentCreateView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def post(self, request):
        customer_id = request.data.get('customer_id')
        points_delta = request.data.get('points_delta')
        reason = request.data.get('reason', '')

        try:
            points_delta = int(points_delta)
        except (TypeError, ValueError):
            return Response({'detail': 'points_delta must be an integer.'}, status=400)

        customer = User.objects.filter(pk=customer_id, role=User.Role.CUSTOMER).first()
        if not customer:
            return Response({'detail': 'Customer not found.'}, status=404)

        try:
            log = apply_manual_loyalty_adjustment(
                request.user,
                customer,
                points_delta=points_delta,
                reason=str(reason),
            )
        except LoyaltyAdjustmentError as exc:
            return Response({'detail': exc.message}, status=400)
        except Exception as exc:
            detail = getattr(exc, 'message', str(exc))
            return Response({'detail': detail}, status=400)

        return Response(LoyaltyAdjustmentLogSerializer(log).data, status=201)


class AdminLoyaltyCampaignListCreateView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def get(self, request):
        campaigns = LoyaltyCampaign.objects.order_by('-start_date', '-created_at')
        return Response(LoyaltyCampaignSerializer(campaigns, many=True).data)

    def post(self, request):
        serializer = LoyaltyCampaignSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        campaign = serializer.save()
        return Response(LoyaltyCampaignSerializer(campaign).data, status=201)


class AdminLoyaltyCampaignDetailView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def patch(self, request, pk):
        campaign = LoyaltyCampaign.objects.filter(pk=pk).first()
        if not campaign:
            return Response({'detail': 'Not found.'}, status=404)
        serializer = LoyaltyCampaignSerializer(campaign, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    def delete(self, request, pk):
        campaign = LoyaltyCampaign.objects.filter(pk=pk).first()
        if not campaign:
            return Response({'detail': 'Not found.'}, status=404)
        campaign.delete()
        return Response(status=204)
