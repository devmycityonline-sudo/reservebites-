import { Star } from 'lucide-react';

import { cn } from '@/lib/utils';

import ChatBotAvatar from '@/components/chatbot/ChatBotAvatar';

type ChatBubbleProps = {
  sender: 'owner' | 'bot' | 'admin';
  message: string;
  createdAt?: string;
  ticketId?: number | null;
  tier?: string | null;
  ownerInitial?: string;
  /** Show 1–5 stars only for answered FAQ replies. */
  showStarRating?: boolean;
  starRating?: number | null;
  ratingBusy?: boolean;
  onRate?: (stars: number) => void;
  showRaiseTicket?: boolean;
  raisingTicket?: boolean;
  onRaiseTicket?: () => void;
};

type Block =
  | { type: 'p'; text: string }
  | { type: 'ol'; items: string[] }
  | { type: 'ul'; items: string[] };

function parseMessageBlocks(message: string): Block[] {
  const lines = message.replace(/\r\n/g, '\n').split('\n');
  const blocks: Block[] = [];
  let para: string[] = [];
  let list: { kind: 'ol' | 'ul'; items: string[] } | null = null;

  const flushPara = () => {
    const text = para.join(' ').trim();
    if (text) blocks.push({ type: 'p', text });
    para = [];
  };

  const flushList = () => {
    if (list && list.items.length) {
      blocks.push({ type: list.kind, items: list.items });
    }
    list = null;
  };

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      flushPara();
      flushList();
      continue;
    }
    const ol = line.match(/^\d+[.)]\s+(.+)$/);
    const ul = line.match(/^[-*•]\s+(.+)$/);
    if (ol) {
      flushPara();
      if (!list || list.kind !== 'ol') {
        flushList();
        list = { kind: 'ol', items: [] };
      }
      list.items.push(ol[1]);
      continue;
    }
    if (ul) {
      flushPara();
      if (!list || list.kind !== 'ul') {
        flushList();
        list = { kind: 'ul', items: [] };
      }
      list.items.push(ul[1]);
      continue;
    }
    flushList();
    para.push(line);
  }
  flushPara();
  flushList();
  return blocks.length ? blocks : [{ type: 'p', text: message }];
}

const MessageBody = ({ message, isOwner }: { message: string; isOwner: boolean }) => {
  const blocks = parseMessageBlocks(message);
  return (
    <div className="space-y-2">
      {blocks.map((block, i) => {
        if (block.type === 'p') {
          return (
            <p key={i} className="whitespace-pre-wrap break-words">
              {block.text}
            </p>
          );
        }
        if (block.type === 'ol') {
          return (
            <ol
              key={i}
              className={cn(
                'list-decimal space-y-1.5 pl-4 marker:font-semibold',
                isOwner ? 'marker:text-primary-foreground/80' : 'marker:text-orange-600',
              )}
            >
              {block.items.map((item, j) => (
                <li key={j} className="break-words pl-0.5">
                  {item}
                </li>
              ))}
            </ol>
          );
        }
        return (
          <ul key={i} className="list-disc space-y-1.5 pl-4 marker:text-orange-500">
            {block.items.map((item, j) => (
              <li key={j} className="break-words pl-0.5">
                {item}
              </li>
            ))}
          </ul>
        );
      })}
    </div>
  );
};

const StarRating = ({
  value,
  busy,
  onRate,
}: {
  value?: number | null;
  busy?: boolean;
  onRate?: (stars: number) => void;
}) => (
  <div className="mt-2 flex items-center gap-0.5" role="group" aria-label="Rate this answer">
    <span className="mr-1.5 text-[10px] font-medium text-slate-500">
      {value ? 'Your rating' : 'Was this helpful?'}
    </span>
    {[1, 2, 3, 4, 5].map((star) => {
      const filled = Boolean(value && star <= value);
      return (
        <button
          key={star}
          type="button"
          disabled={busy}
          aria-label={`${star} star${star === 1 ? '' : 's'}`}
          onClick={() => onRate?.(star)}
          className={cn(
            'rounded p-0.5 transition-transform duration-150 hover:scale-110 disabled:opacity-60',
            filled ? 'text-amber-500' : 'text-slate-300 hover:text-amber-400',
          )}
        >
          <Star className={cn('h-4 w-4', filled && 'fill-current')} />
        </button>
      );
    })}
  </div>
);

const ChatBubble = ({
  sender,
  message,
  createdAt,
  ticketId,
  tier,
  ownerInitial = 'Y',
  showStarRating = false,
  starRating = null,
  ratingBusy = false,
  onRate,
  showRaiseTicket = false,
  raisingTicket = false,
  onRaiseTicket,
}: ChatBubbleProps) => {
  const isOwner = sender === 'owner';
  const isAdmin = sender === 'admin';
  const isConfirmation =
    /forwarded to (our )?support team/i.test(message) && /ticket\s*#?\d+/i.test(message);
  const lowRating = typeof starRating === 'number' && starRating <= 2;
  const showRaise =
    showRaiseTicket ||
    (showStarRating && lowRating && !ticketId && !isConfirmation);

  return (
    <div className={cn('flex w-full gap-2', isOwner ? 'justify-end' : 'justify-start')}>
      {!isOwner ? <ChatBotAvatar size="sm" className="mt-0.5 rounded-xl" /> : null}

      <div
        className={cn(
          'group relative max-w-[84%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed shadow-sm transition-shadow duration-150',
          isOwner && 'rounded-br-md bg-primary text-primary-foreground',
          !isOwner && !isAdmin && 'rounded-bl-md border border-border bg-card text-foreground',
          isAdmin && 'rounded-bl-md border border-orange-200 bg-orange-50 text-slate-900',
        )}
      >
        {!isOwner ? (
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            {isAdmin ? 'Support' : 'BiteBot'}
          </p>
        ) : null}
        <MessageBody message={message} isOwner={isOwner} />
        {(tier === 'escalated' || isConfirmation) && ticketId ? (
          <p className="mt-2 rounded-md bg-amber-100/80 px-2 py-1 text-[10px] font-medium text-amber-900">
            Forwarded to support · Ticket #{ticketId}
          </p>
        ) : null}
        {showStarRating && !isOwner && !isAdmin ? (
          <StarRating value={starRating} busy={ratingBusy} onRate={onRate} />
        ) : null}
        {showRaise && !isOwner && !isAdmin && !isConfirmation && !ticketId ? (
          <button
            type="button"
            disabled={raisingTicket}
            onClick={onRaiseTicket}
            className="mt-2 text-left text-[11px] font-medium text-orange-700 underline-offset-2 transition-colors duration-150 hover:text-orange-900 hover:underline disabled:opacity-50"
          >
            {raisingTicket
              ? 'Raising ticket…'
              : lowRating
                ? 'Still stuck? Raise a ticket'
                : 'Not helpful? Talk to support'}
          </button>
        ) : null}
        {createdAt ? (
          <p
            className={cn(
              'mt-1.5 text-[10px] opacity-0 transition-opacity duration-150 group-hover:opacity-70',
              isOwner ? 'text-primary-foreground' : 'text-muted-foreground',
            )}
          >
            {new Date(createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </p>
        ) : null}
      </div>

      {isOwner ? (
        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-800 text-[11px] font-bold text-white">
          {ownerInitial.slice(0, 1).toUpperCase()}
        </div>
      ) : null}
    </div>
  );
};

export default ChatBubble;
