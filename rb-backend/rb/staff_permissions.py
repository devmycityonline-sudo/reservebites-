from rest_framework.permissions import BasePermission

from rb.models import RestaurantStaff, User


class IsStaffMember(BasePermission):
    message = 'Staff access required.'

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            self.message = 'Authentication required.'
            return False
        if request.user.role not in (User.Role.RESTAURANT_STAFF, User.Role.KITCHEN_STAFF):
            return False
        return RestaurantStaff.objects.filter(user=request.user, is_active=True).exists()


class HasStaffModulePermission(BasePermission):
    module = None
    message = 'You do not have permission to access this module.'

    def has_permission(self, request, view):
        if not IsStaffMember().has_permission(request, view):
            return False
        if self.module is None:
            return True
        staff = (
            RestaurantStaff.objects.filter(user=request.user, is_active=True)
            .select_related('restaurant')
            .first()
        )
        if staff is None:
            return False
        return bool(staff.get_permissions().get(self.module))


class HasOrdersPermission(HasStaffModulePermission):
    module = 'orders'


class HasMenuPermission(HasStaffModulePermission):
    module = 'menu'


class HasTablesPermission(HasStaffModulePermission):
    module = 'tables'


class HasReservationsPermission(HasStaffModulePermission):
    module = 'reservations'


class HasTakeawayPermission(HasStaffModulePermission):
    module = 'takeaway'


class HasPosPermission(HasStaffModulePermission):
    module = 'pos'


class HasKdsPermission(HasStaffModulePermission):
    module = 'kds'
