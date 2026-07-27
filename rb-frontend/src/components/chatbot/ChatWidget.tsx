import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { History, Minimize2, Plus, X } from 'lucide-react';
import { toast } from 'sonner';

import ChatBotAvatar from '@/components/chatbot/ChatBotAvatar';
import ChatBubble from '@/components/chatbot/ChatBubble';
import ChatInput from '@/components/chatbot/ChatInput';
import ChatSuggestions from '@/components/chatbot/ChatSuggestions';
import { useAuth } from '@/context/AuthContext';
import { useOwnerPanelContext } from '@/context/OwnerPanelContext';
import { resolveIdentity } from '@/lib/auth';
import { cn } from '@/lib/utils';
import {
  chatbotApi,
  OWNER_CHAT_SESSION_KEY,
  type ChatMessageDTO,
  type ChatSessionDTO,
  type ChatTier,
} from '@/services/chatbotApi';

type LocalMessage = {
  id: string;
  sender: 'owner' | 'bot' | 'admin';
  message: string;
  created_at?: string;
  ticket_id?: number | null;
  tier?: ChatTier | null;
  reply_tier?: string | null;
  star_rating?: number | null;
  matched_faq?: number | null;
  confidence_score?: number | null;
};

const isRateableAnswer = (m: LocalMessage) =>
  m.sender === 'bot' &&
  (m.tier === 'answered' || m.reply_tier === 'answered' || m.star_rating != null);

