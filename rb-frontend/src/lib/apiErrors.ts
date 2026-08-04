import axios from 'axios';

function firstString(value: unknown): string | null {
  if (typeof value === 'string' && value.trim()) return value.trim();
  if (Array.isArray(value) && value.length > 0) {
    const first = value[0];
    if (typeof first === 'string' && first.trim()) return first.trim();
  }
  return null;
}

const GENERIC_HTTP_MESSAGES = new Set([
  'bad request',
  'forbidden',
  'unauthorized',
  'not found',
  'request failed',
  'internal server error',
]);

function isGenericHttpMessage(message: string): boolean {
  const lower = message.trim().toLowerCase();
  if (!lower) return true;
  if (GENERIC_HTTP_MESSAGES.has(lower)) return true;
  if (lower.includes('status code')) return true;
  if (/^\d{3}(\s|$)/.test(lower)) return true;
  return false;
}

function collectMessages(value: unknown, messages: string[]): void {
  if (typeof value === 'string') {
    const text = value.trim();
    if (text && !isGenericHttpMessage(text)) messages.push(text);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item) => collectMessages(item, messages));
    return;
  }
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    if (typeof record.string === 'string' && record.string.trim()) {
      messages.push(record.string.trim());
      return;
    }
    Object.values(record).forEach((item) => collectMessages(item, messages));
  }
}

const GENERIC_API_MESSAGES = new Set([
  'validation failed',
  'request failed',
  'bad request',
  'error',
  'invalid',
]);

function isGenericApiEnvelopeMessage(message: string): boolean {
  return GENERIC_API_MESSAGES.has(message.trim().toLowerCase());
}

/** Flatten DRF-style `{ field: ["msg"] }` / nested error objects into readable text. */
function formatFieldErrors(errors: unknown): string | null {
  if (!errors || typeof errors !== 'object') return null;
  const parts: string[] = [];
  for (const [field, value] of Object.entries(errors as Record<string, unknown>)) {
    const messages: string[] = [];
    collectMessages(value, messages);
    for (const msg of messages) {
      if (field === 'non_field_errors' || field === 'detail') {
        parts.push(msg);
      } else {
        parts.push(`${field}: ${msg}`);
      }
    }
  }
  return parts.length > 0 ? parts.join(' ') : null;
}

export function extractApiErrorMessage(data: unknown): string | null {
  if (!data) return null;

  if (typeof data === 'string') {
    const text = data.trim();
    return text && !isGenericHttpMessage(text) ? text : null;
  }

  if (typeof data !== 'object') return null;

  const record = data as Record<string, unknown>;
  const fieldDetail = formatFieldErrors(record.errors);

  const topCandidates: unknown[] = [
    record.error,
    record.detail,
    record.email,
    record.otp,
    record.id_token,
    record.code,
    record.non_field_errors,
    record.message,
  ];

  for (const candidate of topCandidates) {
    const messages: string[] = [];
    collectMessages(candidate, messages);
    const joined = messages.join(' ').trim();
    if (!joined || isGenericHttpMessage(joined)) continue;
    // Prefer field details over generic envelope copy like "Validation failed".
    if (isGenericApiEnvelopeMessage(joined)) {
      if (fieldDetail) return fieldDetail;
      continue;
    }
    return joined;
  }

  if (fieldDetail) return fieldDetail;

  const fallbackMessages: string[] = [];
  collectMessages(record, fallbackMessages);
  const fallback = fallbackMessages
    .filter((m) => !isGenericApiEnvelopeMessage(m) && !isGenericHttpMessage(m))
    .join(' ')
    .trim();
  return fallback || null;
}

export function getApiFieldError(data: unknown, field: string): string | null {
  if (!data || typeof data !== 'object') return null;
  const record = data as Record<string, unknown>;
  const direct = firstString(record[field]);
  if (direct) return direct;
  const nested = record.errors;
  if (nested && typeof nested === 'object') {
    return firstString((nested as Record<string, unknown>)[field]);
  }
  return null;
}

