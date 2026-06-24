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
            slug = restaurant.slug
            if len(branches) == 1:
                code = branches[0]['branch_code']
                data['redirect_to'] = f'/restaurant/{slug}/branch/{code}/dashboard'
            elif len(branches) > 1:
                data['redirect_to'] = f'/restaurant/{slug}/select-branch'
            else:
                data['redirect_to'] = '/restaurant-panel'
        else:
            pending_restaurant = get_owner_primary_restaurant(user)
            if pending_restaurant:
                if pending_restaurant.approval_status == Restaurant.ApprovalStatus.PENDING:
                    data['redirect_to'] = '/restaurant/register'
                elif pending_restaurant.approval_status == Restaurant.ApprovalStatus.REJECTED:
                    data['redirect_to'] = '/restaurant/register/details'
            else:
                data['redirect_to'] = '/restaurant/register/details'

    elif user.role in (User.Role.RESTAURANT_STAFF, User.Role.KITCHEN_STAFF):
        staff = (
            RestaurantStaff.objects.filter(user=user, is_active=True)
            .select_related('restaurant', 'branch')
            .first()
        )
        if staff and staff.restaurant.is_active:
            restaurant = staff.restaurant
            data['restaurant'] = _restaurant_payload(restaurant)
            slug = restaurant.slug
            if staff.branch_id and staff.branch.is_active:
                data['branch'] = _branch_payload(staff.branch)
                data['redirect_to'] = (
                    f'/restaurant/{slug}/branch/{staff.branch.branch_code}/dashboard'
                )
            else:
                data['branches'] = _active_branches(restaurant)
                data['redirect_to'] = f'/restaurant/{slug}/select-branch'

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

    return data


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
