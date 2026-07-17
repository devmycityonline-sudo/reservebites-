"""Staff portal dashboard payload — modules, permissions, branch context."""

from rb.models import Branch, RestaurantStaff
from rb.restaurant_permissions import user_has_branch_access
from rb.saas_billing_services import get_subscription_access_payload, restaurant_saas_live_ops_allowed

LIVE_OPS_MODULE_KEYS = frozenset({'pos', 'kds'})

# Staff module key → SaaS addon/feature code (None = not feature-gated)
MODULE_FEATURE_KEYS = {
    'pos': 'pos',
    'kds': 'kds',
}

STAFF_DASHBOARD_MODULES = (
    {
        'key': 'kds',
        'panel_key': 'live_orders',
        'label': 'Kitchen KDS',
        'path': '/restaurant-staff/live-orders',
        'permission': 'kds',
        'icon': '/media/staff_modules/audio-lines.svg',
    },
    {
        'key': 'menu',
        'panel_key': 'menu_management',
        'label': 'Menu',
        'path': '/restaurant-staff/menu',
        'permission': 'menu',
        'icon': '/media/staff_modules/square-menu.svg',
    },
    {
        'key': 'tables',
        'panel_key': 'table_management',
        'label': 'Tables',
        'path': '/restaurant-staff/tables',
        'permission': 'tables',
        'icon': '/media/staff_modules/table-properties.svg',
    },
    {
        'key': 'reservations',
        'panel_key': 'reservations',
        'label': 'Reservations',
        'path': '/restaurant-staff/reservations',
        'permission': 'reservations',
        'icon': '/media/staff_modules/clipboard-list.svg',
    },
    {
        'key': 'takeaway',
        'panel_key': 'takeaway_drive',
        'label': 'Takeaway & Drive',
        'path': '/restaurant-staff/takeaway',
        'permission': 'takeaway',
        'icon': '/media/staff_modules/store.svg',
    },
    {
        'key': 'orders',
        'panel_key': 'order_history',
        'label': 'Order History',
        'path': '/restaurant-staff/orders',
        'permission': 'orders',
        'icon': '/media/staff_modules/receipt.svg',
    },
    {
        'key': 'inventory',
        'panel_key': 'inventory',
        'label': 'Inventory',
        'path': '/restaurant-staff/inventory',
        'permission': 'inventory',
        'icon': '/media/staff_modules/package.svg',
    },
    {
        'key': 'pos',
        'panel_key': 'pos',
        'label': 'POS',
        'path': '/pos',
        'permission': 'pos',
        'icon': '/media/staff_modules/monitor.svg',
    },
)


def _resolve_active_branch(staff, branch_id=None):
    restaurant = staff.restaurant
    if branch_id is not None:
        if not user_has_branch_access(staff.user, restaurant.id, branch_id):
            return None
        return Branch.objects.filter(
            id=branch_id,
            restaurant_id=restaurant.id,
            is_active=True,
        ).first()

    if staff.branch_id:
        return staff.branch if staff.branch.is_active else None
    return None


def build_staff_dashboard_payload(user, *, branch_id=None):
    staff = (
        RestaurantStaff.objects.filter(user=user, is_active=True)
        .select_related('restaurant', 'branch')
        .first()
    )
    if staff is None or not staff.restaurant.is_active:
        return None

    restaurant = staff.restaurant
    permissions = staff.get_permissions()
    live_ops_allowed = restaurant_saas_live_ops_allowed(restaurant)
    branch = _resolve_active_branch(staff, branch_id)
    saas_access = get_subscription_access_payload(restaurant, branch=branch)
    features = saas_access.get('features') or {}
    # Only hide modules after purchase — before that staff see everything they have permission for.
    enforce_features = saas_access.get('status') in ('active', 'past_due')

    modules = []
    for module in STAFF_DASHBOARD_MODULES:
        has_permission = bool(permissions.get(module['permission']))
        needs_live_ops = module['key'] in LIVE_OPS_MODULE_KEYS
        feature_code = MODULE_FEATURE_KEYS.get(module['key'])
        feature_ok = (
            True
            if (not enforce_features or feature_code is None)
            else bool(features.get(feature_code, False))
        )
        enabled = has_permission and feature_ok and (live_ops_allowed if needs_live_ops else True)
        blocked_by_plan = has_permission and (
            (needs_live_ops and not live_ops_allowed)
            or (enforce_features and feature_code is not None and not feature_ok)
        )
        modules.append(
            {
                'key': module['key'],
                'panel_key': module['panel_key'],
                'label': module['label'],
                'path': module['path'],
                'permission': module['permission'],
                'icon': module['icon'],
                'enabled': enabled,
                'requires_live_ops': needs_live_ops,
                'blocked_by_plan': blocked_by_plan,
                'requires_feature': feature_code,
            }
        )

    allowed_modules = [m for m in modules if m['enabled']]

    # Effective permissions for the UI: hide POS/KDS when the branch has no entitlement.
    effective_permissions = dict(permissions)
    if enforce_features:
        for feature_code in ('pos', 'kds'):
            if not features.get(feature_code, False):
                effective_permissions[feature_code] = False

    return {
        'staff': {
            'id': staff.id,
            'user_id': user.id,
            'name': user.full_name or user.username,
            'username': user.username,
            'role': staff.role,
        },
        'restaurant': {
            'id': restaurant.id,
            'name': restaurant.name,
            'slug': restaurant.slug,
            'logo': restaurant.logo,
        },
        'branch': (
            {
                'id': branch.id,
                'name': branch.name,
                'branch_code': branch.branch_code,
            }
            if branch
            else None
        ),
        'has_all_branches': staff.branch_id is None,
        'permissions': effective_permissions,
        'allowed_modules_count': len(allowed_modules),
        'modules': modules,
        'live_ops_allowed': live_ops_allowed,
        'features': features,
        'saas_access': saas_access,
    }
