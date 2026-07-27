import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import { ChevronDown, History, Loader2, MessageSquareText, Star, Ticket } from 'lucide-react';
import { toast } from 'sonner';

import ChatBotAvatar from '@/components/chatbot/ChatBotAvatar';
import AdminPanelLayout from '@/components/panel/AdminPanelLayout';
import StatusPill from '@/components/panel/StatusPill';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import {
  chatbotApi,
  type ChatMessageDTO,
  type ChatSessionDTO,
  type ChatbotSupportTicket,
} from '@/services/chatbotApi';

const statusTone = (status: string) => {
  if (status === 'resolved' || status === 'closed' || status === 'bot_handled') return 'green';
  if (status === 'open' || status === 'escalated') return 'red';
  return 'amber';
};

const isTicketSystemNote = (message: string) =>
  /forwarded to (our )?support team/i.test(message) && /ticket\s*#?\d+/i.test(message);

type ThreadKind = 'support' | 'faq' | 'system';

function classifyMessage(m: ChatMessageDTO): ThreadKind {
  if (m.sender === 'admin' || m.sender === 'owner') return 'support';
  if (m.sender === 'bot' && isTicketSystemNote(m.message)) return 'system';
  return 'faq';
}

const AdminThreadBubble = ({ message }: { message: ChatMessageDTO }) => {
  const kind = classifyMessage(message);
  const isOwner = message.sender === 'owner';
  const isAdmin = message.sender === 'admin';
  const isSystem = kind === 'system';

  if (isSystem) {
    return (
      <div className="flex justify-center py-1">
        <span className="rounded-full bg-amber-100 px-3 py-1 text-[11px] font-medium text-amber-900">
          {message.message}
        </span>
      </div>
    );
  }

  return (
    <div className={cn('flex w-full gap-2', isOwner ? 'justify-end' : 'justify-start')}>
      {!isOwner ? (
        isAdmin ? (
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-800 text-[10px] font-bold text-white">
            You
          </div>
        ) : (
          <ChatBotAvatar size="sm" className="mt-0.5 rounded-xl" />
        )
      ) : null}
      <div
        className={cn(
          'max-w-[72%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed shadow-sm',
          isOwner && 'rounded-br-md bg-[#f05a28] text-white',
          isAdmin && 'rounded-bl-md border border-orange-200 bg-orange-50 text-slate-900',
          !isOwner && !isAdmin && 'rounded-bl-md border border-slate-200 bg-white text-slate-800',
        )}
      >
        <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide opacity-70">
          {isOwner ? 'Restaurant owner' : isAdmin ? 'Support (you)' : 'BiteBot FAQ'}
        </p>
        <p className="whitespace-pre-wrap break-words">{message.message}</p>
        <p className={cn('mt-1.5 text-[10px]', isOwner ? 'text-white/70' : 'text-slate-400')}>
          {new Date(message.created_at).toLocaleString([], {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          })}
        </p>
      </div>
    </div>
  );
};

