from rest_framework.exceptions import PermissionDenied

from rb.auth_constants import ACCOUNT_SUSPENDED_MESSAGE, assert_user_account_active
from rb.models import Branch, Restaurant, RestaurantStaff, User
from rb.order_models import DeliveryAgent


def get_owner_primary_restaurant(user):
    if user.role != User.Role.RESTAURANT_OWNER:
        return None
    restaurants = user.owned_restaurants.all()
    approved = (
        restaurants.filter(approval_status=Restaurant.ApprovalStatus.APPROVED)
        .order_by('-approved_at')
        .first()
    )
    if approved:
        return approved
    return restaurants.order_by('-submitted_at', '-created_at').first()


def owner_approval_payload(user):
    restaurant = get_owner_primary_restaurant(user)
    if not restaurant:
        return {}
    payload = {'approval_status': restaurant.approval_status}
    if restaurant.approval_status == Restaurant.ApprovalStatus.REJECTED:
        payload['rejection_reason'] = restaurant.rejection_reason or ''
    return payload


def check_owner_can_login(user):
    restaurant = get_owner_primary_restaurant(user)
    if not restaurant:
        return None
    if restaurant.approval_status == Restaurant.ApprovalStatus.PENDING:
        return {'approval_status': 'pending'}
    if restaurant.approval_status == Restaurant.ApprovalStatus.REJECTED:
        return {
            'approval_status': 'rejected',
            'rejection_reason': restaurant.rejection_reason or '',
        }
    return None


def _branch_payload(branch):
    return {
        'id': branch.id,
        'name': branch.name,
        'branch_code': branch.branch_code,
    }


def _restaurant_payload(restaurant):
    return {
        'id': restaurant.id,
        'name': restaurant.name,
        'slug': restaurant.slug,
    }


def _active_branches(restaurant):
    return list(
        restaurant.branches.filter(is_active=True).order_by('name').values(
            'id', 'name', 'branch_code'
        )
    )


def build_auth_user_response(user):
    data = {
        'id': user.id,
        'username': user.username,
        'email': user.email,
        'full_name': user.full_name,
        'phone': user.phone or '',
        'role': user.role,
        'panel': user.panel,
        'auth_provider': user.auth_provider,
        'restaurant': None,
        'branch': None,
        'branches': [],
        'redirect_to': '/',
    }

    if user.role == User.Role.RESTAURANT_OWNER:
        restaurant = (
            user.owned_restaurants.filter(
                is_active=True,
                approval_status=Restaurant.ApprovalStatus.APPROVED,
            )
            .prefetch_related('branches')
            .first()
        )
        if restaurant:
            data['restaurant'] = _restaurant_payload(restaurant)
            branches = _active_branches(restaurant)
            data['branches'] = branches
            if len(branches) == 1:
                data['branch'] = branches[0]
            data['redirect_to'] = '/restaurant-panel'
        else:
            pending_restaurant = get_owner_primary_restaurant(user)
            if pending_restaurant:
                if pending_restaurant.approval_status == Restaurant.ApprovalStatus.PENDING:
                    data['redirect_to'] = '/restaurant/application'
                elif pending_restaurant.approval_status == Restaurant.ApprovalStatus.REJECTED:
                    data['redirect_to'] = '/restaurant/register'
            else:
                data['redirect_to'] = '/restaurant/register'

    elif user.role in (User.Role.RESTAURANT_STAFF, User.Role.KITCHEN_STAFF):
        staff = (
            RestaurantStaff.objects.filter(user=user, is_active=True)
            .select_related('restaurant', 'branch')
            .first()
        )
        if staff and staff.restaurant.is_active:
            restaurant = staff.restaurant
            data['restaurant'] = _restaurant_payload(restaurant)
            data['permissions'] = staff.get_permissions()
            data['staff_id'] = staff.id
            slug = restaurant.slug
            if staff.branch_id and staff.branch.is_active:
                data['branch'] = _branch_payload(staff.branch)
                data['redirect_to'] = '/restaurant-staff'
            else:
                data['branches'] = _active_branches(restaurant)
                data['redirect_to'] = '/restaurant-staff'

    elif user.role == User.Role.DELIVERY_AGENT:
        portal_agent = DeliveryAgent.objects.filter(user=user).first()
        if portal_agent and portal_agent.status == DeliveryAgent.Status.APPROVED:
            data['redirect_to'] = '/delivery-agent/home'
        else:
            data['redirect_to'] = '/delivery-agent/dashboard'

    elif user.role == User.Role.CUSTOMER:
        data['redirect_to'] = '/'

    elif user.role == User.Role.SUPER_ADMIN:
        data['redirect_to'] = '/admin'
        from rb.platform_utils import get_user_admin_permissions_payload
        data.update(get_user_admin_permissions_payload(user))

    elif user.role == User.Role.AREA_ADMIN:
        data['redirect_to'] = '/admin'
        from rb.platform_utils import get_user_admin_permissions_payload
        data.update(get_user_admin_permissions_payload(user))

    return data


def _format_branch_address(branch):
    if branch is None:
        return None
    if branch.address and branch.address.strip():
        return branch.address.strip()
    parts = [
        branch.address_line1,
        branch.address_line2,
        branch.city,
        branch.state,
        branch.pincode,
    ]
    formatted = ', '.join(part.strip() for part in parts if part and str(part).strip())
    return formatted or None


