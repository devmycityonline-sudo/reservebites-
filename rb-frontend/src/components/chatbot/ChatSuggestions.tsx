const SUGGESTIONS = [
  'How do I add a branch?',
  'How does pricing work?',
  'How do I set restaurant radius?',
  'How does table QR ordering work?',
  'How do I manage inventory stock?',
];

type ChatSuggestionsProps = {
  onSelect: (text: string) => void;
  disabled?: boolean;
};

const ChatSuggestions = ({ onSelect, disabled }: ChatSuggestionsProps) => (
  <div className="flex flex-wrap gap-2 px-0.5 pb-1">
    {SUGGESTIONS.map((text) => (
      <button
        key={text}
        type="button"
        disabled={disabled}
        onClick={() => onSelect(text)}
        className="rounded-full border border-orange-200/90 bg-white px-3 py-1.5 text-left text-[11px] font-medium text-orange-900 shadow-sm transition-all duration-150 hover:border-orange-300 hover:bg-orange-50 hover:shadow disabled:opacity-50"
      >
        {text}
      </button>
    ))}
  </div>
);

export default ChatSuggestions;
