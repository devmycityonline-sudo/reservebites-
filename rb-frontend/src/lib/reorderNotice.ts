const REORDER_NOTICE_KEY = 'rb_reorder_skipped_notice';

export type ReorderSkippedNotice = {
  count: number;
  names: string[];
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
    if (!parsed?.names?.length) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function formatReorderSkippedMessage(notice: ReorderSkippedNotice): string {
  const list = notice.names.join(', ');
  if (notice.count === 1) {
    return `1 item from this order is no longer available and was skipped: ${list}`;
  }
  return `${notice.count} items from this order are no longer available and were skipped: ${list}`;
}
