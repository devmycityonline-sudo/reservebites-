import { format } from 'date-fns';

import type { OfferBogoRules, OfferSchedule, OfferType } from '@/types/offer';
import { OFFER_TYPE_LABEL } from '@/types/offer';
import type { OfferMenuItem } from '@/types/offer';
import { WEEKDAY_OPTIONS } from '@/lib/offerSchedule';

function formatDays(days: string[]) {
  if (!days.length) return 'every day';
  const labels = days.map((d) => WEEKDAY_OPTIONS.find((o) => o.value === d)?.label ?? d);
  return labels.join(', ');
}

function formatSchedule(schedule?: OfferSchedule, legacy?: { startDate: string; endDate: string; allDay: boolean }) {
  if (!schedule?.mode && legacy) {
    const start = format(new Date(legacy.startDate), 'MMM d, yyyy');
    const end = format(new Date(legacy.endDate), 'MMM d, yyyy');
    return `from ${start} to ${end}`;
  }
  if (!schedule) return '';
  const parts: string[] = [];
  if (schedule.mode === 'always_on') parts.push('always on');
  if (schedule.mode === 'date_range' && schedule.date_range?.start && schedule.date_range?.end) {
    parts.push(
      `from ${format(new Date(schedule.date_range.start), 'MMM d')} to ${format(new Date(schedule.date_range.end), 'MMM d, yyyy')}`,
    );
  }
  if (schedule.mode === 'single_dates' && schedule.specific_dates?.length) {
    parts.push(`on ${schedule.specific_dates.join(', ')}`);
  }
  if (schedule.days_of_week?.length) {
    parts.push(`every ${formatDays(schedule.days_of_week)}`);
  }
  if (!schedule.all_day && schedule.time_windows?.[0]) {
    const w = schedule.time_windows[0];
    parts.push(`${w.start}–${w.end}`);
  }
  return parts.join(' · ');
}

export function buildOfferPreviewSummary(input: {
  type: OfferType;
  discountType: string;
  discountValue: number;
  buyQuantity?: number | null;
  getQuantity?: number | null;
  rules?: OfferBogoRules;
  applicableTo?: number[];
  menuItems: OfferMenuItem[];
  schedule?: OfferSchedule;
  startDate: string;
  endDate: string;
  allDay: boolean;
  code: string;
}): string {
  const namesById = new Map(input.menuItems.map((item) => [item.id, item.name]));
  let offerPart = `${OFFER_TYPE_LABEL[input.type] ?? input.type}`;
  if (input.type === 'BOGO') {
    const rules = input.rules;
    const buyQty = rules?.buy_quantity ?? input.buyQuantity ?? 1;
    const getQty = rules?.get_quantity ?? input.getQuantity ?? 1;
    const pct = rules?.get_discount_percent ?? 100;
    const buyNames = (rules?.buy_item_ids ?? input.applicableTo ?? [])
      .map((id) => namesById.get(id))
      .filter(Boolean)
      .join(', ');
    const getNames = (rules?.get_item_ids ?? rules?.buy_item_ids ?? input.applicableTo ?? [])
      .map((id) => namesById.get(id))
      .filter(Boolean)
      .join(', ');
    offerPart = `Buy ${buyQty} ${buyNames || 'item(s)'}, get ${getQty} ${getNames || 'item(s)'} at ${pct}% off`;
  } else if (input.type === 'COMBO') {
    const comboNames = (input.applicableTo ?? []).map((id) => namesById.get(id)).filter(Boolean).join(', ');
    const disc = input.discountType === 'PERCENTAGE' ? `${input.discountValue}%` : `₹${input.discountValue}`;
    offerPart = `${disc} off order when ${comboNames || 'combo item(s)'} are in cart`;
  } else if (input.type !== 'FREE_DELIVERY') {
    const disc = input.discountType === 'PERCENTAGE' ? `${input.discountValue}%` : `₹${input.discountValue}`;
    offerPart = `${disc} off order`;
  } else {
    offerPart = 'Free delivery';
  }
  const when = formatSchedule(input.schedule, {
    startDate: input.startDate,
    endDate: input.endDate,
    allDay: input.allDay,
  });
  const code = input.code.trim() ? ` — code ${input.code.trim().toUpperCase()}` : '';
  return [offerPart, when, code].filter(Boolean).join(' · ');
}
