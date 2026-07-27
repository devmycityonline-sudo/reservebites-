import { Loader2, Send } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type ChatInputProps = {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  disabled?: boolean;
  sending?: boolean;
};

const ChatInput = ({ value, onChange, onSend, disabled, sending }: ChatInputProps) => {
  return (
    <form
      className="flex shrink-0 items-center gap-2 border-t border-border bg-card p-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!disabled && !sending && value.trim()) onSend();
      }}
    >
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Ask about ReserveBites…"
        disabled={disabled || sending}
        className="h-10 rounded-xl text-sm transition-shadow duration-150 focus-visible:ring-orange-200"
        aria-label="Chat message"
      />
      <Button
        type="submit"
        size="icon"
        className="h-10 w-10 shrink-0 rounded-xl transition-transform duration-150 hover:scale-105 active:scale-95"
        disabled={disabled || sending || !value.trim()}
        aria-label="Send message"
      >
        {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
      </Button>
    </form>
  );
};

export default ChatInput;
