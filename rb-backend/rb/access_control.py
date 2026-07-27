"""Panel-scoped permission definitions for role access control."""

PANEL_CHOICES = (
    'admin',
    'restaurant',
    'delivery',
    'customer',
)

# codename -> panels where this permission may be assigned
PERMISSION_PANELS = {
    'users.view': ['admin'],
    'users.manage': ['admin'],
    'restaurants.view': ['admin', 'restaurant'],
    'restaurants.manage': ['admin', 'restaurant'],
    'orders.view': ['admin', 'restaurant', 'delivery'],
    'orders.manage': ['admin', 'restaurant', 'delivery'],
    'financials.view': ['admin'],
    'financials.manage': ['admin'],
    'agents.view': ['admin'],
    'agents.manage': ['admin'],
    'marketing.manage': ['admin'],
    'settings.manage': ['admin'],
    'tax.manage': ['admin'],
    'roles.manage': ['admin'],
    'permissions.manage': ['admin'],
    'analytics.view': ['admin', 'restaurant'],
    'support.manage': ['admin'],
    'delivery.earnings.view': ['delivery'],
    'delivery.profile.manage': ['delivery'],
    'customer.orders.view': ['customer'],
    'customer.profile.manage': ['customer'],
}

DEFAULT_PERMISSIONS = [
    ('View Users', 'users.view', 'View platform users', ['admin']),
    ('Manage Users', 'users.manage', 'Create, edit, suspend users', ['admin']),
    ('View Restaurants', 'restaurants.view', 'View restaurant listings', ['admin', 'restaurant']),
    ('Manage Restaurants', 'restaurants.manage', 'Approve, suspend restaurants', ['admin', 'restaurant']),
    ('View Orders', 'orders.view', 'View orders', ['admin', 'restaurant', 'delivery']),
    ('Manage Orders', 'orders.manage', 'Update or cancel orders', ['admin', 'restaurant', 'delivery']),
    ('View Financials', 'financials.view', 'View revenue and payouts', ['admin']),
    ('Manage Financials', 'financials.manage', 'Configure payouts and settlements', ['admin']),
    ('View Delivery Agents', 'agents.view', 'View delivery agents', ['admin']),
    ('Manage Delivery Agents', 'agents.manage', 'Approve and manage agents', ['admin']),
    ('Manage Marketing', 'marketing.manage', 'Manage offers and banners', ['admin']),
    ('Manage Settings', 'settings.manage', 'Platform settings', ['admin']),
    ('Manage Tax', 'tax.manage', 'Manage GST tax categories and rates', ['admin']),
    ('Manage Roles', 'roles.manage', 'Create and edit roles', ['admin']),
    ('Manage Permissions', 'permissions.manage', 'Create and edit permissions', ['admin']),
    ('View Analytics', 'analytics.view', 'View analytics dashboards', ['admin', 'restaurant']),
    ('Manage Support', 'support.manage', 'Handle support tickets', ['admin']),
    ('View Earnings', 'delivery.earnings.view', 'View delivery earnings and payouts', ['delivery']),
    ('Manage Profile', 'delivery.profile.manage', 'Update delivery agent profile', ['delivery']),
    ('View My Orders', 'customer.orders.view', 'View own order history', ['customer']),
    ('Manage Profile', 'customer.profile.manage', 'Update customer profile and addresses', ['customer']),
]


def panels_for_codename(codename):
    return PERMISSION_PANELS.get(codename, ['admin'])


def permission_allowed_for_panel(permission, panel):
    if not panel:
        return True
    panels = permission.applicable_panels if hasattr(permission, 'applicable_panels') else []
    if not panels:
        panels = panels_for_codename(permission.codename)
    return panel in panels


def permissions_queryset_for_panel(panel):
    from rb.models import Permission

    if not panel:
        return Permission.objects.all().order_by('name')

    allowed = []
    for perm in Permission.objects.all():
        panels = perm.applicable_panels or panels_for_codename(perm.codename)
        if panel in panels:
            allowed.append(perm.id)
    return Permission.objects.filter(id__in=allowed).order_by('name')


def validate_role_permissions(panel, permissions):
    if not panel:
        return
    invalid = [
        p.codename for p in permissions
        if not permission_allowed_for_panel(p, panel)
    ]
    if invalid:
        from rest_framework.exceptions import ValidationError
        raise ValidationError({
            'permission_ids': (
                f'These permissions are not allowed for the "{panel}" panel: '
                + ', '.join(invalid)
            ),
        })
