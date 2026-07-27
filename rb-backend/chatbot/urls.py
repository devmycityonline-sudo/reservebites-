from django.urls import path

from chatbot.views import (
    AdminChatbotFeedbackStatsView,
    AdminChatbotSessionDetailView,
    AdminChatbotSessionListView,
    AdminChatbotTicketDetailView,
    AdminChatbotTicketListView,
    AdminChatbotTicketReplyView,
    AdminChatbotTicketResolveView,
    ChatbotAskView,
    ChatbotFeedbackView,
    ChatbotHistoryView,
    ChatbotRaiseTicketView,
    ChatbotSessionListView,
)

urlpatterns = [
    path('ask/', ChatbotAskView.as_view()),
    path('feedback/', ChatbotFeedbackView.as_view()),
    path('raise-ticket/', ChatbotRaiseTicketView.as_view()),
    path('history/<uuid:session_id>/', ChatbotHistoryView.as_view()),
    path('sessions/', ChatbotSessionListView.as_view()),
    path('admin/feedback-stats/', AdminChatbotFeedbackStatsView.as_view()),
    path('admin/sessions/', AdminChatbotSessionListView.as_view()),
    path('admin/sessions/<uuid:session_id>/', AdminChatbotSessionDetailView.as_view()),
    path('admin/tickets/', AdminChatbotTicketListView.as_view()),
    path('admin/tickets/<int:ticket_id>/', AdminChatbotTicketDetailView.as_view()),
    path('admin/tickets/<int:ticket_id>/reply/', AdminChatbotTicketReplyView.as_view()),
    path('admin/tickets/<int:ticket_id>/resolve/', AdminChatbotTicketResolveView.as_view()),
]
