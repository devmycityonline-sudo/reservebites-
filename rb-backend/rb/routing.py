from django.urls import re_path

from rb.consumers import (
    BranchKdsConsumer,
    BranchOrderStatusConsumer,
    OrderStatusConsumer,
    StaffPersonalConsumer,
    SupportTicketChatConsumer,
)

websocket_urlpatterns = [
    re_path(r'ws/orders/(?P<order_id>\d+)/$', OrderStatusConsumer.as_asgi()),
    re_path(r'ws/branches/(?P<branch_id>\d+)/orders/$', BranchOrderStatusConsumer.as_asgi()),
    re_path(r'ws/support-tickets/(?P<ticket_id>\d+)/$', SupportTicketChatConsumer.as_asgi()),
    re_path(
        r'ws/restaurants/(?P<restaurant_id>\d+)/branches/(?P<branch_id>\d+)/kds/$',
        BranchKdsConsumer.as_asgi(),
    ),
    re_path(r'ws/staff/me/$', StaffPersonalConsumer.as_asgi()),
]
