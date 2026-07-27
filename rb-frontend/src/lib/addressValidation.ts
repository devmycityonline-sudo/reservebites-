/** Client-side rules mirrored by rb/address_validation.py */

const PINCODE_RE = /^\d{6}$/;

function hasAlnum(value: string): boolean {
  return /[0-9A-Za-z\u00C0-\u024F]/.test(value);
}

function hasLetter(value: string): boolean {
  return /[A-Za-z\u00C0-\u024F]/.test(value);
}

export type AddressFieldKey =
  | 'house_no'
  | 'floor'
  | 'building'
  | 'landmark'
  | 'area'
  | 'city'
  | 'state'
  | 'pincode'
  | 'nickname';

export function validateAddressField(key: AddressFieldKey, raw: string): string {
  const value = raw.trim();

  if (key === 'nickname') {
    if (!value) return 'Enter a nickname for this address (e.g. Mom\'s House)';
    if (value.length < 2) return 'Nickname must be at least 2 characters';
    if (value.length > 50) return 'Nickname is too long';
    if (!hasAlnum(value)) return 'Enter a valid nickname (not symbols only)';
    return '';
  }

  if (key === 'floor' || key === 'landmark') {
    if (!value) return '';
    if (value.length > (key === 'floor' ? 50 : 200)) {
      return `${key === 'floor' ? 'Floor' : 'Landmark'} is too long`;
    }
    if (!hasAlnum(value)) return `Enter a valid ${key === 'floor' ? 'floor' : 'landmark'} (not symbols only)`;
    return '';
  }

  if (key === 'pincode') {
    if (!value) return 'Pincode is required';
    if (!PINCODE_RE.test(value)) return 'Must be a 6-digit Indian pincode';
    return '';
  }

  const rules: Record<
    Exclude<AddressFieldKey, 'floor' | 'landmark' | 'pincode'>,
    { label: string; min: number; max: number; requireLetter?: boolean }
  > = {
    house_no: { label: 'House / flat number', min: 1, max: 100 },
    building: { label: 'Building / street', min: 2, max: 200 },
    area: { label: 'Area / locality', min: 2, max: 200 },
    city: { label: 'City', min: 2, max: 100, requireLetter: true },
    state: { label: 'State', min: 2, max: 100, requireLetter: true },
  };

  const rule = rules[key];
  if (!value) return `${rule.label} is required`;
  if (value.length < rule.min) return `${rule.label} must be at least ${rule.min} characters`;
  if (value.length > rule.max) return `${rule.label} is too long`;
  if (rule.requireLetter) {
    if (!hasLetter(value)) {
      return `Enter a valid ${rule.label.toLowerCase()} (letters required, not numbers/symbols only)`;
    }
  } else if (!hasAlnum(value)) {
    return `Enter a valid ${rule.label.toLowerCase()} (not symbols only)`;
  }
  return '';
}
