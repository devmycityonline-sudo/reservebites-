from django.urls import re_path

from rb.consumers import BranchKdsConsumer, OrderStatusConsumer

websocket_urlpatterns = [
    re_path(r'ws/orders/(?P<order_id>\d+)/$', OrderStatusConsumer.as_asgi()),
    re_path(
        r'ws/restaurants/(?P<restaurant_id>\d+)/branches/(?P<branch_id>\d+)/kds/$',
        BranchKdsConsumer.as_asgi(),
    ),
]
