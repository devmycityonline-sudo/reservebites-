from django.contrib import admin

from chatbot.models import ChatbotFAQ, ChatMessage, ChatSession, SupportTicket


@admin.register(ChatbotFAQ)
class ChatbotFAQAdmin(admin.ModelAdmin):
    list_display = ('id', 'category', 'question', 'is_active', 'source', 'updated_at')
    list_filter = ('category', 'is_active', 'source')
    search_fields = ('question', 'answer', 'keywords')


@admin.register(ChatSession)
class ChatSessionAdmin(admin.ModelAdmin):
    list_display = ('id', 'owner', 'status', 'started_at', 'last_activity_at')
    list_filter = ('status',)


@admin.register(ChatMessage)
class ChatMessageAdmin(admin.ModelAdmin):
    list_display = ('id', 'session', 'sender', 'created_at')
    list_filter = ('sender',)


@admin.register(SupportTicket)
class SupportTicketAdmin(admin.ModelAdmin):
    list_display = ('id', 'subject', 'owner', 'status', 'priority', 'created_at')
    list_filter = ('status', 'priority')