const AdminOwnerChatbotTickets = () => {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'tickets' | 'chats' | 'ratings'>('tickets');
  const [statusFilter, setStatusFilter] = useState('open');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [reply, setReply] = useState('');
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [showFaqContext, setShowFaqContext] = useState(false);

  const ticketsQuery = useQuery({
    queryKey: ['chatbot-admin-tickets', statusFilter, priorityFilter, search],
    queryFn: () =>
      chatbotApi.adminTickets({
        status: statusFilter === 'all' ? undefined : statusFilter,
        priority: priorityFilter === 'all' ? undefined : priorityFilter,
        search: search.trim() || undefined,
      }),
    enabled: tab === 'tickets',
  });

  const sessionsQuery = useQuery({
    queryKey: ['chatbot-admin-sessions', search],
    queryFn: () => chatbotApi.adminSessions({ search: search.trim() || undefined }),
    enabled: tab === 'chats',
  });

  const feedbackQuery = useQuery({
    queryKey: ['chatbot-admin-feedback-stats'],
    queryFn: () => chatbotApi.adminFeedbackStats(),
    enabled: tab === 'ratings',
  });

  const detailQuery = useQuery({
    queryKey: ['chatbot-admin-ticket', selectedId],
    queryFn: () => chatbotApi.adminTicketDetail(selectedId!),
    enabled: tab === 'tickets' && selectedId != null,
  });

  const sessionDetailQuery = useQuery({
    queryKey: ['chatbot-admin-session', selectedSessionId],
    queryFn: () => chatbotApi.adminSessionDetail(selectedSessionId!),
    enabled: tab === 'chats' && selectedSessionId != null,
  });

  const replyMutation = useMutation({
    mutationFn: () => chatbotApi.adminTicketReply(selectedId!, reply.trim()),
    onSuccess: () => {
      setReply('');
      void queryClient.invalidateQueries({ queryKey: ['chatbot-admin-ticket', selectedId] });
      void queryClient.invalidateQueries({ queryKey: ['chatbot-admin-tickets'] });
      toast.success('Reply sent');
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const resolveMutation = useMutation({
    mutationFn: () =>
      chatbotApi.adminTicketResolve(selectedId!, {
        resolution_notes: resolutionNotes || reply,
      }),
    onSuccess: () => {
      toast.success('Ticket resolved');
      setResolutionNotes('');
      void queryClient.invalidateQueries({ queryKey: ['chatbot-admin-ticket', selectedId] });
      void queryClient.invalidateQueries({ queryKey: ['chatbot-admin-tickets'] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const tickets = ticketsQuery.data?.results ?? [];
  const sessions = sessionsQuery.data?.results ?? [];
  const selected: ChatbotSupportTicket | undefined = detailQuery.data;
  const selectedSession = sessionDetailQuery.data;

  const threadMessages = useMemo(() => {
    const msgs = selected?.messages ?? selectedSession?.messages ?? [];
    return {
      support: msgs.filter((m) => classifyMessage(m) !== 'faq'),
      faq: msgs.filter((m) => classifyMessage(m) === 'faq'),
    };
  }, [selected?.messages, selectedSession?.messages]);

  const emptyTickets = !ticketsQuery.isLoading && tickets.length === 0;
  const emptySessions = !sessionsQuery.isLoading && sessions.length === 0;

  return (
    <AdminPanelLayout>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <ChatBotAvatar size="md" interactive />
          <div>
            <h1 className="text-lg font-semibold text-slate-900">Owner chatbot</h1>
            <p className="text-sm text-slate-500">Tickets needing a human reply, plus full past chats</p>
          </div>
        </div>
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
          <button
            type="button"
            onClick={() => {
              setTab('tickets');
              setSelectedSessionId(null);
            }}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors duration-150',
              tab === 'tickets' ? 'bg-orange-50 text-orange-800' : 'text-slate-600 hover:bg-slate-50',
            )}
          >
            <Ticket className="h-4 w-4" />
            Tickets
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('chats');
              setSelectedId(null);
            }}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors duration-150',
              tab === 'chats' ? 'bg-orange-50 text-orange-800' : 'text-slate-600 hover:bg-slate-50',
            )}
          >
            <History className="h-4 w-4" />
            Past chats
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('ratings');
              setSelectedId(null);
              setSelectedSessionId(null);
            }}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors duration-150',
              tab === 'ratings' ? 'bg-orange-50 text-orange-800' : 'text-slate-600 hover:bg-slate-50',
            )}
          >
            <Star className="h-4 w-4" />
            Ratings
          </button>
        </div>
      </div>

      {tab === 'ratings' ? (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div>
            <h2 className="text-base font-semibold text-slate-900">FAQ answer ratings</h2>
            <p className="mt-1 text-sm text-slate-500">
              Read-only quality signal — use low-rated queries to improve{' '}
              <code className="rounded bg-slate-100 px-1 text-xs">faq_seed_data.py</code>, then
              re-seed. This screen is not editable.
            </p>
          </div>

          {feedbackQuery.isLoading ? (
            <div className="flex justify-center py-16">
              <Loader2 className="h-6 w-6 animate-spin text-orange-500" />
            </div>
          ) : feedbackQuery.data ? (
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-100 bg-slate-50 px-4 py-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    Average rating
                  </p>
                  <p className="mt-1 flex items-center gap-1.5 text-2xl font-semibold text-slate-900">
                    {feedbackQuery.data.average_rating != null
                      ? feedbackQuery.data.average_rating.toFixed(2)
                      : '—'}
                    <Star className="h-5 w-5 fill-amber-400 text-amber-400" />
                  </p>
                </div>
                <div className="rounded-xl border border-slate-100 bg-slate-50 px-4 py-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    Total ratings
                  </p>
                  <p className="mt-1 text-2xl font-semibold text-slate-900">
                    {feedbackQuery.data.total_ratings}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-100 bg-slate-50 px-4 py-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    Answered, unrated
                  </p>
                  <p className="mt-1 text-2xl font-semibold text-slate-900">
                    {feedbackQuery.data.answered_unrated_count}
                  </p>
                </div>
              </div>

              <div>
                <p className="mb-2 text-sm font-semibold text-slate-800">1–5 star distribution</p>
                <div className="space-y-2">
                  {[5, 4, 3, 2, 1].map((star) => {
                    const count = feedbackQuery.data.distribution[String(star)] ?? 0;
                    const total = Math.max(feedbackQuery.data.total_ratings, 1);
                    const pct = Math.round((count / total) * 100);
                    return (
                      <div key={star} className="flex items-center gap-3">
                        <span className="w-8 text-xs font-medium text-slate-600">{star}★</span>
                        <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-amber-400 transition-all duration-300"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="w-16 text-right text-xs text-slate-500">
                          {count} ({pct}%)
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="mb-2 text-sm font-semibold text-slate-800">
                  Recent low-rated queries (1–2★)
                </p>
                {feedbackQuery.data.recent_low_rated.length === 0 ? (
                  <p className="rounded-xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
                    No low ratings yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {feedbackQuery.data.recent_low_rated.map((row) => (
                      <div
                        key={row.message_id}
                        className="rounded-xl border border-slate-100 bg-slate-50/80 px-3.5 py-3"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-0.5 text-sm font-semibold text-amber-700">
                            {row.star_rating}
                            <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                          </span>
                          <span className="text-xs text-slate-500">{row.owner_name}</span>
                          <span className="text-[11px] text-slate-400">
                            {formatDistanceToNow(new Date(row.created_at), { addSuffix: true })}
                          </span>
                        </div>
                        <p className="mt-1.5 text-sm font-medium text-slate-900">
                          {row.owner_question || '—'}
                        </p>
                        {row.faq_question ? (
                          <p className="mt-1 text-xs text-slate-500">
                            Matched FAQ: {row.faq_question}
                          </p>
                        ) : null}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <p className="py-8 text-center text-sm text-slate-500">Could not load ratings.</p>
          )}
        </section>
      ) : (
      <div className="grid gap-4 lg:grid-cols-[360px_1fr]">
        <section className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
          <div className="mb-3 space-y-2">
            <Input
              placeholder={tab === 'tickets' ? 'Search subject or owner…' : 'Search owner or branch…'}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9 rounded-xl"
            />
            {tab === 'tickets' ? (
              <div className="grid grid-cols-2 gap-2">
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="h-9 rounded-xl">
                    <SelectValue placeholder="Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All status</SelectItem>
                    <SelectItem value="open">Open</SelectItem>
                    <SelectItem value="in_progress">In progress</SelectItem>
                    <SelectItem value="resolved">Resolved</SelectItem>
                    <SelectItem value="closed">Closed</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={priorityFilter} onValueChange={setPriorityFilter}>
                  <SelectTrigger className="h-9 rounded-xl">
                    <SelectValue placeholder="Priority" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All priority</SelectItem>
                    <SelectItem value="low">Low</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="high">High</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            ) : null}
          </div>

          <div className="max-h-[70vh] space-y-1.5 overflow-y-auto">
            {tab === 'tickets' ? (
              <>
                {ticketsQuery.isLoading ? (
                  <div className="space-y-2 p-2">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <div key={i} className="h-16 animate-pulse rounded-xl bg-slate-100" />
                    ))}
                  </div>
                ) : null}
                {emptyTickets ? (
                  <p className="px-2 py-8 text-center text-sm text-slate-500">No tickets found.</p>
                ) : null}
                {tickets.map((ticket) => (
                  <button
                    key={ticket.id}
                    type="button"
                    onClick={() => setSelectedId(ticket.id)}
                    className={cn(
                      'w-full rounded-xl border px-3 py-2.5 text-left transition-colors duration-150',
                      selectedId === ticket.id
                        ? 'border-orange-300 bg-orange-50'
                        : 'border-slate-100 bg-white hover:bg-slate-50',
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="line-clamp-2 text-sm font-semibold text-slate-900">
                        #{ticket.id} · {ticket.subject}
                      </p>
                      <StatusPill tone={statusTone(ticket.status)}>{ticket.status}</StatusPill>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {ticket.owner_name || ticket.owner_email}
                      {ticket.branch_name ? ` · ${ticket.branch_name}` : ''}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {formatDistanceToNow(new Date(ticket.created_at), { addSuffix: true })}
                    </p>
                  </button>
                ))}
              </>
            ) : (
              <>
                {sessionsQuery.isLoading ? (
                  <div className="space-y-2 p-2">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <div key={i} className="h-16 animate-pulse rounded-xl bg-slate-100" />
                    ))}
                  </div>
                ) : null}
                {emptySessions ? (
                  <p className="px-2 py-8 text-center text-sm text-slate-500">No past chats yet.</p>
                ) : null}
                {sessions.map((session: ChatSessionDTO) => (
                  <button
                    key={session.id}
                    type="button"
                    onClick={() => setSelectedSessionId(session.id)}
                    className={cn(
                      'w-full rounded-xl border px-3 py-2.5 text-left transition-colors duration-150',
                      selectedSessionId === session.id
                        ? 'border-orange-300 bg-orange-50'
                        : 'border-slate-100 bg-white hover:bg-slate-50',
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="line-clamp-2 text-sm font-semibold text-slate-900">
                        {session.owner_name || session.owner_email || 'Owner'}
                      </p>
                      <StatusPill tone={statusTone(session.status)}>{session.status}</StatusPill>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-slate-500">
                      {session.last_message?.message || 'No messages'}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {session.message_count ?? 0} msgs
                      {session.open_ticket_id ? ` · Ticket #${session.open_ticket_id}` : ''}
                      {' · '}
                      {formatDistanceToNow(new Date(session.last_activity_at), { addSuffix: true })}
                    </p>
                  </button>
                ))}
              </>
            )}
          </div>
        </section>

        <section className="flex min-h-[520px] flex-col rounded-2xl border border-slate-200 bg-white shadow-sm">
          {tab === 'tickets' && !selectedId ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 text-center text-sm text-slate-500">
              <MessageSquareText className="h-8 w-8 text-slate-300" />
              Select a ticket to reply as support.
            </div>
          ) : null}

          {tab === 'chats' && !selectedSessionId ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 text-center text-sm text-slate-500">
              <History className="h-8 w-8 text-slate-300" />
              Select a past chat to review the full BiteBot conversation.
            </div>
          ) : null}

          {(tab === 'tickets' && detailQuery.isLoading) ||
          (tab === 'chats' && sessionDetailQuery.isLoading) ? (
            <div className="flex flex-1 items-center justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-orange-500" />
            </div>
          ) : null}

          {tab === 'tickets' && selected ? (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="border-b border-slate-100 px-4 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-semibold text-slate-900">Ticket #{selected.id}</h2>
                  <StatusPill tone={statusTone(selected.status)}>{selected.status}</StatusPill>
                  <StatusPill tone="amber">{selected.priority}</StatusPill>
                </div>
                <p className="mt-1 text-sm font-medium text-slate-800">{selected.subject}</p>
                <p className="text-xs text-slate-500">
                  {selected.owner_name} · {selected.owner_email}
                  {selected.branch_name ? ` · ${selected.branch_name}` : ''}
                </p>
                <p className="mt-2 rounded-lg bg-sky-50 px-2.5 py-1.5 text-[11px] text-sky-900">
                  Reply below as <strong>Support</strong>. BiteBot FAQ answers are folded under “Bot
                  context” so they don’t look like your messages.
                </p>
              </div>

              <div className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-[linear-gradient(180deg,#fffaf7_0%,#f8fafc_100%)] px-4 py-4">
                <p className="text-center text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  Support thread
                </p>
                {threadMessages.support.map((m) => (
                  <AdminThreadBubble key={m.id} message={m} />
                ))}

                {threadMessages.faq.length > 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-white/80">
                    <button
                      type="button"
                      onClick={() => setShowFaqContext((v) => !v)}
                      className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50"
                    >
                      <span>Bot FAQ context ({threadMessages.faq.length})</span>
                      <ChevronDown
                        className={cn(
                          'h-4 w-4 transition-transform duration-150',
                          showFaqContext && 'rotate-180',
                        )}
                      />
                    </button>
                    {showFaqContext ? (
                      <div className="space-y-3 border-t border-slate-100 px-3 py-3">
                        {threadMessages.faq.map((m) => (
                          <AdminThreadBubble key={m.id} message={m} />
                        ))}
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>

              {selected.status !== 'resolved' && selected.status !== 'closed' ? (
                <div className="space-y-3 border-t border-slate-100 bg-white px-4 py-3">
                  <Textarea
                    value={reply}
                    onChange={(e) => setReply(e.target.value)}
                    placeholder="Write your support reply to the owner…"
                    rows={3}
                    className="rounded-xl"
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button
                      className="rounded-xl"
                      disabled={!reply.trim() || replyMutation.isPending}
                      onClick={() => replyMutation.mutate()}
                    >
                      {replyMutation.isPending ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : null}
                      Send reply
                    </Button>
                  </div>
                  <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <Label htmlFor="resolution-notes">Resolve & close</Label>
                    <Textarea
                      id="resolution-notes"
                      value={resolutionNotes}
                      onChange={(e) => setResolutionNotes(e.target.value)}
                      placeholder="Resolution notes (optional)"
                      rows={2}
                      className="rounded-xl bg-white"
                    />
                    <Button
                      variant="outline"
                      className="rounded-xl"
                      disabled={resolveMutation.isPending}
                      onClick={() => resolveMutation.mutate()}
                    >
                      {resolveMutation.isPending ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : null}
                      Resolve ticket
                    </Button>
                  </div>
                </div>
              ) : (
                <p className="m-4 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                  Resolved
                  {selected.resolved_at
                    ? ` · ${new Date(selected.resolved_at).toLocaleString()}`
                    : ''}
                </p>
              )}
            </div>
          ) : null}

          {tab === 'chats' && selectedSession ? (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="border-b border-slate-100 px-4 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-semibold text-slate-900">
                    {selectedSession.session.owner_name || selectedSession.session.owner_email}
                  </h2>
                  <StatusPill tone={statusTone(selectedSession.session.status)}>
                    {selectedSession.session.status}
                  </StatusPill>
                  {selectedSession.open_ticket_id ? (
                    <button
                      type="button"
                      className="text-xs font-semibold text-orange-700 underline-offset-2 hover:underline"
                      onClick={() => {
                        setTab('tickets');
                        setSelectedId(selectedSession.open_ticket_id);
                        setSelectedSessionId(null);
                      }}
                    >
                      Open ticket #{selectedSession.open_ticket_id}
                    </button>
                  ) : null}
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Full BiteBot session · {selectedSession.messages.length} messages
                  {selectedSession.session.branch_name
                    ? ` · ${selectedSession.session.branch_name}`
                    : ''}
                </p>
              </div>
              <div className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-[linear-gradient(180deg,#fffaf7_0%,#f8fafc_100%)] px-4 py-4">
                {selectedSession.messages.map((m) => (
                  <AdminThreadBubble key={m.id} message={m} />
                ))}
              </div>
            </div>
          ) : null}
        </section>
      </div>
      )}
    </AdminPanelLayout>
  );
};

export default AdminOwnerChatbotTickets;
