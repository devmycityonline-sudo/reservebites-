export function normalizePhoneDigits(value: string): string {
  return value.replace(/\D/g, '');
}

export function isValidIndianPhone(value: string): boolean {
  return normalizePhoneDigits(value).length === 10;
}

export function formatPhoneError(): string {
  return 'Phone must be exactly 10 digits.';
}
