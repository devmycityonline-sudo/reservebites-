from rest_framework.permissions import AllowAny
from rest_framework.views import APIView


class PublicAuthAPIView(APIView):
    """Public JWT auth endpoints — no session authentication (avoids CSRF enforcement)."""

    authentication_classes = []
    permission_classes = [AllowAny]
