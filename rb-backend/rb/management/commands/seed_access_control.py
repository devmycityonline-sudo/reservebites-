from django.core.management.base import BaseCommand

from rb.access_control import DEFAULT_PERMISSIONS, PERMISSION_PANELS
from rb.models import Permission, Role, User

ROLE_DEFINITIONS = [
    {
        'name': 'Super Admin',
        'slug': User.Role.SUPER_ADMIN,
        'panel': 'admin',
        'description': 'Full platform access',
        'permissions': [
            'users.view', 'users.manage', 'restaurants.view', 'restaurants.manage',
            'orders.view', 'orders.manage', 'financials.view', 'financials.manage',
            'agents.view', 'agents.manage', 'marketing.manage', 'settings.manage',
            'roles.manage', 'permissions.manage', 'analytics.view', 'support.manage',
        ],
    },
    {
        'name': 'Area Admin',
        'slug': User.Role.AREA_ADMIN,
        'panel': 'admin',
        'description': 'Regional restaurant approvals',
        'permissions': [
            'restaurants.view', 'restaurants.manage', 'orders.view', 'agents.view',
            'analytics.view', 'support.manage',
        ],
    },
    {
        'name': 'Restaurant Owner',
        'slug': User.Role.RESTAURANT_OWNER,
        'panel': 'restaurant',
        'description': 'Restaurant partner panel',
        'permissions': ['orders.view', 'orders.manage', 'restaurants.view', 'analytics.view'],
    },
    {
        'name': 'Restaurant Staff',
        'slug': User.Role.RESTAURANT_STAFF,
        'panel': 'restaurant',
        'description': 'Front-of-house staff',
        'permissions': ['orders.view', 'orders.manage'],
    },
    {
        'name': 'Kitchen Staff',
        'slug': User.Role.KITCHEN_STAFF,
        'panel': 'restaurant',
        'description': 'Kitchen display and prep',
        'permissions': ['orders.view'],
    },
    {
        'name': 'Delivery Agent',
        'slug': User.Role.DELIVERY_AGENT,
        'panel': 'delivery',
        'description': 'Delivery partner app',
        'permissions': ['orders.view', 'delivery.earnings.view', 'delivery.profile.manage'],
    },
    {
        'name': 'Customer',
        'slug': User.Role.CUSTOMER,
        'panel': 'customer',
        'description': 'Customer ordering app',
        'permissions': ['customer.orders.view', 'customer.profile.manage'],
    },
]


class Command(BaseCommand):
    help = 'Seed default permissions and roles for access control'

    def handle(self, *args, **options):
        permission_map = {}
        for name, codename, description, panels in DEFAULT_PERMISSIONS:
            permission, created = Permission.objects.update_or_create(
                codename=codename,
                defaults={
                    'name': name,
                    'description': description,
                    'applicable_panels': panels or PERMISSION_PANELS.get(codename, ['admin']),
                },
            )
            permission_map[codename] = permission
            action = 'Created' if created else 'Updated'
            self.stdout.write(f'{action} permission: {codename} -> {permission.applicable_panels}')

        for role_def in ROLE_DEFINITIONS:
            role, created = Role.objects.update_or_create(
                name=role_def['name'],
                defaults={
                    'panel': role_def['panel'],
                    'description': role_def['description'],
                },
            )
            if role.slug != role_def['slug']:
                role.slug = role_def['slug']
                role.save(update_fields=['slug'])
            perms = [permission_map[c] for c in role_def['permissions'] if c in permission_map]
            role.permissions.set(perms)
            action = 'Created' if created else 'Updated'
            self.stdout.write(f'{action} role: {role.name} ({len(perms)} permissions)')

        self.stdout.write(self.style.SUCCESS('Access control seed complete.'))
