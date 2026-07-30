import json

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncWebsocketConsumer
from django.contrib.auth.models import AnonymousUser
from django.db.models import Q

from rb.kds_realtime import branch_kds_group_name
from rb.order_models import Order
from rb.staff_realtime import staff_user_group_name


@database_sync_to_async
def _user_can_subscribe_support_ticket(user_id, ticket_id):
    from rb.admin_permissions import user_has_admin_permission
    from rb.admin_scope import support_tickets_queryset_for_admin
    from rb.models import User
    from rb.platform_models import SupportTicket

    ticket = SupportTicket.objects.filter(pk=ticket_id).first()
    if ticket is None:
        return False

    user = User.objects.filter(pk=user_id, is_active=True).first()
    if user is None:
        return False

    if ticket.user_id == user_id:
        return True

    if not user_has_admin_permission(user, 'support.manage'):
        return False

    if user.role == User.Role.SUPER_ADMIN:
        return True

    return support_tickets_queryset_for_admin(user).filter(pk=ticket_id).exists()


@database_sync_to_async
def _user_owns_order(user_id, order_id):
    return Order.objects.filter(pk=order_id, user_id=user_id).exists()


@database_sync_to_async
def _user_can_subscribe_branch_orders(user_id, branch_id):
    from rb.models import Branch, RestaurantStaff, User

    branch = Branch.objects.filter(pk=branch_id).select_related('restaurant').first()
    if branch is None:
        return False

    user = User.objects.filter(pk=user_id, is_active=True).first()
    if user is None:
        return False

    if branch.restaurant.owner_id == user.id:
        return True

    return RestaurantStaff.objects.filter(
        user_id=user_id,
        restaurant_id=branch.restaurant_id,
        is_active=True,
    ).filter(Q(branch_id=branch_id) | Q(branch__isnull=True)).exists()


@database_sync_to_async
def _user_has_branch_kds_access(user_id, restaurant_id, branch_id):
    from rb.models import User
    from rb.restaurant_permissions import staff_has_module_for_branch, user_has_branch_access, user_owns_branch

    try:
        user = User.objects.get(pk=user_id, is_active=True)
    except User.DoesNotExist:
        return False
    if not user_has_branch_access(user, restaurant_id, branch_id):
        return False
    if user_owns_branch(user, restaurant_id, branch_id):
        return True
    return (
        staff_has_module_for_branch(user, restaurant_id, branch_id, 'kds')
        or staff_has_module_for_branch(user, restaurant_id, branch_id, 'menu')
    )


class OrderStatusConsumer(AsyncWebsocketConsumer):
    """Subscribe to real-time status updates for a single order."""

    async def connect(self):
        user = self.scope.get('user')
        if not user or isinstance(user, AnonymousUser) or not user.is_authenticated:
            await self.close(code=4001)
            return

        try:
            self.order_id = int(self.scope['url_route']['kwargs']['order_id'])
        except (KeyError, TypeError, ValueError):
            await self.close(code=4000)
            return

        if not await _user_owns_order(user.id, self.order_id):
            await self.close(code=4003)
            return

        self.group_name = f'order_{self.order_id}'
        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()

    async def disconnect(self, close_code):
        if hasattr(self, 'group_name'):
            await self.channel_layer.group_discard(self.group_name, self.channel_name)

    async def order_status_update(self, event):
        await self.send(text_data=json.dumps(event['payload']))


class BranchOrderStatusConsumer(AsyncWebsocketConsumer):
    """Subscribe to branch-wide order status updates for owner/KDS screens."""

    async def connect(self):
        user = self.scope.get('user')
        if not user or isinstance(user, AnonymousUser) or not user.is_authenticated:
            await self.close(code=4001)
            return

        try:
            self.branch_id = int(self.scope['url_route']['kwargs']['branch_id'])
        except (KeyError, TypeError, ValueError):
            await self.close(code=4000)
            return

        if not await _user_can_subscribe_branch_orders(user.id, self.branch_id):
            await self.close(code=4003)
            return

        self.group_name = f'branch_{self.branch_id}'
        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()

    async def disconnect(self, close_code):
        if hasattr(self, 'group_name'):
            await self.channel_layer.group_discard(self.group_name, self.channel_name)

    async def order_status_update(self, event):
        await self.send(text_data=json.dumps(event['payload']))