/**
 * Map DRF / ReserveBites `{ errors: { field: ["msg"] } }` (or top-level field keys)
 * into a flat field → message record for inline form display.
 */
export function extractApiFieldErrors(data: unknown): Record<string, string> {
  if (!data || typeof data !== 'object') return {};
  const record = data as Record<string, unknown>;
  const source =
    record.errors && typeof record.errors === 'object' && !Array.isArray(record.errors)
      ? (record.errors as Record<string, unknown>)
      : record;

  const result: Record<string, string> = {};
  for (const [field, value] of Object.entries(source)) {
    if (field === 'success' || field === 'data' || field === 'error' || field === 'message') {
      continue;
    }
    const messages: string[] = [];
    collectMessages(value, messages);
    if (messages.length) {
      result[field] = messages[0];
    }
  }
  return result;
}

export class ApiRequestError extends Error {
  readonly fields: Record<string, string>;
  readonly data: unknown;

  constructor(message: string, fields: Record<string, string> = {}, data?: unknown) {
    super(message);
    this.name = 'ApiRequestError';
    this.fields = fields;
    this.data = data;
  }
}

export function toApiRequestError(err: unknown, fallback = 'Request failed'): ApiRequestError {
  if (err instanceof ApiRequestError) return err;

  let data: unknown;
  if (axios.isAxiosError(err)) {
    data = err.response?.data;
  } else if (err && typeof err === 'object' && 'data' in err) {
    data = (err as { data: unknown }).data;
  }

  const fields = extractApiFieldErrors(data);
  const message =
    (Object.keys(fields).length > 0 ? 'Please fix the highlighted fields' : null) ||
    getApiErrorMessage(err, fallback);
  return new ApiRequestError(message, fields, data);
}

export function getApiErrorMessage(err: unknown, fallback = 'Something went wrong'): string {
  const rateLimit = getRateLimitRetryMessage(err);
  if (rateLimit) return rateLimit;

  if (axios.isAxiosError(err)) {
    const parsed = extractApiErrorMessage(err.response?.data);
    if (parsed) return parsed;
  }

  if (err instanceof Error && err.message && !isGenericHttpMessage(err.message)) {
    return err.message;
  }

  return fallback;
}

/** Backend owner rate limits use 10-minute windows (see owner_views.py). */
export function getRateLimitRetryMessage(err: unknown, windowMinutes = 10): string | null {
  if (axios.isAxiosError(err) && err.response?.status === 429) {
    return `Too many attempts. Please try again in ${windowMinutes} minutes.`;
  }
  return null;
}

export function isEmailAlreadyRegisteredMessage(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    (lower.includes('already') &&
      (lower.includes('email') || lower.includes('registered') || lower.includes('exists'))) ||
    lower.includes('registered as')
  );
}

export function isSamePortalRegistrationConflict(message: string): boolean {
  return message.includes('Please log in instead.');
}

export const ACCOUNT_SUSPENDED_MESSAGE =
  'Your account has been suspended. Please contact the administrator.';

export const ACCOUNT_NOT_FOUND_MESSAGE =
  'No account found with this email. Please register first.';

export function isAccountSuspendedMessage(message: string): boolean {
  const lower = message.toLowerCase();
  return lower.includes('suspended') && lower.includes('contact');
}

export function isDuplicateOfferCodeError(err: unknown): boolean {
  if (axios.isAxiosError(err)) {
    const fieldError = getApiFieldError(err.response?.data, 'code');
    if (fieldError) {
      const lower = fieldError.toLowerCase();
      if (
        lower.includes('already exists') ||
        lower.includes('already in use') ||
        lower.includes('unique')
      ) {
        return true;
      }
    }
  }
  const message = getApiErrorMessage(err, '').toLowerCase();
  return message.includes('already exists') || message.includes('already in use');
}

export function isEmailNotRegisteredMessage(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes('no account found') ||
    lower.includes('not registered') ||
    lower.includes('sign up first') ||
    lower.includes('register first')
  );
}
