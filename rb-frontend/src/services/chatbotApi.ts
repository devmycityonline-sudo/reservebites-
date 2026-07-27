import api from '@/lib/axios';

type ApiEnvelope<T> = {
  success: boolean;
  data: T;
  error?: string;
  message?: string;
};

function unwrap<T>(response: { data: ApiEnvelope<T> }): T {
  if (!response?.data?.success) {
    throw new Error(String(response?.data?.error || response?.data?.message || 'Request failed'));
  }
  return response.data.data;
}

export type ChatTier = 'greeting' | 'answered' | 'escalated' | 'off_topic';

export type ChatMessageDTO = {
  id: number;
  session: string;
  sender: 'owner' | 'bot' | 'admin';
  message: string;
  matched_faq: number | null;
  confidence_score: number | null;
  used_context?: boolean;
  reply_tier?: string | null;
  star_rating?: number | null;
  created_at: string;
};

export type ChatAskResponse = {
  session_id: string;
  reply: string;
  confidence: number;
  tier: ChatTier;
  ticket_id: number | null;
  message_id: number;
  owner_message_id: number;
  category?: string | null;
  used_context?: boolean;
};

export type ChatSessionDTO = {
  id: string;
  status: string;
  branch: number | null;
  branch_name?: string | null;
  owner?: number;
  owner_name?: string;
  owner_email?: string;
  started_at: string;
  last_activity_at: string;
  message_count?: number;
  open_ticket_id?: number | null;
  last_message?: {
    id: number;
    sender: string;
    message: string;
    created_at: string;
  } | null;
};

export type ChatbotSupportTicket = {
  id: number;
  session: string;
  subject: string;
  status: string;
  priority: string;
  owner: number;
  owner_name: string;
  owner_email: string;
  branch: number | null;
  branch_name: string | null;
  assigned_admin: number | null;
  assigned_admin_name: string | null;
  category: string;
  last_message_preview: string;
  created_at: string;
  resolved_at: string | null;
  messages?: ChatMessageDTO[];
  resolution_notes?: string;
};

export const OWNER_CHAT_SESSION_KEY = 'rb_owner_chat_session';

export const chatbotApi = {
  ask: (payload: {
    message: string;
    session_id?: string | null;
    branch_id?: number | null;
    new_session?: boolean;
  }) => api.post<ApiEnvelope<ChatAskResponse>>('/api/chatbot/ask/', payload).then(unwrap),

  history: (sessionId: string) =>
    api
      .get<ApiEnvelope<{ session: { id: string; status: string }; messages: ChatMessageDTO[] }>>(
        `/api/chatbot/history/${sessionId}/`,
      )
      .then(unwrap),

  sessions: () =>
    api.get<ApiEnvelope<ChatSessionDTO[]>>('/api/chatbot/sessions/').then(unwrap),

  adminSessions: (params?: { search?: string; status?: string; page?: number }) =>
    api
      .get<ApiEnvelope<{ results: ChatSessionDTO[]; count: number; page: number; page_size: number }>>(
        '/api/chatbot/admin/sessions/',
        { params },
      )
      .then(unwrap),

  adminSessionDetail: (sessionId: string) =>
    api
      .get<
        ApiEnvelope<{
          session: ChatSessionDTO;
          messages: ChatMessageDTO[];
          open_ticket_id: number | null;
        }>
      >(`/api/chatbot/admin/sessions/${sessionId}/`)
      .then(unwrap),

  adminTickets: (params?: {
    status?: string;
    priority?: string;
    category?: string;
    search?: string;
    page?: number;
  }) =>
    api
      .get<
        ApiEnvelope<{ results: ChatbotSupportTicket[]; count: number; page: number; page_size: number }>
      >('/api/chatbot/admin/tickets/', { params })
      .then(unwrap),

  adminTicketDetail: (id: number) =>
    api.get<ApiEnvelope<ChatbotSupportTicket>>(`/api/chatbot/admin/tickets/${id}/`).then(unwrap),

  adminTicketReply: (id: number, message: string) =>
    api
      .post<ApiEnvelope<ChatMessageDTO>>(`/api/chatbot/admin/tickets/${id}/reply/`, { message })
      .then(unwrap),

  adminTicketResolve: (id: number, payload: { resolution_notes?: string }) =>
    api
      .post<ApiEnvelope<ChatbotSupportTicket>>(`/api/chatbot/admin/tickets/${id}/resolve/`, payload)
      .then(unwrap),

  raiseTicket: (payload: {
    session_id: string;
    bot_message_id?: number | null;
    owner_message_id?: number | null;
  }) =>
    api
      .post<
        ApiEnvelope<{
          session_id: string;
          ticket_id: number;
          reused: boolean;
          reply: string;
          message_id: number;
          owner_message_id: number;
          subject: string;
        }>
      >('/api/chatbot/raise-ticket/', payload)
      .then(unwrap),

  feedback: (payload: { message_id: number; star_rating: number }) =>
    api
      .post<ApiEnvelope<{ message_id: number; star_rating: number; session_id: string }>>(
        '/api/chatbot/feedback/',
        payload,
      )
      .then(unwrap),

  adminFeedbackStats: () =>
    api
      .get<
        ApiEnvelope<{
          total_ratings: number;
          average_rating: number | null;
          distribution: Record<string, number>;
          answered_unrated_count: number;
          recent_low_rated: Array<{
            message_id: number;
            star_rating: number;
            bot_reply: string;
            owner_question: string;
            faq_id: number | null;
            faq_question: string | null;
            owner_name: string;
            session_id: string;
            created_at: string;
          }>;
        }>
      >('/api/chatbot/admin/feedback-stats/')
      .then(unwrap),
};
