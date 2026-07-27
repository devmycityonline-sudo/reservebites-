export function normalizePhoneDigits(value: string): string {
  return value.replace(/\D/g, '');
}

/** Local 10-digit mobile; strips leading country code (e.g. +91) when present. */
export function normalizeIndianMobileDigits(value: string): string {
  const digits = normalizePhoneDigits(value);
  return digits.length > 10 ? digits.slice(-10) : digits;
}

export function isValidIndianPhone(value: string): boolean {
  return normalizePhoneDigits(value).length === 10;
}

export function formatPhoneError(): string {
  return 'Phone must be exactly 10 digits.';
}

/** Stricter check for public walk-in join (Indian mobile must start with 6–9). */
export function isValidWalkInIndianMobile(value: string): boolean {
  const digits = normalizeIndianMobileDigits(value);
  return /^[6-9]\d{9}$/.test(digits);
}

export function formatWalkInPhoneError(): string {
  return 'Enter a valid 10-digit Indian mobile number (starting with 6–9).';
}
