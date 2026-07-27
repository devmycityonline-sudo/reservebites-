import { describe, expect, it } from 'vitest';

import { validateAddressField } from '@/lib/addressValidation';

describe('validateAddressField', () => {
  it('rejects empty required fields', () => {
    expect(validateAddressField('house_no', '  ')).toMatch(/required/i);
    expect(validateAddressField('building', '')).toMatch(/required/i);
    expect(validateAddressField('pincode', '')).toMatch(/required/i);
  });

  it('rejects garbage and short values', () => {
    expect(validateAddressField('house_no', '!!!')).toMatch(/not symbols/i);
    expect(validateAddressField('building', 'A')).toMatch(/at least 2/i);
    expect(validateAddressField('city', '123')).toMatch(/letters required/i);
    expect(validateAddressField('pincode', '12345')).toMatch(/6-digit/i);
  });

  it('accepts a valid Indian address', () => {
    expect(validateAddressField('house_no', '12B')).toBe('');
    expect(validateAddressField('building', 'MG Road')).toBe('');
    expect(validateAddressField('area', 'Vastrapur')).toBe('');
    expect(validateAddressField('city', 'Ahmedabad')).toBe('');
    expect(validateAddressField('state', 'Gujarat')).toBe('');
    expect(validateAddressField('pincode', '380015')).toBe('');
    expect(validateAddressField('floor', '')).toBe('');
    expect(validateAddressField('landmark', '')).toBe('');
  });
});
