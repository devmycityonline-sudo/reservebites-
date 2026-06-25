from django.utils import timezone
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from rb.platform_models import PlatformBanner, PlatformOffer


class PublicPlatformBannerListView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        banners = PlatformBanner.objects.filter(is_active=True).order_by('position', '-created_at')
        results = []
        for banner in banners:
            image_url = None
            if banner.image:
                try:
                    image_url = request.build_absolute_uri(banner.image.url)
                except (ValueError, AttributeError):
                    image_url = None
            results.append({
                'id': banner.id,
                'title': banner.title,
                'image': image_url,
                'link_url': banner.link_url or '',
                'position': banner.position,
            })
        return Response({'results': results})


class PublicPlatformOfferListView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        now = timezone.now()
        offers = PlatformOffer.objects.filter(is_active=True).order_by('-created_at')
        results = []
        for offer in offers:
            if offer.valid_until and offer.valid_until < now:
                continue
            results.append({
                'id': offer.id,
                'title': offer.title,
                'description': offer.description,
                'discount_percent': str(offer.discount_percent),
                'min_order': str(offer.min_order),
                'valid_until': offer.valid_until.isoformat() if offer.valid_until else None,
                'applicable_to': offer.applicable_to,
            })
        return Response({'results': results})
