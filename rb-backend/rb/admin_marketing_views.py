from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from rb.admin_permissions import HasAdminPermission
from rb.platform_models import PlatformBanner, PlatformOffer
from rb.platform_serializers import PlatformBannerSerializer, PlatformOfferSerializer


class AdminBannerListCreateView(APIView):
    permission_classes = [HasAdminPermission('marketing.manage')]
    parser_classes = [MultiPartParser, FormParser]

    def get(self, request):
        banners = PlatformBanner.objects.all()
        serializer = PlatformBannerSerializer(banners, many=True, context={'request': request})
        return Response({'results': serializer.data})

    def post(self, request):
        serializer = PlatformBannerSerializer(data=request.data, context={'request': request})
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        banner = serializer.save()
        return Response(
            PlatformBannerSerializer(banner, context={'request': request}).data,
            status=status.HTTP_201_CREATED,
        )


class AdminBannerDetailView(APIView):
    permission_classes = [HasAdminPermission('marketing.manage')]
    parser_classes = [MultiPartParser, FormParser]

    def patch(self, request, pk):
        banner = get_object_or_404(PlatformBanner, pk=pk)
        serializer = PlatformBannerSerializer(
            banner, data=request.data, partial=True, context={'request': request}
        )
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        banner = serializer.save()
        return Response(PlatformBannerSerializer(banner, context={'request': request}).data)

    def delete(self, request, pk):
        banner = get_object_or_404(PlatformBanner, pk=pk)
        banner.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class AdminOfferListCreateView(APIView):
    permission_classes = [HasAdminPermission('marketing.manage')]

    def get(self, request):
        offers = PlatformOffer.objects.all()
        serializer = PlatformOfferSerializer(offers, many=True)
        return Response({'results': serializer.data})

    def post(self, request):
        serializer = PlatformOfferSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        offer = serializer.save()
        return Response(PlatformOfferSerializer(offer).data, status=status.HTTP_201_CREATED)


class AdminOfferDetailView(APIView):
    permission_classes = [HasAdminPermission('marketing.manage')]

    def patch(self, request, pk):
        offer = get_object_or_404(PlatformOffer, pk=pk)
        serializer = PlatformOfferSerializer(offer, data=request.data, partial=True)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        offer = serializer.save()
        return Response(PlatformOfferSerializer(offer).data)

    def delete(self, request, pk):
        offer = get_object_or_404(PlatformOffer, pk=pk)
        offer.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
