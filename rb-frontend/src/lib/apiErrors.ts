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

export function extractApiErrorMessage(data: unknown): string | null {
  if (!data) return null;

  if (typeof data === 'string') {
    const text = data.trim();
    return text && !isGenericHttpMessage(text) ? text : null;
  }

  if (typeof data !== 'object') return null;

  const record = data as Record<string, unknown>;
  const prioritized: unknown[] = [
    record.error,
    record.detail,
    record.email,
    record.otp,
    record.id_token,
    record.non_field_errors,
    record.message,
    record.errors,
  ];

  for (const candidate of prioritized) {
    const messages: string[] = [];
    collectMessages(candidate, messages);
    if (messages.length > 0) return messages.join(' ');
  }

  const fallbackMessages: string[] = [];
  collectMessages(record, fallbackMessages);
  return fallbackMessages.length > 0 ? fallbackMessages.join(' ') : null;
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
