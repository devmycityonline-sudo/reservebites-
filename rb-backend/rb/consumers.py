import json

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncWebsocketConsumer
from django.contrib.auth.models import AnonymousUser

from rb.order_models import Order


@database_sync_to_async
def _user_owns_order(user_id, order_id):
    return Order.objects.filter(pk=order_id, user_id=user_id).exists()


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
