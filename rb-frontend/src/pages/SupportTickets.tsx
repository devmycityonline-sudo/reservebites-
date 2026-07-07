import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { Headset, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import AppLayout from '@/components/layout/AppLayout';
import PageContainer from '@/components/layout/PageContainer';
import StatusPill from '@/components/panel/StatusPill';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useSupportTicketLiveUpdates } from '@/hooks/useSupportTicketLiveUpdates';
import type { SupportTicketWsPayload } from '@/lib/supportTicketWebSocket';
import {
  customerSupportApi,
  type CustomerSupportTicket,
  type CustomerSupportTicketDetail,
} from '@/services/customerSupportApi';

const statusTone = (status: string) => {
  if (status === 'resolved' || status === 'closed') return 'green' as const;
  if (status === 'open') return 'red' as const;
  return 'amber' as const;
};

const appendMessage = (
  ticket: CustomerSupportTicketDetail,
  message: CustomerSupportTicketDetail['messages'][number],
): CustomerSupportTicketDetail => {
  if (ticket.messages.some((row) => row.id === message.id)) return ticket;
  return { ...ticket, messages: [...ticket.messages, message] };
};

const SupportTickets = () => {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [reply, setReply] = useState('');

  const ticketsQuery = useQuery({
    queryKey: ['customer-support-tickets'],
    queryFn: async () => {
      const { data } = await customerSupportApi.list();
      return data.results;
    },
  });

  const tickets = ticketsQuery.data ?? [];

  useEffect(() => {
    if (selectedId == null && tickets.length > 0) {
      setSelectedId(tickets[0].id);
    }
  }, [selectedId, tickets]);

  const handleLiveEvent = useCallback(
    (payload: SupportTicketWsPayload) => {
      if (selectedId == null || payload.ticket_id !== selectedId) return;

      queryClient.setQueryData<CustomerSupportTicketDetail>(
        ['customer-support-ticket', selectedId],
        (current) => {
          if (!current) return current;
          if (payload.type === 'ticket.status_update') {
            return { ...current, status: payload.status, updated_at: payload.updated_at ?? current.updated_at };
          }
          return appendMessage(current, {
            id: payload.message.id,
            sender_name: payload.message.sender_name,
            is_staff: payload.message.is_staff,
            message: payload.message.message,
            created_at: payload.message.created_at ?? new Date().toISOString(),
          });
        },
      );
      void queryClient.invalidateQueries({ queryKey: ['customer-support-tickets'] });
    },
    [queryClient, selectedId],
  );

  useSupportTicketLiveUpdates({
    ticketId: selectedId,
    enabled: selectedId != null,
    pollIntervalMs: 10_000,
    onEvent: handleLiveEvent,
    onPoll: () => {
      if (selectedId != null) {
        void queryClient.invalidateQueries({ queryKey: ['customer-support-ticket', selectedId] });
      }
    },
  });

  const detailQuery = useQuery({
    queryKey: ['customer-support-ticket', selectedId],
    queryFn: async () => {
      const { data } = await customerSupportApi.detail(selectedId!);
      return data;
    },
    enabled: selectedId != null,
    retry: 1,
  });

  const replyMutation = useMutation({
    mutationFn: (message: string) => customerSupportApi.reply(selectedId!, message),
    onSuccess: (res) => {
      setReply('');
      queryClient.setQueryData<CustomerSupportTicketDetail>(
        ['customer-support-ticket', selectedId],
        (current) => (current ? appendMessage(current, res.data) : current),
      );
      void queryClient.invalidateQueries({ queryKey: ['customer-support-tickets'] });
    },
    onError: (err: unknown) => {
      const message =
        err && typeof err === 'object' && 'response' in err
          ? String((err as { response?: { data?: { detail?: string } } }).response?.data?.detail ?? '')
          : '';
      toast.error(message || 'Could not send your message');
    },
  });

  const ticket = detailQuery.data;
  const canReply = ticket != null && ticket.status !== 'closed';
  const showDetailLoading = selectedId != null && detailQuery.isFetching && !ticket;
  const showDetailError = selectedId != null && detailQuery.isError;

  const renderDetailPanel = () => {
    if (selectedId == null) {
      return (
        <div className="flex min-h-[240px] items-center justify-center text-sm text-muted-foreground">
          Select a ticket to view the conversation.
        </div>
      );
    }

    if (showDetailLoading) {
      return (
        <div className="flex min-h-[240px] items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      );
    }

    if (showDetailError) {
      return (
        <div className="flex min-h-[240px] flex-col items-center justify-center gap-3 text-center">
          <p className="text-sm text-muted-foreground">Could not load this ticket. Please try again.</p>
          <Button type="button" variant="outline" onClick={() => void detailQuery.refetch()}>
            Retry
          </Button>
        </div>
      );
    }

    if (!ticket) {
      return (
        <div className="flex min-h-[240px] items-center justify-center text-sm text-muted-foreground">
          Ticket not found.
        </div>
      );
    }

    return (
      <div className="space-y-4">
        <div>
          <h2 className="text-lg font-bold">{ticket.ticket_number}</h2>
          <p className="text-sm text-muted-foreground">{ticket.subject}</p>
          <div className="mt-2">
            <StatusPill label={ticket.status.replace('_', ' ')} tone={statusTone(ticket.status)} />
          </div>
        </div>

        {ticket.order_number ? (
          <div className="rounded-xl bg-muted/40 p-3 text-sm">
            <p className="font-medium">{ticket.restaurant_name}</p>
            <p>Order #{ticket.order_number}</p>
            {ticket.order_total ? <p>Total: ₹{parseFloat(ticket.order_total).toFixed(0)}</p> : null}
          </div>
        ) : null}

        <div className="max-h-72 space-y-2 overflow-y-auto">
          <p className="text-sm font-semibold">Conversation</p>
          {(ticket.messages ?? []).map((msg) => (
            <div
              key={msg.id}
              className={`rounded-xl p-3 text-sm ${
                msg.is_staff ? 'bg-orange-50 text-orange-900' : 'bg-muted/50'
              }`}
            >
              <p className="text-xs font-semibold">
                {msg.is_staff ? 'Support team' : msg.sender_name}
              </p>
              <p className="mt-1">{msg.message}</p>
              <p className="mt-1 text-[10px] text-muted-foreground">
                {format(new Date(msg.created_at), 'MMM d, h:mm a')}
              </p>
            </div>
          ))}
        </div>

        {canReply ? (
          <div className="flex gap-2">
            <Input
              placeholder="Type your message"
              value={reply}
              onChange={(e) => setReply(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && reply.trim()) {
                  replyMutation.mutate(reply.trim());
                }
              }}
            />
            <Button
              className="bg-[#f05a28] hover:bg-[#d94f21]"
              disabled={!reply.trim() || replyMutation.isPending}
              onClick={() => replyMutation.mutate(reply.trim())}
            >
              Send
            </Button>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            This ticket is closed. Open a new request from your order if you still need help.
          </p>
        )}
      </div>
    );
  };

  return (
    <AppLayout>
      <PageContainer className="max-w-3xl py-6 pb-24">
        <div className="mb-6 flex items-center gap-3">
          <Headset className="h-6 w-6 text-[#f05a28]" />
          <div>
            <h1 className="font-heading text-2xl font-bold">My Support Tickets</h1>
            <p className="text-sm text-muted-foreground">
              Chat with our support team about order issues you have reported.
            </p>
          </div>
        </div>

        {ticketsQuery.isLoading ? (
          <div className="flex min-h-[30vh] items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        ) : tickets.length === 0 ? (
          <div className="rounded-2xl border border-dashed p-10 text-center">
            <p className="font-medium">No support requests yet</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Use &quot;Need help with this order?&quot; on an order to raise an issue.
            </p>
            <Button asChild className="mt-4 bg-[#f05a28] hover:bg-[#d94f21]">
              <Link to="/orders">View my orders</Link>
            </Button>
          </div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
            <div className="space-y-3">
              {tickets.map((row: CustomerSupportTicket) => (
                <button
                  key={row.id}
                  type="button"
                  onClick={() => setSelectedId(row.id)}
                  className={`w-full rounded-2xl border p-4 text-left transition-colors ${
                    selectedId === row.id ? 'border-[#f05a28] bg-orange-50/60' : 'bg-card hover:bg-muted/30'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold">{row.ticket_number}</p>
                      <p className="text-sm text-muted-foreground">{row.category_label || row.subject}</p>
                      {row.order_number ? (
                        <p className="mt-1 text-xs text-muted-foreground">
                          {row.restaurant_name} • #{row.order_number}
                        </p>
                      ) : null}
                    </div>
                    <StatusPill label={row.status.replace('_', ' ')} tone={statusTone(row.status)} />
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Opened {format(new Date(row.created_at), 'MMM d, yyyy h:mm a')}
                  </p>
                </button>
              ))}
            </div>

            <div className="rounded-2xl border bg-card p-4">{renderDetailPanel()}</div>
          </div>
        )}
      </PageContainer>
    </AppLayout>
  );
};

export default SupportTickets;
