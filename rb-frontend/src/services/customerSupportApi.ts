import api from '@/lib/axios';
import type { SupportTicketCategory } from '@/lib/supportTicketCategories';

export type CustomerSupportTicket = {
  id: number;
  ticket_number: string;
  subject: string;
  category: SupportTicketCategory | '';
  category_label: string;
  status: string;
  order_id: number | null;
  order_number: string | null;
  restaurant_name: string | null;
  due_at: string | null;
  created_at: string;
  updated_at: string;
};

export type CustomerSupportTicketDetail = CustomerSupportTicket & {
  order_total: string | null;
  messages: Array<{
    id: number;
    sender_name: string;
    is_staff: boolean;
    message: string;
    created_at: string;
  }>;
};

export const customerSupportApi = {
  list: () => api.get<{ results: CustomerSupportTicket[] }>('/api/customer/support/tickets/'),

  detail: (id: number) => api.get<CustomerSupportTicketDetail>(`/api/customer/support/tickets/${id}/`),

  create: (payload: {
    order_id: number;
    category: SupportTicketCategory;
    description: string;
  }) => api.post<CustomerSupportTicketDetail>('/api/customer/support/tickets/', payload),

  reply: (id: number, message: string) =>
    api.post<CustomerSupportTicketDetail['messages'][number]>(
      `/api/customer/support/tickets/${id}/reply/`,
      { message },
    ),
};