class StaffLoginError(Exception):
    def __init__(self, message, status_code=401):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


STAFF_LOGIN_ROLES = (User.Role.RESTAURANT_STAFF, User.Role.KITCHEN_STAFF)
STAFF_INVALID_CREDENTIALS_MSG = 'Invalid username or password.'
STAFF_DEACTIVATED_MSG = 'Your account has been deactivated. Contact your restaurant manager.'


def authenticate_staff_for_login(username, password, restaurant_slug=None, branch_code=None):
    """Validate staff credentials. Raises StaffLoginError on failure."""
    normalized = (username or '').strip()
    if not normalized or not password:
        raise StaffLoginError(STAFF_INVALID_CREDENTIALS_MSG, 401)

    user = User.objects.filter(username__iexact=normalized).first()
    if user is None:
        raise StaffLoginError(STAFF_INVALID_CREDENTIALS_MSG, 401)

    if user.role not in STAFF_LOGIN_ROLES:
        raise StaffLoginError(STAFF_INVALID_CREDENTIALS_MSG, 401)

    if not user.check_password(password):
        raise StaffLoginError(STAFF_INVALID_CREDENTIALS_MSG, 401)

    if not user.is_active:
        raise StaffLoginError(ACCOUNT_SUSPENDED_MESSAGE, 403)

    staff = (
        RestaurantStaff.objects.filter(user=user)
        .select_related('restaurant', 'branch')
        .first()
    )
    if staff is None or not staff.is_active or not staff.restaurant.is_active:
        raise StaffLoginError(STAFF_DEACTIVATED_MSG, 403)

    login_branch = None
    if restaurant_slug and branch_code:
        restaurant = staff.restaurant
        if restaurant.slug != restaurant_slug:
            raise StaffLoginError(STAFF_INVALID_CREDENTIALS_MSG, 401)

        login_branch = (
            Branch.objects.filter(
                restaurant=restaurant,
                branch_code=branch_code,
                is_active=True,
            )
            .first()
        )
        if login_branch is None:
            raise StaffLoginError(STAFF_INVALID_CREDENTIALS_MSG, 401)

        if staff.branch_id is not None and staff.branch.branch_code != branch_code:
            raise StaffLoginError(STAFF_INVALID_CREDENTIALS_MSG, 401)

    return user, staff, login_branch


def build_staff_login_payload(user, staff=None, login_branch=None):
    from rest_framework_simplejwt.tokens import RefreshToken

    assert_user_account_active(user)

    if staff is None:
        staff = (
            RestaurantStaff.objects.filter(user=user, is_active=True)
            .select_related('restaurant', 'branch')
            .first()
        )
    if staff is None or not staff.restaurant.is_active:
        raise StaffLoginError(STAFF_DEACTIVATED_MSG, 403)

    refresh = RefreshToken.for_user(user)
    restaurant = staff.restaurant
    if staff.branch_id:
        branch = staff.branch
    else:
        branch = login_branch

    permissions = staff.get_permissions()
    saas_access = _staff_saas_access_payload(restaurant, branch=branch)
    features = saas_access.get('features') or {}
    # Hide POS in staff UI when the branch has no POS entitlement (qty 0).
    # Never block login for POS capacity — other modules must stay reachable.
    if permissions.get('pos') and features.get('pos') is False:
        permissions = {**permissions, 'pos': False}

    pos_session_id = None
    if branch is not None and permissions.get('pos'):
        from rb.saas_device_entitlements import (
            get_branch_device_total,
            session_metadata_for_user,
            try_acquire_device_session,
        )

        allowed = get_branch_device_total(branch, 'pos')
        if allowed > 0:
            session_id = str(refresh['jti'])
            ok, _err = try_acquire_device_session(
                branch.id,
                'pos',
                session_id,
                allowed,
                metadata=session_metadata_for_user(user, role='staff'),
            )
            # Capacity full: still allow login without a POS slot.
            if ok:
                pos_session_id = session_id

    return {
        'access': str(refresh.access_token),
        'refresh': str(refresh),
        'role': 'staff',
        'staff_id': staff.id,
        'user_id': user.id,
        'name': user.full_name or user.username,
        'username': user.username,
        'restaurant_id': staff.restaurant_id,
        'restaurant_name': restaurant.name,
        'restaurant_slug': restaurant.slug,
        'restaurant_logo': restaurant.logo,
        'branch_id': branch.id if branch else None,
        'branch_name': branch.name if branch else None,
        'branch_code': branch.branch_code if branch else None,
        'branch_address': _format_branch_address(branch),
        'has_all_branches': staff.branch_id is None,
        'staff_role': staff.role,
        'permissions': permissions,
        'pos_session_id': pos_session_id,
        'saas_access': saas_access,
    }


def _staff_saas_access_payload(restaurant, branch=None):
    from rb.saas_billing_services import get_subscription_access_payload

    return get_subscription_access_payload(restaurant, branch=branch)


def user_can_access_restaurant(user, restaurant):
    if user.role == User.Role.RESTAURANT_OWNER:
        return restaurant.owner_id == user.id and restaurant.is_active
    if user.role in (User.Role.RESTAURANT_STAFF, User.Role.KITCHEN_STAFF):
        return RestaurantStaff.objects.filter(
            user=user,
            restaurant=restaurant,
            is_active=True,
        ).exists()
    return False
