import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { ChevronRight, Headset, Loader2, ReceiptText, Send, Ticket } from 'lucide-react';
import { toast } from 'sonner';

import AppLayout from '@/components/layout/AppLayout';
import PageContainer from '@/components/layout/PageContainer';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { useSupportTicketLiveUpdates } from '@/hooks/useSupportTicketLiveUpdates';
import type { SupportTicketWsPayload } from '@/lib/supportTicketWebSocket';
import { cn } from '@/lib/utils';
import {
  customerSupportApi,
  type CustomerSupportTicket,
  type CustomerSupportTicketDetail,
} from '@/services/customerSupportApi';

const statusMeta = (status: string) => {
  if (status === 'resolved' || status === 'closed') {
    return { label: status.replace('_', ' '), className: 'bg-emerald-100 text-emerald-800 border-emerald-200' };
  }
  if (status === 'open') {
    return { label: 'Open', className: 'bg-rose-100 text-rose-800 border-rose-200' };
  }
  return { label: status.replace('_', ' '), className: 'bg-amber-100 text-amber-900 border-amber-200' };
};

const appendMessage = (
  ticket: CustomerSupportTicketDetail,
  message: CustomerSupportTicketDetail['messages'][number],
): CustomerSupportTicketDetail => {
  if (ticket.messages.some((row) => row.id === message.id)) return ticket;
  return { ...ticket, messages: [...ticket.messages, message] };
};

