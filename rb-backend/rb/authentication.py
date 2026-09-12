from django.contrib.auth import get_user_model
from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError
from rest_framework_simplejwt.tokens import UntypedToken

from rb.auth_constants import ACCOUNT_SUSPENDED_MESSAGE

User = get_user_model()


class ActiveUserJWTAuthentication(JWTAuthentication):
    """Reject JWTs for suspended (inactive) user accounts."""

    def authenticate(self, request):
        header = self.get_header(request)
        if header is None:
            return None

        raw_token = self.get_raw_token(header)
        if raw_token is None:
            return None

        try:
            validated_token = self.get_validated_token(raw_token)
        except InvalidToken:
            # Kiosk device JWTs reuse AccessToken but set token_type=kiosk (not access).
            try:
                if UntypedToken(raw_token).get('token_type') == 'kiosk':
                    return None
            except TokenError:
                pass
            raise
        except TokenError:
            return None

        # Kiosk device tokens are handled by KioskJWTAuthentication on /api/kiosk/* only.
        if validated_token.get('token_type') == 'kiosk':
            return None

        return self.get_user(validated_token), validated_token

    def get_user(self, validated_token):
        user = super().get_user(validated_token)
        if not user.is_active:
            raise AuthenticationFailed(ACCOUNT_SUSPENDED_MESSAGE, code='account_suspended')
        return user
