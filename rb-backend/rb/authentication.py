from django.contrib.auth import get_user_model
from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.authentication import JWTAuthentication

from rb.auth_constants import ACCOUNT_SUSPENDED_MESSAGE

User = get_user_model()


class ActiveUserJWTAuthentication(JWTAuthentication):
    """Reject JWTs for suspended (inactive) user accounts."""

    def get_user(self, validated_token):
        user = super().get_user(validated_token)
        if not user.is_active:
            raise AuthenticationFailed(ACCOUNT_SUSPENDED_MESSAGE, code='account_suspended')
        return user
