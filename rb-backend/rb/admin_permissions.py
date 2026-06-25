from rest_framework.permissions import BasePermission

from rb.models import Permission, Role, User


def get_user_admin_permission_codenames(user):
    if not user or not user.is_authenticated:
        return set()
    if user.role == User.Role.SUPER_ADMIN:
        return set(Permission.objects.values_list('codename', flat=True))
    role = Role.objects.filter(slug=user.role).prefetch_related('permissions').first()
    if not role:
        return set()
    return {p.codename for p in role.permissions.all()}


def user_has_admin_permission(user, codename):
    return codename in get_user_admin_permission_codenames(user)


def HasAdminPermission(codename):
    class _HasAdminPermission(BasePermission):
        message = f'Permission required: {codename}'

        def has_permission(self, request, view):
            user = request.user
            if not user or not user.is_authenticated:
                return False
            if user.role == User.Role.SUPER_ADMIN:
                return True
            return user_has_admin_permission(user, codename)

    _HasAdminPermission.__name__ = f'HasAdminPermission_{codename.replace(".", "_")}'
    return _HasAdminPermission
