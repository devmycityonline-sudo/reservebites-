import type { Offer } from '@/types/offer';

const COPY_LABEL_RE = /\s*\(copy\)\s*/gi;

/** Strip internal "(Copy)" suffixes from user-facing offer text. */
export function stripInternalOfferLabel(text: string | null | undefined): string {
  if (!text) return '';
  return text.replace(COPY_LABEL_RE, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Detect auto-generated copy codes: hyphen segments like -COPY2 or -COPYGX63XG.
 * Does not flag legitimate codes such as COPYCAT10OFF (no hyphenated COPY segment).
 */
export function isCopyVariantCode(code: string): boolean {
  const segments = code.split('-');
  if (segments.length <= 1) return false;
  return segments.slice(1).some((segment) => /^COPY(?:\d+|[A-Z0-9]{4,12})$/i.test(segment));
}

function looksLikeInternalCopy(offer: Offer): boolean {
  const title = offer.title ?? '';
  COPY_LABEL_RE.lastIndex = 0;
  if (COPY_LABEL_RE.test(title)) return true;
  return isCopyVariantCode(offer.code ?? '');
}

function sortedIds(ids: number[] | undefined): string {
  return [...(ids ?? [])].sort((a, b) => a - b).join(',');
}

/** Empty branchIds = chain-wide; distinct from any specific branch scope. */
function branchScopeKey(offer: Offer): string {
  const scoped = (offer.branchIds ?? []).filter((id) => Number.isFinite(id) && id > 0);
  if (scoped.length === 0) return '__chain__';
  return sortedIds(scoped);
}

/** Empty/null endDate = ongoing; distinct from any time-boxed window. */
function scheduleKey(offer: Offer): string {
  const start = (offer.startDate ?? '').trim() || '__nostart__';
  const end = (offer.endDate ?? '').trim() || '__ongoing__';
  return `${start}|${end}`;
}

/**
 * Fingerprint discount mechanic + branch scope + schedule.
 * Only identical mechanic, branch scope, and date window should collapse.
 */
export function buildOfferFingerprint(offer: Offer): string {
  const buyIds = offer.rules?.buy_item_ids?.length
    ? offer.rules.buy_item_ids
    : offer.type === 'BOGO'
      ? (offer.applicableTo ?? [])
      : [];
  const getIds = offer.rules?.get_item_ids ?? [];
  const buyQty = offer.rules?.buy_quantity ?? offer.buyQuantity ?? 1;
  const getQty = offer.rules?.get_quantity ?? offer.getQuantity ?? 1;
  const getDiscount = offer.rules?.get_discount_percent ?? 100;
  const services = [...(offer.serviceTypes ?? [])].sort().join(',');

  return [
    offer.type,
    offer.discountType,
    String(offer.discountValue),
    String(offer.minOrderValue ?? ''),
    String(offer.maxDiscountCap ?? ''),
    String(buyQty),
    String(getQty),
    String(getDiscount),
    sortedIds(buyIds),
    sortedIds(getIds),
    sortedIds(offer.applicableTo),
    services,
    branchScopeKey(offer),
    scheduleKey(offer),
  ].join('|');
}

/** @deprecated Use buildOfferFingerprint */
export const offerDedupeFingerprint = buildOfferFingerprint;

function pickCanonicalOffer(candidates: Offer[]): Offer {
  return [...candidates].sort((a, b) => {
    const aCopy = looksLikeInternalCopy(a);
    const bCopy = looksLikeInternalCopy(b);
    if (aCopy !== bCopy) return aCopy ? 1 : -1;
    return a.id - b.id;
  })[0];
}

/** Collapse duplicate offers; keep the cleanest promo code per unique mechanic. */
export function dedupePublicOffers(offers: Offer[]): Offer[] {
  const groups = new Map<string, Offer[]>();
  for (const offer of offers) {
    const key = buildOfferFingerprint(offer);
    const bucket = groups.get(key) ?? [];
    bucket.push(offer);
    groups.set(key, bucket);
  }
  return [...groups.values()].map(pickCanonicalOffer);
}
