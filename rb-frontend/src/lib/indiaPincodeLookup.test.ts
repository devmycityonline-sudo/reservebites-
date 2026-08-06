import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';

import {
  canonicalizeIndianState,
  looksLikeCountryName,
  pincodeStateMismatchMessage,
  statesMatch,
  lookupIndiaPincode,
} from './indiaPincodeLookup';

describe('indiaPincodeLookup', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('canonicalizes and matches Indian states', () => {
    expect(canonicalizeIndianState('Gujarat')).toBe('Gujarat');
    expect(canonicalizeIndianState('NCT of Delhi')).toBe('Delhi');
    expect(statesMatch('Gujarat', 'gujarat')).toBe(true);
    expect(statesMatch('Gujarat', 'Himachal Pradesh')).toBe(false);
  });

  it('builds a clear mismatch message', () => {
    expect(pincodeStateMismatchMessage('Gujarat', 'Himachal Pradesh')).toMatch(
      /belongs to Gujarat, not Himachal Pradesh/i,
    );
  });

  it('auto-resolves city/state from a successful postal response', async () => {
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      json: async () => [
        {
          Status: 'Success',
          PostOffice: [{ District: 'Ahmedabad', State: 'Gujarat', Name: 'Navrangpura' }],
        },
      ],
    } as Response);

    const status = await lookupIndiaPincode('380051');
    expect(status.ok).toBe(true);
    if (status.ok) {
      expect(status.result.city).toBe('Ahmedabad');
      expect(status.result.stateCanonical).toBe('Gujarat');
      expect(status.result).not.toHaveProperty('area');
    }
  });

  it('returns unavailable when the postal API fails', async () => {
    vi.mocked(fetch).mockRejectedValue(new Error('network down'));
    const status = await lookupIndiaPincode('380051');
    expect(status).toEqual({ ok: false, reason: 'unavailable' });
  });

  it('flags country names that browsers may autofill into City', () => {
    expect(looksLikeCountryName('pakistan')).toBe(true);
    expect(looksLikeCountryName('Pakistan')).toBe(true);
    expect(looksLikeCountryName('India')).toBe(true);
    expect(looksLikeCountryName('Ahmedabad')).toBe(false);
    expect(looksLikeCountryName('')).toBe(false);
  });
});