const ChatWidget = () => {
  const { pathname } = useLocation();
  const identity = resolveIdentity(pathname);
  const { user, activeRole } = useAuth();
  const { activeBranch } = useOwnerPanelContext();

  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(OWNER_CHAT_SESSION_KEY);
    } catch {
      return null;
    }
  });
  const [messages, setMessages] = useState<LocalMessage[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [raisingTicketId, setRaisingTicketId] = useState<string | null>(null);
  const [ratingMessageId, setRatingMessageId] = useState<string | null>(null);
  const [showPastChats, setShowPastChats] = useState(false);
  const [pastSessions, setPastSessions] = useState<ChatSessionDTO[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  /** After New Chat, next ask must create a fresh server session and skip history reload. */
  const forceNewSessionRef = useRef(false);
  const skipHistoryLoadRef = useRef(false);
  const listRef = useRef<HTMLDivElement | null>(null);

  const isOwner =
    (activeRole === 'owner' || identity.role === 'owner') &&
    Boolean(user) &&
    user?.role === 'restaurant_owner';

  const ownerInitial = (user?.full_name || user?.email || 'Y').trim().charAt(0);

  const scrollToBottom = (smooth = true) => {
    const el = listRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
  };

  useEffect(() => {
    if (!open || !sessionId) return;
    if (skipHistoryLoadRef.current) {
      skipHistoryLoadRef.current = false;
      return;
    }
    let cancelled = false;
    setLoadingHistory(true);
    void chatbotApi
      .history(sessionId)
      .then((data) => {
        if (cancelled) return;
        setMessages(
          data.messages.map((m: ChatMessageDTO) => ({
            id: String(m.id),
            sender: m.sender,
            message: m.message,
            created_at: m.created_at,
            star_rating: m.star_rating ?? null,
            matched_faq: m.matched_faq,
            confidence_score: m.confidence_score,
            reply_tier: m.reply_tier ?? null,
            tier: (m.reply_tier as ChatTier | null) || null,
          })),
        );
      })
      .catch(() => {
        if (cancelled) return;
        localStorage.removeItem(OWNER_CHAT_SESSION_KEY);
        setSessionId(null);
        setMessages([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingHistory(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, sessionId]);

  useEffect(() => {
    if (!open) return;
    const id = requestAnimationFrame(() => scrollToBottom(true));
    return () => cancelAnimationFrame(id);
  }, [messages, sending, open, loadingHistory]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!isOwner) return null;

  const startNewChat = () => {
    localStorage.removeItem(OWNER_CHAT_SESSION_KEY);
    forceNewSessionRef.current = true;
    skipHistoryLoadRef.current = true;
    setSessionId(null);
    setMessages([]);
    setDraft('');
    setRaisingTicketId(null);
    setShowPastChats(false);
    toast.message('New chat started');
  };

  const openPastChats = () => {
    setShowPastChats(true);
    setLoadingSessions(true);
    void chatbotApi
      .sessions()
      .then((rows) => setPastSessions(rows))
      .catch((err: Error) => toast.error(err.message || 'Could not load past chats'))
      .finally(() => setLoadingSessions(false));
  };

  const resumeSession = (id: string) => {
    forceNewSessionRef.current = false;
    skipHistoryLoadRef.current = false;
    localStorage.setItem(OWNER_CHAT_SESSION_KEY, id);
    setSessionId(id);
    setShowPastChats(false);
    setMessages([]);
    setLoadingHistory(true);
  };

  const rateAnswer = async (botMessage: LocalMessage, stars: number) => {
    const messageId = Number(botMessage.id);
    if (!Number.isFinite(messageId) || ratingMessageId) return;
    setRatingMessageId(botMessage.id);
    // Optimistic UI
    setMessages((prev) =>
      prev.map((m) => (m.id === botMessage.id ? { ...m, star_rating: stars } : m)),
    );
    try {
      const res = await chatbotApi.feedback({ message_id: messageId, star_rating: stars });
      setMessages((prev) =>
        prev.map((m) =>
          m.id === botMessage.id ? { ...m, star_rating: res.star_rating } : m,
        ),
      );
    } catch (err) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === botMessage.id ? { ...m, star_rating: botMessage.star_rating ?? null } : m,
        ),
      );
      toast.error(err instanceof Error ? err.message : 'Could not save rating');
    } finally {
      setRatingMessageId(null);
    }
  };

  const raiseTicket = async (botMessage: LocalMessage) => {
    if (!sessionId || raisingTicketId || sending) return;
    const botId = Number(botMessage.id);
    if (!Number.isFinite(botId)) return;

    setRaisingTicketId(botMessage.id);
    try {
      const res = await chatbotApi.raiseTicket({
        session_id: sessionId,
        bot_message_id: botId,
      });
      setMessages((prev) => [
        ...prev,
        {
          id: String(res.message_id),
          sender: 'bot',
          message: res.reply,
          created_at: new Date().toISOString(),
          ticket_id: res.ticket_id,
          tier: 'escalated',
        },
      ]);
      toast.success(
        res.reused
          ? `Already with support — ticket #${res.ticket_id}`
          : `Ticket #${res.ticket_id} raised`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not raise ticket');
    } finally {
      setRaisingTicketId(null);
    }
  };

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    const startFresh = forceNewSessionRef.current;
    const tempId = `local-${Date.now()}`;
    setMessages((prev) => [
      ...(startFresh ? [] : prev),
      { id: tempId, sender: 'owner', message: trimmed, created_at: new Date().toISOString() },
    ]);
    setDraft('');
    setSending(true);

    try {
      const res = await chatbotApi.ask({
        message: trimmed,
        session_id: startFresh ? null : sessionId,
        branch_id: activeBranch?.id ?? null,
        new_session: startFresh,
      });
      forceNewSessionRef.current = false;
      skipHistoryLoadRef.current = true;
      localStorage.setItem(OWNER_CHAT_SESSION_KEY, res.session_id);
      setSessionId(res.session_id);
      const ownerMsg: LocalMessage = {
        id: String(res.owner_message_id),
        sender: 'owner',
        message: trimmed,
        created_at: new Date().toISOString(),
      };
      const botMsg: LocalMessage = {
        id: String(res.message_id),
        sender: 'bot',
        message: res.reply,
        created_at: new Date().toISOString(),
        ticket_id: res.ticket_id,
        tier: res.tier,
        star_rating: null,
        matched_faq: res.tier === 'answered' ? 1 : null,
        confidence_score: res.confidence,
      };
      setMessages((prev) =>
        startFresh ? [ownerMsg, botMsg] : [...prev.filter((m) => m.id !== tempId), ownerMsg, botMsg],
      );
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      toast.error(err instanceof Error ? err.message : 'Could not send message');
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          'fixed bottom-5 right-5 z-[100] rounded-2xl transition-all duration-200',
          'hover:scale-105 active:scale-95',
          'shadow-xl shadow-orange-900/30',
          open && 'pointer-events-none scale-90 opacity-0',
        )}
        aria-label="Open ReserveBites support chat"
        aria-hidden={open}
        tabIndex={open ? -1 : 0}
      >
        <span className="pointer-events-none absolute inset-0 animate-ping rounded-2xl bg-primary/25 [animation-duration:2.5s]" />
        <ChatBotAvatar size="xl" interactive className="relative z-[1] h-14 w-14 rounded-2xl" />
      </button>

      <div
        className={cn(
          'fixed z-[100] flex flex-col overflow-hidden border border-border/80 bg-background',
          'shadow-2xl shadow-slate-900/20 transition-all duration-200 ease-out',
          'bottom-0 right-0 h-[100dvh] w-full rounded-none',
          'sm:bottom-5 sm:right-5 sm:h-[min(680px,85vh)] sm:w-[440px] sm:rounded-2xl',
          open
            ? 'translate-y-0 scale-100 opacity-100'
            : 'pointer-events-none translate-y-3 scale-[0.97] opacity-0',
        )}
        role="dialog"
        aria-label="ReserveBites Support"
        aria-hidden={!open}
      >
        <header className="flex shrink-0 items-center gap-2 border-b border-border bg-card px-3.5 py-3">
          <ChatBotAvatar size="sm" interactive className="rounded-xl" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-foreground">BiteBot</p>
            <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
              </span>
              Online · FAQ assistant
            </p>
          </div>
          <button
            type="button"
            className="rounded-lg p-1.5 text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground"
            onClick={openPastChats}
            title="Past chats"
            aria-label="Past chats"
          >
            <History className="h-4 w-4" />
          </button>
          <button
            type="button"
            className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-[11px] font-medium text-foreground transition-colors duration-150 hover:border-orange-200 hover:bg-orange-50 hover:text-primary"
            onClick={startNewChat}
            title="Start a new chat (keeps old history in the database)"
            aria-label="New Chat"
          >
            <Plus className="h-3.5 w-3.5" />
            New Chat
          </button>
          <button
            type="button"
            className="rounded-lg p-1.5 text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground"
            onClick={() => setOpen(false)}
            aria-label="Minimize chat"
          >
            <Minimize2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            className="rounded-lg p-1.5 text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground"
            onClick={() => setOpen(false)}
            aria-label="Close chat"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div
          ref={listRef}
          className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain bg-slate-50/70 px-3.5 py-3.5"
        >
          {showPastChats ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-slate-900">Past chats</p>
                <button
                  type="button"
                  className="text-xs font-medium text-orange-700 hover:underline"
                  onClick={() => setShowPastChats(false)}
                >
                  Back to chat
                </button>
              </div>
              {loadingSessions ? (
                <div className="space-y-2">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="h-14 animate-pulse rounded-xl bg-slate-200/80" />
                  ))}
                </div>
              ) : null}
              {!loadingSessions && pastSessions.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">No past chats yet.</p>
              ) : null}
              {pastSessions.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => resumeSession(s.id)}
                  className={cn(
                    'w-full rounded-xl border px-3 py-2.5 text-left transition-colors duration-150',
                    s.id === sessionId
                      ? 'border-orange-300 bg-orange-50'
                      : 'border-slate-200 bg-white hover:bg-slate-50',
                  )}
                >
                  <p className="line-clamp-2 text-sm text-slate-800">
                    {s.last_message?.message || 'Empty chat'}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    {s.message_count ?? 0} messages · {s.status}
                    {' · '}
                    {new Date(s.last_activity_at).toLocaleString([], {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </p>
                </button>
              ))}
            </div>
          ) : null}

          {!showPastChats && loadingHistory ? (
            <div className="space-y-3">
              <div className="h-12 w-2/3 animate-pulse rounded-2xl bg-slate-200/80" />
              <div className="ml-auto h-10 w-1/2 animate-pulse rounded-2xl bg-slate-200/80" />
            </div>
          ) : null}

          {!showPastChats && !loadingHistory && messages.length === 0 ? (
            <div className="animate-in fade-in slide-in-from-bottom-2 space-y-3 duration-200">
              <ChatBubble
                sender="bot"
                message={
                  'Hi! I can help with ReserveBites.\n\n1. Registration & branches\n2. Pricing & billing\n3. POS, KDS & inventory\n4. Reservations, walk-in & delivery\n\nWhat would you like to know?'
                }
              />
              <ChatSuggestions disabled={sending} onSelect={(text) => void sendMessage(text)} />
            </div>
          ) : null}

          {!showPastChats
            ? messages.map((m, idx) => (
                <div
                  key={m.id}
                  className="animate-in fade-in slide-in-from-bottom-2 duration-200"
                  style={{ animationDelay: `${Math.min(idx, 6) * 30}ms` }}
                >
                  <ChatBubble
                    sender={m.sender}
                    message={m.message}
                    createdAt={m.created_at}
                    ticketId={m.ticket_id}
                    tier={m.tier}
                    ownerInitial={ownerInitial}
                    showStarRating={isRateableAnswer(m) && !m.id.startsWith('local-')}
                    starRating={m.star_rating}
                    ratingBusy={ratingMessageId === m.id}
                    onRate={(stars) => void rateAnswer(m, stars)}
                    showRaiseTicket={
                      m.sender === 'bot' &&
                      Boolean(sessionId) &&
                      !m.id.startsWith('local-') &&
                      !isRateableAnswer(m) &&
                      m.tier !== 'greeting'
                    }
                    raisingTicket={raisingTicketId === m.id}
                    onRaiseTicket={() => void raiseTicket(m)}
                  />
                </div>
              ))
            : null}

          {!showPastChats && sending ? (
            <div className="flex animate-in fade-in items-end gap-2 duration-150">
              <ChatBotAvatar size="sm" className="rounded-xl" />
              <div className="rounded-2xl border border-border bg-card px-3.5 py-2.5 shadow-sm">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-orange-400 [animation-delay:-0.3s] [animation-duration:0.7s]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-orange-400 [animation-delay:-0.15s] [animation-duration:0.7s]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-orange-400 [animation-duration:0.7s]" />
                </span>
              </div>
            </div>
          ) : null}
        </div>

        {!showPastChats ? (
          <ChatInput
            value={draft}
            onChange={setDraft}
            onSend={() => void sendMessage(draft)}
            sending={sending}
          />
        ) : null}      </div>
    </>
  );
};

export default ChatWidget;