class BranchKdsConsumer(AsyncWebsocketConsumer):
    """Subscribe to branch-level KDS / live-order board updates."""

    async def connect(self):
        user = self.scope.get('user')
        if not user or isinstance(user, AnonymousUser) or not user.is_authenticated:
            await self.close(code=4001)
            return

        try:
            self.restaurant_id = int(self.scope['url_route']['kwargs']['restaurant_id'])
            self.branch_id = int(self.scope['url_route']['kwargs']['branch_id'])
        except (KeyError, TypeError, ValueError):
            await self.close(code=4000)
            return

        if not await _user_has_branch_kds_access(user.id, self.restaurant_id, self.branch_id):
            await self.close(code=4003)
            return

        from asgiref.sync import sync_to_async

        from rb.models import Branch
        from rb.saas_device_entitlements import (
            active_device_session_count,
            device_capacity_error_message,
            get_branch_device_total,
            session_metadata_for_user,
            try_acquire_device_session,
        )

        branch = await sync_to_async(Branch.objects.select_related('restaurant').get)(id=self.branch_id)
        allowed = await sync_to_async(get_branch_device_total)(branch, 'kds')
        metadata = await sync_to_async(session_metadata_for_user)(user, role='kds')
        ok, err = await sync_to_async(try_acquire_device_session)(
            self.branch_id,
            'kds',
            self.channel_name,
            allowed,
            metadata=metadata,
        )
        if not ok:
            in_use = await sync_to_async(active_device_session_count)(self.branch_id, 'kds')
            reason = err or device_capacity_error_message('kds', in_use=in_use, capacity=allowed)
            await self.close(code=4004, reason=reason[:123])
            return

        self._kds_session_released = False

        self.group_name = branch_kds_group_name(
            restaurant_id=self.restaurant_id,
            branch_id=self.branch_id,
        )
        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()

        from rb.kds_aggregation_service import get_active_aggregate_groups
        from rb.kds_realtime import build_kds_branch_payload

        aggregates = await database_sync_to_async(get_active_aggregate_groups)(
            branch_id=self.branch_id,
        )
        snapshot = build_kds_branch_payload(
            event='snapshot',
            restaurant_id=self.restaurant_id,
            branch_id=self.branch_id,
            aggregates=aggregates,
        )
        await self.send(text_data=json.dumps(snapshot))

    async def disconnect(self, close_code):
        if hasattr(self, 'group_name'):
            await self.channel_layer.group_discard(self.group_name, self.channel_name)
        if getattr(self, 'branch_id', None) and not getattr(self, '_kds_session_released', True):
            from asgiref.sync import sync_to_async

            from rb.saas_device_entitlements import release_device_session

            await sync_to_async(release_device_session)(self.branch_id, 'kds', self.channel_name)
            self._kds_session_released = True

    async def kds_branch_update(self, event):
        await self.send(text_data=json.dumps(event['payload']))


@database_sync_to_async
def _user_can_subscribe_staff_personal(user_id):
    """Active restaurant/kitchen staff with a RestaurantStaff profile."""
    from rb.models import RestaurantStaff, User

    user = User.objects.filter(pk=user_id, is_active=True).first()
    if user is None:
        return False
    if user.role not in (User.Role.RESTAURANT_STAFF, User.Role.KITCHEN_STAFF):
        return False
    return RestaurantStaff.objects.filter(user_id=user_id, is_active=True).exists()


class StaffPersonalConsumer(AsyncWebsocketConsumer):
    """
    Per-user staff socket for shell-level alerts (Call Waiter, etc.).
    Client connects to ws/staff/me/?ticket=… once at the staff app layout.
    """

    async def connect(self):
        user = self.scope.get('user')
        if not user or isinstance(user, AnonymousUser) or not user.is_authenticated:
            await self.close(code=4001)
            return

        if not await _user_can_subscribe_staff_personal(user.id):
            await self.close(code=4003)
            return

        self.group_name = staff_user_group_name(user.id)
        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()
        await self.send(
            text_data=json.dumps(
                {
                    'type': 'staff.connected',
                    'user_id': user.id,
                }
            )
        )

    async def disconnect(self, close_code):
        if hasattr(self, 'group_name'):
            await self.channel_layer.group_discard(self.group_name, self.channel_name)

    async def staff_personal_event(self, event):
        await self.send(text_data=json.dumps(event['payload']))


class SupportTicketChatConsumer(AsyncWebsocketConsumer):
    """Subscribe to live messages and status updates for a support ticket."""

    async def connect(self):
        user = self.scope.get('user')
        if not user or isinstance(user, AnonymousUser) or not user.is_authenticated:
            await self.close(code=4001)
            return

        try:
            self.ticket_id = int(self.scope['url_route']['kwargs']['ticket_id'])
        except (KeyError, TypeError, ValueError):
            await self.close(code=4000)
            return

        if not await _user_can_subscribe_support_ticket(user.id, self.ticket_id):
            await self.close(code=4003)
            return

        self.group_name = f'support_ticket_{self.ticket_id}'
        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()

    async def disconnect(self, close_code):
        if hasattr(self, 'group_name'):
            await self.channel_layer.group_discard(self.group_name, self.channel_name)

    async def ticket_message(self, event):
        await self.send(text_data=json.dumps(event['payload']))

    async def ticket_status_update(self, event):
        await self.send(text_data=json.dumps(event['payload']))
