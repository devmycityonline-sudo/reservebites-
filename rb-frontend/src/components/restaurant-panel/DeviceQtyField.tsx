import { useEffect, useState } from 'react';
import { Minus, Plus } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

type DeviceQtyFieldProps = {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
};

const DeviceQtyField = ({ label, value, onChange, min = 1 }: DeviceQtyFieldProps) => {
  const [draft, setDraft] = useState(String(value));

  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  const commit = (raw: string) => {
    const trimmed = raw.trim();
    if (trimmed === '') {
      setDraft(String(value));
      return;
    }
    const parsed = Number.parseInt(trimmed, 10);
    if (Number.isNaN(parsed)) {
      setDraft(String(value));
      return;
    }
    onChange(Math.max(min, parsed));
  };

  return (
    <div className="rounded-xl border border-slate-100 bg-white p-3 shadow-sm">
      <Label className="text-xs font-medium text-slate-500">{label}</Label>
      <div className="mt-2 flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="h-9 w-9 shrink-0 rounded-lg"
          disabled={value <= min}
          onClick={() => onChange(Math.max(min, value - 1))}
          aria-label={`Decrease ${label}`}
        >
          <Minus className="h-4 w-4" />
        </Button>
        <Input
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          className="h-9 flex-1 rounded-lg text-center text-lg font-semibold tabular-nums"
          value={draft}
          onChange={(e) => {
            const next = e.target.value.replace(/\D/g, '');
            setDraft(next);
            if (next !== '') {
              const parsed = Number.parseInt(next, 10);
              if (!Number.isNaN(parsed)) onChange(Math.max(min, parsed));
            }
          }}
          onBlur={() => commit(draft)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              commit(draft);
              (e.target as HTMLInputElement).blur();
            }
          }}
        />
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="h-9 w-9 shrink-0 rounded-lg"
          onClick={() => onChange(value + 1)}
          aria-label={`Increase ${label}`}
        >
          <Plus className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
};

export default DeviceQtyField;
