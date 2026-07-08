import { randomUUID } from '@/lib/uuid';

const STORAGE_KEY = 'rb_marketing_session_id';

function randomSessionId() {
  return randomUUID().replace(/-/g, '').slice(0, 32);
}

export function getMarketingSessionId(): string {
  try {
    const existing = localStorage.getItem(STORAGE_KEY)?.trim();
    if (existing && existing.length >= 8) {
      return existing;
    }
    const created = randomSessionId();
    localStorage.setItem(STORAGE_KEY, created);
    return created;
  } catch {
    return randomSessionId();
  }
}

export function impressionDedupKey(experimentId: number, variantId: number) {
  return `rb_banner_imp_${experimentId}_${variantId}`;
}

export function hasRecordedImpression(experimentId: number, variantId: number) {
  try {
    return sessionStorage.getItem(impressionDedupKey(experimentId, variantId)) === '1';
  } catch {
    return false;
  }
}

export function markImpressionRecorded(experimentId: number, variantId: number) {
  try {
    sessionStorage.setItem(impressionDedupKey(experimentId, variantId), '1');
  } catch {
    /* ignore */
  }
}
