from rest_framework.exceptions import PermissionDenied, ValidationError

ACCOUNT_SUSPENDED_MESSAGE = (
    'Your account has been suspended. Please contact the administrator.'
)

ACCOUNT_NOT_FOUND_MESSAGE = (
    'No account found with this email. Please register first.'
)

OWNER_LOGIN_NOT_REGISTERED_MESSAGE = (
    'This email is not registered. Please register first.'
)


def assert_user_account_active(user):
    if user is not None and not user.is_active:
        raise PermissionDenied(ACCOUNT_SUSPENDED_MESSAGE)


def check_existing_user_login_allowed(email, portal_role):
    """
    If a user exists for this email, ensure they match the portal and are active.
    No-op when no account exists (registration flows).
    """
    from rb.email_role_utils import email_registered_message, get_user_by_email, normalize_email

    user = get_user_by_email(normalize_email(email))
    if not user:
        return None
    if user.role != portal_role:
        raise ValidationError({'email': email_registered_message(user, portal_role)})
    if not user.is_active:
        raise ValidationError({'email': ACCOUNT_SUSPENDED_MESSAGE})
    return user


def require_portal_user_for_login(email, portal_role, not_found_message=None):
    """Login-only: account must exist, match role, and be active."""
    from rb.email_role_utils import email_registered_message, get_user_by_email, normalize_email

    user = get_user_by_email(normalize_email(email))
    if not user:
        raise ValidationError({'email': not_found_message or ACCOUNT_NOT_FOUND_MESSAGE})
    if user.role != portal_role:
        raise ValidationError({'email': email_registered_message(user, portal_role)})
    if not user.is_active:
        raise ValidationError({'email': ACCOUNT_SUSPENDED_MESSAGE})
    return user
