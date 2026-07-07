from django.urls import re_path

from rb.consumers import BranchOrderStatusConsumer, OrderStatusConsumer, SupportTicketChatConsumer

websocket_urlpatterns = [
    re_path(r'ws/orders/(?P<order_id>\d+)/$', OrderStatusConsumer.as_asgi()),
    re_path(r'ws/branches/(?P<branch_id>\d+)/orders/$', BranchOrderStatusConsumer.as_asgi()),
    re_path(r'ws/support-tickets/(?P<ticket_id>\d+)/$', SupportTicketChatConsumer.as_asgi()),
]
