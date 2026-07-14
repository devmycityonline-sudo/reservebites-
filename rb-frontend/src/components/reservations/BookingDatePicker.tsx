import { format, parseISO, startOfDay } from 'date-fns';
import { CalendarDays } from 'lucide-react';

import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

type BookingDatePickerProps = {
  value: string;
  onChange: (value: string) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export default function BookingDatePicker({ value, onChange, open, onOpenChange }: BookingDatePickerProps) {
  const selectedDate = value ? parseISO(value) : undefined;

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            'flex h-12 w-full items-center justify-between gap-3 rounded-2xl border px-4 text-left text-sm font-medium transition',
            'border-[#ecd9cf] bg-white shadow-sm hover:border-[#f05a28]/40 hover:shadow-md',
            value ? 'text-gray-900' : 'text-gray-400',
          )}
        >
          <span>
            {value ? format(selectedDate!, 'EEEE, d MMMM yyyy') : 'Select a date'}
          </span>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#fff4ee]">
            <CalendarDays className="h-4 w-4 text-[#f05a28]" />
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-auto overflow-hidden rounded-2xl border-[#ecd9cf] p-0 shadow-[0_12px_40px_-12px_rgba(240,90,40,0.25)]"
      >
        <Calendar
          mode="single"
          selected={selectedDate}
          onSelect={(date) => {
            if (!date) return;
            onChange(format(date, 'yyyy-MM-dd'));
            onOpenChange(false);
          }}
          disabled={{ before: startOfDay(new Date()) }}
          initialFocus
          className="p-3"
          classNames={{
            caption_label: 'text-sm font-semibold text-gray-900',
            head_cell: 'w-10 font-medium text-[11px] uppercase tracking-wide text-gray-400',
            cell: 'h-10 w-10 text-center text-sm p-0',
            day: 'h-10 w-10 rounded-xl font-medium text-gray-700 hover:bg-[#fff4ee] hover:text-[#f05a28]',
            day_selected:
              'bg-[#f05a28] text-white hover:bg-[#f05a28] hover:text-white focus:bg-[#f05a28] focus:text-white',
            day_today: 'bg-[#fff4ee] text-[#f05a28] font-bold',
            day_outside: 'text-gray-300 opacity-60',
            day_disabled: 'text-gray-300 opacity-40',
            nav_button: 'h-8 w-8 rounded-lg border border-[#ecd9cf] bg-white hover:bg-[#fff4ee]',
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
