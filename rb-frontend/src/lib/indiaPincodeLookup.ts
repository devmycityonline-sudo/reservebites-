/** India Post public pincode API — shared by registration + Add Branch. */

import { INDIAN_STATES } from '@/constants/indianStates';

const PINCODE_RE = /^\d{6}$/;

export type IndiaPincodeLookupResult = {
  pincode: string;
  city: string;
  state: string;
  /** Matched name from INDIAN_STATES when possible */
  stateCanonical: string | null;
};

export type IndiaPincodeLookupStatus =
  | { ok: true; result: IndiaPincodeLookupResult }
  | { ok: false; reason: 'invalid_format' | 'not_found' | 'unavailable' };

const STATE_ALIASES: Record<string, string> = {
  'nct of delhi': 'Delhi',
  delhi: 'Delhi',
  orissa: 'Odisha',
  pondicherry: 'Puducherry',
  puducherry: 'Puducherry',
  'dadra and nagar haveli': 'Dadra and Nagar Haveli and Daman and Diu',
  'daman and diu': 'Dadra and Nagar Haveli and Daman and Diu',
  'jammu & kashmir': 'Jammu and Kashmir',
  'andaman & nicobar islands': 'Andaman and Nicobar Islands',
};

function normalizeKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/\s+/g, ' ');
}

/** Map India Post / user state string onto our INDIAN_STATES list when possible. */
export function canonicalizeIndianState(raw: string): string | null {
  const key = normalizeKey(raw);
  if (!key) return null;
  if (STATE_ALIASES[key]) return STATE_ALIASES[key];
  const exact = INDIAN_STATES.find((s) => normalizeKey(s) === key);
  if (exact) return exact;
  const loose = INDIAN_STATES.find(
    (s) => normalizeKey(s).includes(key) || key.includes(normalizeKey(s)),
  );
  return loose ?? null;
}

export function statesMatch(a: string, b: string): boolean {
  const ca = canonicalizeIndianState(a);
  const cb = canonicalizeIndianState(b);
  if (ca && cb) return ca === cb;
  return normalizeKey(a) === normalizeKey(b);
}

export async function lookupIndiaPincode(pincode: string): Promise<IndiaPincodeLookupStatus> {
  const pin = (pincode || '').trim();
  if (!PINCODE_RE.test(pin)) {
    return { ok: false, reason: 'invalid_format' };
  }

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`https://api.postalpincode.in/pincode/${pin}`, {
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (!res.ok) {
      return { ok: false, reason: 'unavailable' };
    }
    const data = (await res.json()) as Array<{
      Status?: string;
      PostOffice?: Array<{ District?: string; State?: string; Name?: string } | null> | null;
    }>;
    const entry = data?.[0];
    if (!entry || entry.Status !== 'Success' || !entry.PostOffice?.length) {
      return { ok: false, reason: 'not_found' };
    }
    const post = entry.PostOffice.find(Boolean) || entry.PostOffice[0];
    if (!post?.State) {
      return { ok: false, reason: 'not_found' };
    }
    const state = String(post.State).trim();
    const city = String(post.District || post.Name || '').trim();
    return {
      ok: true,
      result: {
        pincode: pin,
        city,
        state,
        stateCanonical: canonicalizeIndianState(state),
      },
    };
  } catch {
    return { ok: false, reason: 'unavailable' };
  }
}

export function pincodeStateMismatchMessage(pincodeState: string, selectedState: string): string {
  return `This pincode belongs to ${pincodeState}, not ${selectedState} — please check City/State/Pincode`;
}

/** Lightweight guard against browser autofill dumping a country name into City. */
const LIKELY_COUNTRY_NAME_KEYS = new Set([
  'afghanistan',
  'bangladesh',
  'bhutan',
  'china',
  'india',
  'maldives',
  'myanmar',
  'nepal',
  'pakistan',
  'sri lanka',
  'usa',
  'u.s.a.',
  'united states',
  'united states of america',
  'uk',
  'u.k.',
  'united kingdom',
  'canada',
  'australia',
  'uae',
  'united arab emirates',
  'singapore',
]);

export function looksLikeCountryName(value: string): boolean {
  const key = normalizeKey(value);
  return Boolean(key) && LIKELY_COUNTRY_NAME_KEYS.has(key);
}

export const PINCODE_CITY_STATE_MANUAL_MSG =
  'Could not auto-fill city/state for this pincode — please enter manually';
