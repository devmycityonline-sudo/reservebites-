import { Keyboard } from 'lucide-react';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

type PosKeyboardShortcutsHelpProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

const SHORTCUT_ROWS = [
  { keys: 'F2 or /', action: 'Focus menu search' },
  { keys: '↑ ↓', action: 'Move highlight in search results' },
  { keys: 'Enter', action: 'Add highlighted menu item (default variant)' },
  { keys: 'Tab', action: 'Focus cart line items' },
  { keys: '+ / −', action: 'Increase or decrease qty on focused cart line' },
  { keys: '0–9', action: 'Set quantity on focused cart line (type digits quickly for 10–99)' },
  { keys: 'Esc', action: 'Close open modal or drawer and return focus to cart' },
  { keys: '?', action: 'Show this shortcuts guide' },
] as const;

const PosKeyboardShortcutsHelp = ({ open, onOpenChange }: PosKeyboardShortcutsHelpProps) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <Keyboard className="h-5 w-5 text-[#FF5722]" />
          Keyboard shortcuts
        </DialogTitle>
        <DialogDescription>
          Speed tips for the POS screen. Shortcuts are disabled while typing in form fields, except
          Enter in search.
        </DialogDescription>
      </DialogHeader>
      <div className="space-y-2">
        {SHORTCUT_ROWS.map((row) => (
          <div
            key={row.keys}
            className="flex items-center justify-between gap-4 rounded-lg border border-orange-50 bg-orange-50/40 px-3 py-2 text-sm"
          >
            <kbd className="shrink-0 rounded border border-slate-200 bg-white px-2 py-0.5 font-mono text-xs font-bold text-slate-800">
              {row.keys}
            </kbd>
            <span className="text-right text-slate-600">{row.action}</span>
          </div>
        ))}
      </div>
    </DialogContent>
  </Dialog>
);

export default PosKeyboardShortcutsHelp;