const SupportTickets = ({ embedded = false }: { embedded?: boolean }) => {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [reply, setReply] = useState('');
  const threadEndRef = useRef<HTMLDivElement>(null);
  const sheetOpen = selectedId != null;

  const ticketsQuery = useQuery({
    queryKey: ['customer-support-tickets'],
    queryFn: async () => {
      const { data } = await customerSupportApi.list();
      return data.results;
    },
  });

  const tickets = ticketsQuery.data ?? [];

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

  useEffect(() => {
    if (!sheetOpen) return;
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [ticket?.messages?.length, sheetOpen, selectedId]);

  const closeSheet = (open: boolean) => {
    if (!open) {
      setSelectedId(null);
      setReply('');
    }
  };

  const shell = (
    <>
      <div className={cn(embedded ? '' : 'min-h-[calc(100vh-4rem)] bg-slate-50')}>
        <PageContainer className={cn('max-w-3xl py-6 pb-24', embedded && 'max-w-none px-0 py-0 pb-6')}>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#f05a28] text-white">
                <Headset className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">My support tickets</h1>
                <p className="text-sm text-slate-500">Tap a ticket to open the conversation.</p>
              </div>
            </div>
            <Button asChild variant="outline" className="rounded-lg border-slate-200">
              <Link to={embedded ? '/profile?tab=orders' : '/orders'}>
                <ReceiptText className="mr-1.5 h-4 w-4" />
                My orders
              </Link>
            </Button>
          </div>

          {ticketsQuery.isLoading ? (
            <div className="flex min-h-[40vh] items-center justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-[#f05a28]" />
            </div>
          ) : tickets.length === 0 ? (
            <div className="mx-auto max-w-md rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-12 text-center">
              <Ticket className="mx-auto h-8 w-8 text-slate-300" />
              <p className="mt-3 text-base font-semibold text-slate-900">No support requests yet</p>
              <p className="mt-1 text-sm text-slate-500">
                Use “Need help with this order?” on any order to open a ticket.
              </p>
              <Button asChild className="mt-5 rounded-lg bg-[#f05a28] hover:bg-[#d94f21]">
                <Link to={embedded ? '/profile?tab=orders' : '/orders'}>Go to my orders</Link>
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="px-0.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                {tickets.length} ticket{tickets.length === 1 ? '' : 's'}
              </p>
              {tickets.map((row: CustomerSupportTicket) => {
                const status = statusMeta(row.status);
                return (
                  <button
                    key={row.id}
                    type="button"
                    onClick={() => setSelectedId(row.id)}
                    className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-orange-200 hover:bg-orange-50/40 hover:shadow-md"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-bold text-slate-900">{row.ticket_number}</p>
                        <Badge
                          className={cn(
                            'rounded-full border px-2 py-0 text-[10px] font-semibold capitalize',
                            status.className,
                          )}
                        >
                          {status.label}
                        </Badge>
                      </div>
                      <p className="mt-1 line-clamp-1 text-sm text-slate-600">
                        {row.category_label || row.subject}
                      </p>
                      {row.order_number ? (
                        <p className="mt-1 truncate text-xs text-slate-500">
                          {row.restaurant_name} · #{row.order_number}
                        </p>
                      ) : null}
                      <p className="mt-2 text-[11px] text-slate-400">
                        Opened {format(new Date(row.created_at), 'MMM d, yyyy · h:mm a')}
                      </p>
                    </div>
                    <ChevronRight className="h-5 w-5 shrink-0 text-slate-300" />
                  </button>
                );
              })}
            </div>
          )}
        </PageContainer>
      </div>

      <Sheet open={sheetOpen} onOpenChange={closeSheet}>
        <SheetContent
          side="right"
          className="flex w-full flex-col gap-0 p-0 sm:max-w-md"
        >
          {selectedId == null ? null : detailQuery.isFetching && !ticket ? (
            <div className="flex flex-1 items-center justify-center">
              <Loader2 className="h-7 w-7 animate-spin text-[#f05a28]" />
            </div>
          ) : detailQuery.isError || !ticket ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
              <p className="text-sm text-slate-500">Could not load this ticket.</p>
              <Button type="button" variant="outline" className="rounded-lg" onClick={() => void detailQuery.refetch()}>
                Retry
              </Button>
            </div>
          ) : (
            <>
              <SheetHeader className="space-y-2 border-b border-slate-200 px-4 py-4 text-left sm:px-5">
                <div className="flex flex-wrap items-center gap-2 pr-6">
                  <SheetTitle className="text-base font-bold text-slate-900">{ticket.ticket_number}</SheetTitle>
                  <Badge
                    className={cn(
                      'rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize',
                      statusMeta(ticket.status).className,
                    )}
                  >
                    {statusMeta(ticket.status).label}
                  </Badge>
                </div>
                <SheetDescription className="text-sm text-slate-600">{ticket.subject}</SheetDescription>
                {ticket.order_number ? (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm">
                    <p className="font-semibold text-slate-900">{ticket.restaurant_name}</p>
                    <p className="text-slate-600">
                      Order #{ticket.order_number}
                      {ticket.order_total ? ` · ₹${parseFloat(ticket.order_total).toFixed(0)}` : ''}
                    </p>
                  </div>
                ) : null}
              </SheetHeader>

              <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50/80 px-4 py-4 sm:px-5">
                {(ticket.messages ?? []).length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 bg-white px-4 py-10 text-center text-sm text-slate-400">
                    No messages yet. Write below to contact support.
                  </p>
                ) : (
                  (ticket.messages ?? []).map((msg) => {
                    const isMine = !msg.is_staff;
                    return (
                      <div
                        key={msg.id}
                        className={cn('flex w-full', isMine ? 'justify-end' : 'justify-start')}
                      >
                        <div
                          className={cn(
                            'max-w-[82%] rounded-2xl px-3.5 py-2.5 text-sm shadow-sm',
                            isMine
                              ? 'rounded-br-md bg-[#f05a28] text-white'
                              : 'rounded-bl-md border border-slate-200 bg-white text-slate-800',
                          )}
                        >
                          <p
                            className={cn(
                              'text-[10px] font-semibold uppercase tracking-wide',
                              isMine ? 'text-white/80' : 'text-[#f05a28]',
                            )}
                          >
                            {isMine ? 'You' : 'Support'}
                          </p>
                          <p className="mt-1 whitespace-pre-wrap leading-relaxed">{msg.message}</p>
                          <p className={cn('mt-1.5 text-[10px]', isMine ? 'text-white/70' : 'text-slate-400')}>
                            {format(new Date(msg.created_at), 'MMM d, h:mm a')}
                          </p>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={threadEndRef} />
              </div>

              <div className="border-t border-slate-200 bg-white px-4 py-3 sm:px-5">
                {canReply ? (
                  <div className="flex gap-2">
                    <Input
                      placeholder="Write a reply…"
                      value={reply}
                      autoFocus
                      className="h-10 rounded-xl border-slate-200"
                      onChange={(e) => setReply(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && reply.trim()) {
                          replyMutation.mutate(reply.trim());
                        }
                      }}
                    />
                    <Button
                      className="h-10 shrink-0 rounded-xl bg-[#f05a28] px-4 hover:bg-[#d94f21]"
                      disabled={!reply.trim() || replyMutation.isPending}
                      onClick={() => replyMutation.mutate(reply.trim())}
                    >
                      {replyMutation.isPending ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <>
                          <Send className="mr-1.5 h-4 w-4" />
                          Send
                        </>
                      )}
                    </Button>
                  </div>
                ) : (
                  <p className="rounded-xl bg-slate-50 px-3 py-3 text-center text-sm text-slate-500">
                    This ticket is closed. Raise a new request from your order if you still need help.
                  </p>
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </>
  );

  if (embedded) return shell;
  return <AppLayout>{shell}</AppLayout>;
};

export default SupportTickets;
