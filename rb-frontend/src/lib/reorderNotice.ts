import type { ReorderSkippedItem } from '@/lib/reorderFromOrder';

const REORDER_NOTICE_KEY = 'rb_reorder_skipped_notice';

export type ReorderSkippedNotice = {
  skipped: ReorderSkippedItem[];
  added?: number;
  total?: number;
};

export function storeReorderSkippedNotice(notice: ReorderSkippedNotice) {
  try {
    sessionStorage.setItem(REORDER_NOTICE_KEY, JSON.stringify(notice));
  } catch {
    // ignore
  }
}

export function consumeReorderSkippedNotice(): ReorderSkippedNotice | null {
  try {
    const raw = sessionStorage.getItem(REORDER_NOTICE_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(REORDER_NOTICE_KEY);
    const parsed = JSON.parse(raw) as ReorderSkippedNotice;
    if (!parsed?.skipped?.length) return null;
    return parsed;
  } catch {
    return null;
  }
}

function formatUnavailableNames(names: string[]): string {
  const list = names.join(', ');
  return names.length === 1
    ? `${list} is no longer available`
    : `${list} are no longer available`;
}

function formatPriceChangedNames(names: string[]): string {
  const list = names.join(', ');
  return names.length === 1
    ? `${list}'s price has changed since your last order — add it manually if you'd still like it`
    : `${list}: prices have changed since your last order — add them manually if you'd still like them`;
}

export function formatReorderSkippedMessage(notice: ReorderSkippedNotice): string {
  const unavailable = notice.skipped
    .filter((item) => item.reason === 'unavailable')
    .map((item) => item.name);
  const priceChanged = notice.skipped
    .filter((item) => item.reason === 'price_changed')
    .map((item) => item.name);

  const parts: string[] = [];
  if (unavailable.length > 0) parts.push(formatUnavailableNames(unavailable));
  if (priceChanged.length > 0) parts.push(formatPriceChangedNames(priceChanged));

  const prefix =
    notice.added !== undefined && notice.total !== undefined && notice.total > 0
      ? `${notice.added} of ${notice.total} items added — `
      : '';

  return `${prefix}${parts.join('. ')}`;
}
