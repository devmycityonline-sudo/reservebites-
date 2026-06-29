from rest_framework import serializers
from rest_framework.exceptions import ValidationError

from rb.models import User

ROLE_LABELS = {
    User.Role.CUSTOMER: 'Customer',
    User.Role.RESTAURANT_OWNER: 'Restaurant Owner',
    User.Role.RESTAURANT_STAFF: 'Restaurant Staff',
    User.Role.KITCHEN_STAFF: 'Kitchen Staff',
    User.Role.DELIVERY_AGENT: 'Delivery Agent',
    User.Role.SUPER_ADMIN: 'Super Admin',
    User.Role.AREA_ADMIN: 'Area Admin',
}

PORTAL_LOGIN_HINTS = {
    User.Role.CUSTOMER: 'customer login',
    User.Role.RESTAURANT_OWNER: 'restaurant partner login',
    User.Role.RESTAURANT_STAFF: 'restaurant staff login',
    User.Role.KITCHEN_STAFF: 'restaurant staff login',
    User.Role.DELIVERY_AGENT: 'delivery agent login',
    User.Role.SUPER_ADMIN: 'admin login',
    User.Role.AREA_ADMIN: 'admin login',
}


def normalize_email(email):
    return (email or '').strip().lower()


def get_role_label(role):
    return ROLE_LABELS.get(role, str(role).replace('_', ' ').title())


def email_registered_message(existing_user, portal_role=None):
    label = get_role_label(existing_user.role)
    hint = PORTAL_LOGIN_HINTS.get(existing_user.role, 'the correct login page')
    if portal_role and existing_user.role == portal_role:
        return 'This email is already registered. Please log in instead.'
    return f'This email is already registered. Please try a different email or log in.'


def get_user_by_email(email):
    return User.objects.filter(email__iexact=normalize_email(email)).first()


def validate_email_for_portal(email, portal_role):
    normalized = normalize_email(email)
    existing = get_user_by_email(normalized)
    if existing and existing.role != portal_role:
        raise serializers.ValidationError(email_registered_message(existing, portal_role))
    return normalized


def validate_email_available_for_role(email, role):
    normalized = normalize_email(email)
    existing = get_user_by_email(normalized)
    if existing:
        raise serializers.ValidationError(email_registered_message(existing, role))
    return normalized


def assert_user_matches_portal(user, portal_role):
    if user.role != portal_role:
        raise ValidationError({'email': email_registered_message(user, portal_role)})


def validate_email_registered_for_portal(email, portal_role, not_found_message=None):
    from rb.auth_constants import require_portal_user_for_login

    require_portal_user_for_login(email, portal_role, not_found_message=not_found_message)
    return normalize_email(email)


def validate_admin_email(email):
    from rb.auth_constants import ACCOUNT_NOT_FOUND_MESSAGE, ACCOUNT_SUSPENDED_MESSAGE

    normalized = normalize_email(email)
    user = get_user_by_email(normalized)
    if not user:
        raise serializers.ValidationError(ACCOUNT_NOT_FOUND_MESSAGE)
    if user.role not in (User.Role.SUPER_ADMIN, User.Role.AREA_ADMIN):
        raise serializers.ValidationError(email_registered_message(user, User.Role.SUPER_ADMIN))
    if not user.is_active:
        raise serializers.ValidationError(ACCOUNT_SUSPENDED_MESSAGE)
    return normalized
