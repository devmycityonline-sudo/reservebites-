import json

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncWebsocketConsumer
from django.contrib.auth.models import AnonymousUser

from rb.kds_realtime import branch_kds_group_name
from rb.order_models import Order


@database_sync_to_async
def _user_owns_order(user_id, order_id):
    return Order.objects.filter(pk=order_id, user_id=user_id).exists()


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

    async def kds_branch_update(self, event):
        await self.send(text_data=json.dumps(event['payload']))
