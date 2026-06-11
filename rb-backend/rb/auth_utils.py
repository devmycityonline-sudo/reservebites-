from rb.models import Branch, Restaurant, RestaurantStaff, User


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
            user.owned_restaurants.filter(is_active=True)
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
        data['redirect_to'] = '/delivery/dashboard'

    elif user.role == User.Role.CUSTOMER:
        data['redirect_to'] = '/'

    elif user.role == User.Role.SUPER_ADMIN:
        data['redirect_to'] = '/admin/dashboard'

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
